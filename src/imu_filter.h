#ifndef DS5_BRIDGE_IMU_FILTER_H
#define DS5_BRIDGE_IMU_FILTER_H

#include <algorithm>
#include <cstdint>

namespace ds5::imu {

inline constexpr uint8_t kMaxLpfShift = 4u;
inline constexpr uint16_t kMaxGyroDeadbandLsb = 64u;

struct ImuAxes {
    int16_t gyro_x = 0;
    int16_t gyro_y = 0;
    int16_t gyro_z = 0;
    int16_t accel_x = 0;
    int16_t accel_y = 0;
    int16_t accel_z = 0;
};

struct NormalizedImuSample {
    int32_t gyro_mdps_x = 0;
    int32_t gyro_mdps_y = 0;
    int32_t gyro_mdps_z = 0;
    int32_t accel_mg_x = 0;
    int32_t accel_mg_y = 0;
    int32_t accel_mg_z = 0;
};

struct ImuFilterConfig {
    bool raw_mode = true;
    uint8_t gyro_lpf_shift = 2u;
    uint8_t accel_lpf_shift = 3u;
    uint16_t gyro_deadband_lsb = 0u;
};

// Integer-only, zero-allocation IMU normalization and optional low-pass filter.
// In raw_mode (default), process() is a direct passthrough with zero phase lag.
class ImuProcessor {
public:
    void reset() noexcept {
        initialized_ = false;
        gyro_q8_[0] = gyro_q8_[1] = gyro_q8_[2] = 0;
        accel_q8_[0] = accel_q8_[1] = accel_q8_[2] = 0;
    }

    void configure(const ImuFilterConfig &config) noexcept {
        const bool was_raw = config_.raw_mode;
        config_.raw_mode = config.raw_mode;
        config_.gyro_lpf_shift = std::min(config.gyro_lpf_shift, kMaxLpfShift);
        config_.accel_lpf_shift = std::min(config.accel_lpf_shift, kMaxLpfShift);
        config_.gyro_deadband_lsb = std::min(config.gyro_deadband_lsb, kMaxGyroDeadbandLsb);
        if (config_.raw_mode && !was_raw) {
            reset();
        }
    }

    [[nodiscard]] const ImuFilterConfig &config() const noexcept {
        return config_;
    }

    [[nodiscard]] ImuAxes process(const ImuAxes &raw) noexcept {
        if (config_.raw_mode) {
            return raw;
        }

        const int16_t gx_in = apply_deadband(raw.gyro_x, config_.gyro_deadband_lsb);
        const int16_t gy_in = apply_deadband(raw.gyro_y, config_.gyro_deadband_lsb);
        const int16_t gz_in = apply_deadband(raw.gyro_z, config_.gyro_deadband_lsb);

        if (!initialized_) {
            gyro_q8_[0] = static_cast<int32_t>(gx_in) << 8;
            gyro_q8_[1] = static_cast<int32_t>(gy_in) << 8;
            gyro_q8_[2] = static_cast<int32_t>(gz_in) << 8;
            accel_q8_[0] = static_cast<int32_t>(raw.accel_x) << 8;
            accel_q8_[1] = static_cast<int32_t>(raw.accel_y) << 8;
            accel_q8_[2] = static_cast<int32_t>(raw.accel_z) << 8;
            initialized_ = true;
            return {gx_in, gy_in, gz_in, raw.accel_x, raw.accel_y, raw.accel_z};
        }

        ImuAxes out{};
        out.gyro_x = step_ema(gyro_q8_[0], gx_in, config_.gyro_lpf_shift);
        out.gyro_y = step_ema(gyro_q8_[1], gy_in, config_.gyro_lpf_shift);
        out.gyro_z = step_ema(gyro_q8_[2], gz_in, config_.gyro_lpf_shift);
        out.accel_x = step_ema(accel_q8_[0], raw.accel_x, config_.accel_lpf_shift);
        out.accel_y = step_ema(accel_q8_[1], raw.accel_y, config_.accel_lpf_shift);
        out.accel_z = step_ema(accel_q8_[2], raw.accel_z, config_.accel_lpf_shift);
        return out;
    }

    // Normalizes DualSense raw 16-bit IMU counts to millidegrees/s (1000 mdps/deg)
    // and milli-g (1000 mg = 1g) using integer arithmetic.
    // DualSense/DS4 gyro: ~16.384 LSB/(deg/s) -> 1000 / 16.384 ≈ 61.035 mdps/LSB (625 / 1024 * 100).
    // DualSense/DS4 accel: 8192 LSB/g -> (raw * 1000) / 8192.
    [[nodiscard]] static NormalizedImuSample normalize(const ImuAxes &axes) noexcept {
        NormalizedImuSample norm{};
        norm.gyro_mdps_x = static_cast<int32_t>((static_cast<int64_t>(axes.gyro_x) * 62500LL) / 1024LL);
        norm.gyro_mdps_y = static_cast<int32_t>((static_cast<int64_t>(axes.gyro_y) * 62500LL) / 1024LL);
        norm.gyro_mdps_z = static_cast<int32_t>((static_cast<int64_t>(axes.gyro_z) * 62500LL) / 1024LL);
        norm.accel_mg_x = static_cast<int32_t>((static_cast<int64_t>(axes.accel_x) * 1000LL) / 8192LL);
        norm.accel_mg_y = static_cast<int32_t>((static_cast<int64_t>(axes.accel_y) * 1000LL) / 8192LL);
        norm.accel_mg_z = static_cast<int32_t>((static_cast<int64_t>(axes.accel_z) * 1000LL) / 8192LL);
        return norm;
    }

    void process_dualsense_report(uint8_t *report, uint16_t len) noexcept {
        if (config_.raw_mode || report == nullptr || len < 27u) {
            return;
        }
        ImuAxes raw{};
        raw.gyro_x = read_i16_le(report + 15);
        raw.gyro_y = read_i16_le(report + 17);
        raw.gyro_z = read_i16_le(report + 19);
        raw.accel_x = read_i16_le(report + 21);
        raw.accel_y = read_i16_le(report + 23);
        raw.accel_z = read_i16_le(report + 25);

        const ImuAxes filtered = process(raw);
        write_i16_le(report + 15, filtered.gyro_x);
        write_i16_le(report + 17, filtered.gyro_y);
        write_i16_le(report + 19, filtered.gyro_z);
        write_i16_le(report + 21, filtered.accel_x);
        write_i16_le(report + 23, filtered.accel_y);
        write_i16_le(report + 25, filtered.accel_z);
    }

private:
    static int16_t apply_deadband(int16_t value, uint16_t deadband) noexcept {
        if (deadband == 0u) {
            return value;
        }
        const int32_t abs_val = value < 0 ? -static_cast<int32_t>(value) : static_cast<int32_t>(value);
        return (abs_val <= static_cast<int32_t>(deadband)) ? 0 : value;
    }

    static int16_t step_ema(int32_t &state_q8, int16_t sample, uint8_t shift) noexcept {
        const int32_t sample_q8 = static_cast<int32_t>(sample) << 8;
        if (shift == 0u) {
            state_q8 = sample_q8;
            return sample;
        }
        state_q8 += (sample_q8 - state_q8) >> shift;
        const int32_t rounded = (state_q8 >= 0) ? ((state_q8 + 128) >> 8) : ((state_q8 - 128) >> 8);
        return static_cast<int16_t>(std::clamp<int32_t>(rounded, -32768, 32767));
    }

    static int16_t read_i16_le(const uint8_t *src) noexcept {
        return static_cast<int16_t>(static_cast<uint16_t>(src[0]) | (static_cast<uint16_t>(src[1]) << 8));
    }

    static void write_i16_le(uint8_t *dst, int16_t value) noexcept {
        const uint16_t u = static_cast<uint16_t>(value);
        dst[0] = static_cast<uint8_t>(u & 0xFFu);
        dst[1] = static_cast<uint8_t>((u >> 8) & 0xFFu);
    }

    ImuFilterConfig config_{};
    int32_t gyro_q8_[3]{};
    int32_t accel_q8_[3]{};
    bool initialized_ = false;
};

} // namespace ds5::imu

#endif // DS5_BRIDGE_IMU_FILTER_H
