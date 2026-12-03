#ifndef DS5_BRIDGE_CALIBRATION_NVS_STORE_H
#define DS5_BRIDGE_CALIBRATION_NVS_STORE_H

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>

#include "imu_bias_calibrator.h"
#include "micro_drift_guard.h"
#include "nvs_wear_ring.h"
#include "radial_deadzone.h"
#include "trigger_input_conditioning.h"

namespace ds5::calibration_store {

inline constexpr uint32_t kCalibrationRecordTag = 0x43414C31u; // 'CAL1'
inline constexpr uint16_t kCalibrationTableVersion = 1u;
inline constexpr size_t kEncodedCalibrationSize = 44u;
static_assert(kEncodedCalibrationSize <= ds5::nvs_wear::kMaxPayloadBytes,
              "Calibration table must fit inside one NVS wear-ring payload");

struct CalibrationTable {
    uint16_t version = kCalibrationTableVersion;
    ds5::radial_deadzone::StickCalibrationConfig left_stick{};
    ds5::radial_deadzone::StickCalibrationConfig right_stick{};
    ds5::micro_drift_guard::MicroDriftGuardConfig left_drift{};
    ds5::micro_drift_guard::MicroDriftGuardConfig right_drift{};
    ds5::trigger_input::TriggerConditioningConfig triggers{};
    ds5::imu::ImuBiasConfig imu_bias{};
};

namespace detail {

inline void write_u16_le(uint8_t *dst, uint16_t v) noexcept {
    dst[0] = static_cast<uint8_t>(v & 0xFFu);
    dst[1] = static_cast<uint8_t>((v >> 8) & 0xFFu);
}

inline uint16_t read_u16_le(const uint8_t *src) noexcept {
    return static_cast<uint16_t>(src[0]) | static_cast<uint16_t>(static_cast<uint16_t>(src[1]) << 8);
}

inline void encode_stick(const ds5::radial_deadzone::StickCalibrationConfig &s, uint8_t *dst) noexcept {
    dst[0] = std::min(s.inner_deadzone_percent, ds5::radial_deadzone::kMaxPercent);
    dst[1] = std::min(s.outer_deadzone_percent, ds5::radial_deadzone::kMaxOuterPercent);
    dst[2] = static_cast<uint8_t>(std::clamp(
        s.center_offset_x,
        static_cast<int8_t>(-ds5::radial_deadzone::kMaxCenterOffset),
        ds5::radial_deadzone::kMaxCenterOffset
    ));
    dst[3] = static_cast<uint8_t>(std::clamp(
        s.center_offset_y,
        static_cast<int8_t>(-ds5::radial_deadzone::kMaxCenterOffset),
        ds5::radial_deadzone::kMaxCenterOffset
    ));
    for (size_t q = 0; q < 4u; ++q) {
        const uint16_t gain = std::clamp(
            s.quadrant_gain_milli[q],
            ds5::radial_deadzone::kMinQuadrantGainMilli,
            ds5::radial_deadzone::kMaxQuadrantGainMilli
        );
        write_u16_le(dst + 4u + q * 2u, gain);
    }
}

inline void decode_stick(const uint8_t *src, ds5::radial_deadzone::StickCalibrationConfig &out) noexcept {
    out.inner_deadzone_percent = std::min(src[0], ds5::radial_deadzone::kMaxPercent);
    out.outer_deadzone_percent = std::min(src[1], ds5::radial_deadzone::kMaxOuterPercent);
    out.center_offset_x = std::clamp(
        static_cast<int8_t>(src[2]),
        static_cast<int8_t>(-ds5::radial_deadzone::kMaxCenterOffset),
        ds5::radial_deadzone::kMaxCenterOffset
    );
    out.center_offset_y = std::clamp(
        static_cast<int8_t>(src[3]),
        static_cast<int8_t>(-ds5::radial_deadzone::kMaxCenterOffset),
        ds5::radial_deadzone::kMaxCenterOffset
    );
    for (size_t q = 0; q < 4u; ++q) {
        out.quadrant_gain_milli[q] = std::clamp(
            read_u16_le(src + 4u + q * 2u),
            ds5::radial_deadzone::kMinQuadrantGainMilli,
            ds5::radial_deadzone::kMaxQuadrantGainMilli
        );
    }
}

} // namespace detail

inline bool encode_calibration_table(
    const CalibrationTable &table,
    uint8_t *out_bytes,
    size_t capacity,
    size_t *out_len = nullptr
) noexcept {
    if (out_bytes == nullptr || capacity < kEncodedCalibrationSize) {
        return false;
    }

    std::memset(out_bytes, 0, kEncodedCalibrationSize);
    detail::write_u16_le(out_bytes + 0u, kCalibrationTableVersion);
    detail::encode_stick(table.left_stick, out_bytes + 2u);
    detail::encode_stick(table.right_stick, out_bytes + 14u);

    out_bytes[26] = table.left_drift.enabled ? 1u : 0u;
    out_bytes[27] = std::clamp<uint8_t>(table.left_drift.window_radius, 1u, ds5::micro_drift_guard::kMaxWindowRadius);
    detail::write_u16_le(
        out_bytes + 28u,
        std::clamp(table.left_drift.settle_samples, ds5::micro_drift_guard::kMinSettleSamples, ds5::micro_drift_guard::kMaxSettleSamples)
    );

    out_bytes[30] = table.right_drift.enabled ? 1u : 0u;
    out_bytes[31] = std::clamp<uint8_t>(table.right_drift.window_radius, 1u, ds5::micro_drift_guard::kMaxWindowRadius);
    detail::write_u16_le(
        out_bytes + 32u,
        std::clamp(table.right_drift.settle_samples, ds5::micro_drift_guard::kMinSettleSamples, ds5::micro_drift_guard::kMaxSettleSamples)
    );

    out_bytes[34] = std::min(table.triggers.l2_deadzone, ds5::trigger_input::kMaxTriggerDeadzone);
    out_bytes[35] = std::min(table.triggers.r2_deadzone, ds5::trigger_input::kMaxTriggerDeadzone);
    out_bytes[36] = table.triggers.l2_hair_trigger_threshold;
    out_bytes[37] = table.triggers.r2_hair_trigger_threshold;
    out_bytes[38] = table.triggers.enforce_analog_digital_coherence ? 1u : 0u;

    out_bytes[39] = table.imu_bias.enabled ? 1u : 0u;
    detail::write_u16_le(
        out_bytes + 40u,
        std::clamp(table.imu_bias.stillness_samples, ds5::imu::kMinStillnessSamples, ds5::imu::kMaxStillnessSamples)
    );
    out_bytes[42] = static_cast<uint8_t>(std::clamp<int16_t>(table.imu_bias.gyro_still_threshold_lsb, 4, 128));
    out_bytes[43] = static_cast<uint8_t>(std::clamp<int16_t>(table.imu_bias.accel_still_threshold_lsb, 16, 512) / 4);

    if (out_len != nullptr) {
        *out_len = kEncodedCalibrationSize;
    }
    return true;
}

inline bool decode_calibration_table(
    const uint8_t *bytes,
    size_t len,
    CalibrationTable &out_table
) noexcept {
    if (bytes == nullptr || len < kEncodedCalibrationSize) {
        return false;
    }
    const uint16_t version = detail::read_u16_le(bytes + 0u);
    if (version != kCalibrationTableVersion) {
        return false;
    }

    CalibrationTable decoded{};
    decoded.version = version;
    detail::decode_stick(bytes + 2u, decoded.left_stick);
    detail::decode_stick(bytes + 14u, decoded.right_stick);

    decoded.left_drift.enabled = bytes[26] != 0u;
    decoded.left_drift.window_radius = std::clamp<uint8_t>(bytes[27], 1u, ds5::micro_drift_guard::kMaxWindowRadius);
    decoded.left_drift.settle_samples = std::clamp(
        detail::read_u16_le(bytes + 28u),
        ds5::micro_drift_guard::kMinSettleSamples,
        ds5::micro_drift_guard::kMaxSettleSamples
    );

    decoded.right_drift.enabled = bytes[30] != 0u;
    decoded.right_drift.window_radius = std::clamp<uint8_t>(bytes[31], 1u, ds5::micro_drift_guard::kMaxWindowRadius);
    decoded.right_drift.settle_samples = std::clamp(
        detail::read_u16_le(bytes + 32u),
        ds5::micro_drift_guard::kMinSettleSamples,
        ds5::micro_drift_guard::kMaxSettleSamples
    );

    decoded.triggers.l2_deadzone = std::min(bytes[34], ds5::trigger_input::kMaxTriggerDeadzone);
    decoded.triggers.r2_deadzone = std::min(bytes[35], ds5::trigger_input::kMaxTriggerDeadzone);
    decoded.triggers.l2_hair_trigger_threshold = bytes[36];
    decoded.triggers.r2_hair_trigger_threshold = bytes[37];
    decoded.triggers.enforce_analog_digital_coherence = bytes[38] != 0u;

    decoded.imu_bias.enabled = bytes[39] != 0u;
    decoded.imu_bias.stillness_samples = std::clamp(
        detail::read_u16_le(bytes + 40u),
        ds5::imu::kMinStillnessSamples,
        ds5::imu::kMaxStillnessSamples
    );
    decoded.imu_bias.gyro_still_threshold_lsb = std::clamp<int16_t>(static_cast<int16_t>(bytes[42]), 4, 128);
    decoded.imu_bias.accel_still_threshold_lsb = std::clamp<int16_t>(
        static_cast<int16_t>(bytes[43]) * 4,
        16,
        512
    );

    out_table = decoded;
    return true;
}

class CalibrationNvsStore {
public:
    explicit CalibrationNvsStore(ds5::nvs_wear::NvsWearPorts ports) : ring_(ports) {}

    [[nodiscard]] ds5::nvs_wear::NvsLoadStatus load(CalibrationTable &out_table) const {
        std::array<uint8_t, kEncodedCalibrationSize> default_payload{};
        const CalibrationTable defaults{};
        (void)encode_calibration_table(defaults, default_payload.data(), default_payload.size());

        std::array<uint8_t, kEncodedCalibrationSize> loaded_payload{};
        const auto status = ring_.load(
            kCalibrationRecordTag,
            loaded_payload.data(),
            loaded_payload.size(),
            default_payload.data()
        );
        if (status == ds5::nvs_wear::NvsLoadStatus::IoError) {
            out_table = defaults;
            return ds5::nvs_wear::NvsLoadStatus::IoError;
        }
        if (!decode_calibration_table(loaded_payload.data(), loaded_payload.size(), out_table)) {
            out_table = defaults;
            return ds5::nvs_wear::NvsLoadStatus::FallbackDefault;
        }
        return status;
    }

    [[nodiscard]] bool save(const CalibrationTable &table) {
        std::array<uint8_t, kEncodedCalibrationSize> payload{};
        if (!encode_calibration_table(table, payload.data(), payload.size())) {
            return false;
        }
        return ring_.save(kCalibrationRecordTag, payload.data(), payload.size());
    }

private:
    ds5::nvs_wear::NvsWearRing ring_;
};

} // namespace ds5::calibration_store

#endif // DS5_BRIDGE_CALIBRATION_NVS_STORE_H
