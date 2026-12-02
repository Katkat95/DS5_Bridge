#ifndef DS5_BRIDGE_IMU_BIAS_CALIBRATOR_H
#define DS5_BRIDGE_IMU_BIAS_CALIBRATOR_H

#include <algorithm>
#include <cstdint>

#include "imu_filter.h"

namespace ds5::imu {

inline constexpr uint16_t kDefaultStillnessSamples = 128u;
inline constexpr uint16_t kMinStillnessSamples = 16u;
inline constexpr uint16_t kMaxStillnessSamples = 1024u;
inline constexpr int16_t kDefaultGyroStillThresholdLsb = 32;
inline constexpr int16_t kDefaultAccelStillThresholdLsb = 96;
inline constexpr int16_t kMaxCalibratedGyroBiasLsb = 512;

struct ImuBiasConfig {
    bool enabled = false;
    uint16_t stillness_samples = kDefaultStillnessSamples;
    int16_t gyro_still_threshold_lsb = kDefaultGyroStillThresholdLsb;
    int16_t accel_still_threshold_lsb = kDefaultAccelStillThresholdLsb;
};

// Automatic resting gyro bias calibrator during detected stillness phases
// (integer-only, zero-allocation).
class ImuBiasCalibrator {
public:
    void reset() noexcept {
        bias_gyro_[0] = bias_gyro_[1] = bias_gyro_[2] = 0;
        sum_gyro_[0] = sum_gyro_[1] = sum_gyro_[2] = 0;
        still_count_ = 0u;
        has_prev_ = false;
        calibrated_ = false;
        prev_ = ImuAxes{};
    }

    void configure(const ImuBiasConfig &config) noexcept {
        const bool was_enabled = config_.enabled;
        config_.enabled = config.enabled;
        config_.stillness_samples = std::clamp(
            config.stillness_samples,
            kMinStillnessSamples,
            kMaxStillnessSamples
        );
        config_.gyro_still_threshold_lsb = std::clamp<int16_t>(config.gyro_still_threshold_lsb, 4, 128);
        config_.accel_still_threshold_lsb = std::clamp<int16_t>(config.accel_still_threshold_lsb, 16, 512);
        if (!config_.enabled && was_enabled) {
            reset();
        }
    }

    [[nodiscard]] bool enabled() const noexcept { return config_.enabled; }
    [[nodiscard]] bool calibrated() const noexcept { return calibrated_; }
    [[nodiscard]] int16_t bias_gyro_x() const noexcept { return bias_gyro_[0]; }
    [[nodiscard]] int16_t bias_gyro_y() const noexcept { return bias_gyro_[1]; }
    [[nodiscard]] int16_t bias_gyro_z() const noexcept { return bias_gyro_[2]; }

    [[nodiscard]] ImuAxes apply(const ImuAxes &raw) noexcept {
        if (!config_.enabled) {
            return raw;
        }

        const bool within_resting_range =
            abs_i32(raw.gyro_x) <= kMaxCalibratedGyroBiasLsb &&
            abs_i32(raw.gyro_y) <= kMaxCalibratedGyroBiasLsb &&
            abs_i32(raw.gyro_z) <= kMaxCalibratedGyroBiasLsb;

        bool is_still = false;
        if (has_prev_ && within_resting_range) {
            is_still =
                abs_i32(static_cast<int32_t>(raw.gyro_x) - prev_.gyro_x) <= config_.gyro_still_threshold_lsb &&
                abs_i32(static_cast<int32_t>(raw.gyro_y) - prev_.gyro_y) <= config_.gyro_still_threshold_lsb &&
                abs_i32(static_cast<int32_t>(raw.gyro_z) - prev_.gyro_z) <= config_.gyro_still_threshold_lsb &&
                abs_i32(static_cast<int32_t>(raw.accel_x) - prev_.accel_x) <= config_.accel_still_threshold_lsb &&
                abs_i32(static_cast<int32_t>(raw.accel_y) - prev_.accel_y) <= config_.accel_still_threshold_lsb &&
                abs_i32(static_cast<int32_t>(raw.accel_z) - prev_.accel_z) <= config_.accel_still_threshold_lsb;
        }

        prev_ = raw;
        has_prev_ = true;

        if (is_still) {
            sum_gyro_[0] += raw.gyro_x;
            sum_gyro_[1] += raw.gyro_y;
            sum_gyro_[2] += raw.gyro_z;
            ++still_count_;
            if (still_count_ >= config_.stillness_samples) {
                const int32_t count = static_cast<int32_t>(still_count_);
                for (int i = 0; i < 3; ++i) {
                    const int32_t mean = sum_gyro_[i] / count;
                    bias_gyro_[i] = static_cast<int16_t>(
                        std::clamp<int32_t>(mean, -kMaxCalibratedGyroBiasLsb, kMaxCalibratedGyroBiasLsb)
                    );
                    sum_gyro_[i] = 0;
                }
                still_count_ = 0u;
                calibrated_ = true;
            }
        } else {
            still_count_ = 0u;
            sum_gyro_[0] = sum_gyro_[1] = sum_gyro_[2] = 0;
        }

        ImuAxes out = raw;
        if (calibrated_) {
            out.gyro_x = saturate_i16(static_cast<int32_t>(raw.gyro_x) - bias_gyro_[0]);
            out.gyro_y = saturate_i16(static_cast<int32_t>(raw.gyro_y) - bias_gyro_[1]);
            out.gyro_z = saturate_i16(static_cast<int32_t>(raw.gyro_z) - bias_gyro_[2]);
        }
        return out;
    }

    void process_dualsense_report(uint8_t *report, uint16_t len) noexcept {
        if (!config_.enabled || report == nullptr || len < 27u) {
            return;
        }
        ImuAxes raw{};
        raw.gyro_x = read_i16_le(report + 15);
        raw.gyro_y = read_i16_le(report + 17);
        raw.gyro_z = read_i16_le(report + 19);
        raw.accel_x = read_i16_le(report + 21);
        raw.accel_y = read_i16_le(report + 23);
        raw.accel_z = read_i16_le(report + 25);

        const ImuAxes corrected = apply(raw);
        write_i16_le(report + 15, corrected.gyro_x);
        write_i16_le(report + 17, corrected.gyro_y);
        write_i16_le(report + 19, corrected.gyro_z);
    }

private:
    static int32_t abs_i32(int32_t v) noexcept {
        return v < 0 ? -v : v;
    }

    static int16_t saturate_i16(int32_t v) noexcept {
        return static_cast<int16_t>(std::clamp<int32_t>(v, -32768, 32767));
    }

    static int16_t read_i16_le(const uint8_t *src) noexcept {
        return static_cast<int16_t>(static_cast<uint16_t>(src[0]) | (static_cast<uint16_t>(src[1]) << 8));
    }

    static void write_i16_le(uint8_t *dst, int16_t value) noexcept {
        const uint16_t u = static_cast<uint16_t>(value);
        dst[0] = static_cast<uint8_t>(u & 0xFFu);
        dst[1] = static_cast<uint8_t>((u >> 8) & 0xFFu);
    }

    ImuBiasConfig config_{};
    int16_t bias_gyro_[3]{};
    int32_t sum_gyro_[3]{};
    uint16_t still_count_ = 0u;
    ImuAxes prev_{};
    bool has_prev_ = false;
    bool calibrated_ = false;
};

} // namespace ds5::imu

#endif // DS5_BRIDGE_IMU_BIAS_CALIBRATOR_H
