#ifndef DS5_BRIDGE_ADAPTIVE_TRIGGER_VALIDATOR_H
#define DS5_BRIDGE_ADAPTIVE_TRIGGER_VALIDATOR_H

#include <algorithm>
#include <cstdint>
#include <cstring>

namespace ds5::adaptive_trigger {

inline constexpr uint16_t kTriggerEffectBlockSize = 11u;
inline constexpr uint8_t kMaxVibrationFrequencyHz = 60u;
inline constexpr uint8_t kMaxExtendedVibrationFrequencyHz = 120u;
inline constexpr uint8_t kMaxExtendedStrength = 8u;
inline constexpr uint8_t kMaxMotorPowerReductionNibble = 7u;
inline constexpr uint8_t kMinSafeTriggerPosition = 12u;
inline constexpr uint8_t kMaxSafeTriggerPosition = 240u;
inline constexpr uint8_t kMaxEndStopContinuousForce = 220u;

enum class ValidationStatus : uint8_t {
    Valid = 0,
    Clamped = 1,
    RejectedResetToOff = 2,
};

[[nodiscard]] inline bool is_supported_mode(uint8_t mode) noexcept {
    switch (mode) {
        case 0x00u: // Off
        case 0x01u: // Continuous resistance
        case 0x02u: // Section / weapon resistance
        case 0x05u: // No-resistance / calibration
        case 0x06u: // Vibration / machine
        case 0x21u: // Extended feedback
        case 0x22u: // Extended slope feedback
        case 0x23u: // Extended multiple-position feedback
        case 0x25u: // Extended weapon
        case 0x26u: // Extended vibration
        case 0x27u: // Extended multiple-position vibration
            return true;
        default:
            return false;
    }
}

[[nodiscard]] inline uint8_t sanitize_motor_power(uint8_t raw_power) noexcept {
    const uint8_t right_nibble = std::min<uint8_t>(raw_power & 0x0Fu, kMaxMotorPowerReductionNibble);
    const uint8_t left_nibble = std::min<uint8_t>((raw_power >> 4) & 0x0Fu, kMaxMotorPowerReductionNibble);
    return static_cast<uint8_t>(right_nibble | (left_nibble << 4));
}

// Validates and sanitizes an 11-byte DualSense adaptive trigger effect block
// (force, position, and frequency bounds) for both local profiles and 0x31
// game passthrough payloads.
inline ValidationStatus validate_and_sanitize_effect(
    const uint8_t *raw_11,
    uint8_t *out_11
) noexcept {
    if (raw_11 == nullptr || out_11 == nullptr) {
        return ValidationStatus::RejectedResetToOff;
    }

    uint8_t buf[kTriggerEffectBlockSize]{};
    std::memcpy(buf, raw_11, kTriggerEffectBlockSize);
    const uint8_t mode = buf[0];

    if (!is_supported_mode(mode)) {
        std::memset(out_11, 0, kTriggerEffectBlockSize);
        return ValidationStatus::RejectedResetToOff;
    }

    bool clamped = false;
    switch (mode) {
        case 0x00u:
        case 0x05u:
            for (uint16_t i = 1u; i < kTriggerEffectBlockSize; ++i) {
                if (buf[i] != 0u) {
                    buf[i] = 0u;
                    clamped = true;
                }
            }
            break;

        case 0x01u: // Continuous: [1]=start_pos, [2]=force
            if (buf[1] < kMinSafeTriggerPosition) {
                buf[1] = kMinSafeTriggerPosition;
                clamped = true;
            } else if (buf[1] > kMaxSafeTriggerPosition) {
                buf[1] = kMaxSafeTriggerPosition;
                clamped = true;
            }
            if (buf[2] > kMaxEndStopContinuousForce) {
                buf[2] = kMaxEndStopContinuousForce;
                clamped = true;
            }
            for (uint16_t i = 3u; i < kTriggerEffectBlockSize; ++i) {
                if (buf[i] != 0u) {
                    buf[i] = 0u;
                    clamped = true;
                }
            }
            break;

        case 0x02u: // Section: [1]=start_pos, [2]=end_pos (>= start_pos), [3]=force
            if (buf[1] < kMinSafeTriggerPosition) {
                buf[1] = kMinSafeTriggerPosition;
                clamped = true;
            } else if (buf[1] > kMaxSafeTriggerPosition) {
                buf[1] = kMaxSafeTriggerPosition;
                clamped = true;
            }
            if (buf[2] < buf[1]) {
                buf[2] = buf[1];
                clamped = true;
            } else if (buf[2] > kMaxSafeTriggerPosition) {
                buf[2] = kMaxSafeTriggerPosition;
                clamped = true;
            }
            if (buf[3] > kMaxEndStopContinuousForce) {
                buf[3] = kMaxEndStopContinuousForce;
                clamped = true;
            }
            for (uint16_t i = 4u; i < kTriggerEffectBlockSize; ++i) {
                if (buf[i] != 0u) {
                    buf[i] = 0u;
                    clamped = true;
                }
            }
            break;

        case 0x06u: // Vibration: [1]=freq (1..60 Hz if active), [2]=amplitude, [3]=start_pos
            if (buf[1] > kMaxVibrationFrequencyHz) {
                buf[1] = kMaxVibrationFrequencyHz;
                clamped = true;
            }
            if (buf[2] > kMaxEndStopContinuousForce) {
                buf[2] = kMaxEndStopContinuousForce;
                clamped = true;
            }
            if (buf[1] == 0u && buf[2] != 0u) {
                buf[2] = 0u;
                clamped = true;
            }
            if (buf[3] < kMinSafeTriggerPosition) {
                buf[3] = kMinSafeTriggerPosition;
                clamped = true;
            } else if (buf[3] > kMaxSafeTriggerPosition) {
                buf[3] = kMaxSafeTriggerPosition;
                clamped = true;
            }
            for (uint16_t i = 4u; i < kTriggerEffectBlockSize; ++i) {
                if (buf[i] != 0u) {
                    buf[i] = 0u;
                    clamped = true;
                }
            }
            break;

        case 0x25u: // Extended weapon: [1]=start_mask, [2]=end_mask, [3]=strength (<= 8)
            if (buf[3] > kMaxExtendedStrength) {
                buf[3] = kMaxExtendedStrength;
                clamped = true;
            }
            for (uint16_t i = 4u; i < kTriggerEffectBlockSize; ++i) {
                if (buf[i] != 0u) {
                    buf[i] = 0u;
                    clamped = true;
                }
            }
            break;

        case 0x26u: // Extended vibration: [3]=amplitude (<= 8), [9]=frequency (<= 120 Hz)
            if (buf[3] > kMaxExtendedStrength) {
                buf[3] = kMaxExtendedStrength;
                clamped = true;
            }
            if (buf[9] > kMaxExtendedVibrationFrequencyHz) {
                buf[9] = kMaxExtendedVibrationFrequencyHz;
                clamped = true;
            }
            if (buf[9] == 0u && buf[3] != 0u) {
                buf[3] = 0u;
                clamped = true;
            }
            break;

        case 0x21u:
        case 0x22u:
        case 0x23u:
        case 0x27u:
        default:
            // Extended multi-zone modes: clamp frequency byte [9] if vibration (0x27).
            if (mode == 0x27u && buf[9] > kMaxExtendedVibrationFrequencyHz) {
                buf[9] = kMaxExtendedVibrationFrequencyHz;
                clamped = true;
            }
            break;
    }

    std::memcpy(out_11, buf, kTriggerEffectBlockSize);
    return clamped ? ValidationStatus::Clamped : ValidationStatus::Valid;
}

// Sanitizes adaptive trigger blocks and motor power inside a 47+ byte
// DualSense output common payload (offsets matching controller_output_state).
inline void sanitize_passthrough_common_payload(uint8_t *payload, uint16_t len) noexcept {
    if (payload == nullptr) {
        return;
    }
    constexpr uint16_t kValidFlag0Offset = 0u;
    constexpr uint16_t kValidFlag1Offset = 1u;
    constexpr uint16_t kRightTriggerOffset = 10u;
    constexpr uint16_t kLeftTriggerOffset = 21u;
    constexpr uint16_t kTriggerPowerOffset = 36u;

    if (len > kRightTriggerOffset + kTriggerEffectBlockSize - 1u &&
        (payload[kValidFlag0Offset] & 0x04u) != 0u) {
        (void)validate_and_sanitize_effect(
            payload + kRightTriggerOffset,
            payload + kRightTriggerOffset
        );
    }
    if (len > kLeftTriggerOffset + kTriggerEffectBlockSize - 1u &&
        (payload[kValidFlag0Offset] & 0x08u) != 0u) {
        (void)validate_and_sanitize_effect(
            payload + kLeftTriggerOffset,
            payload + kLeftTriggerOffset
        );
    }
    if (len > kTriggerPowerOffset && (payload[kValidFlag1Offset] & 0x04u) != 0u) {
        payload[kTriggerPowerOffset] = sanitize_motor_power(payload[kTriggerPowerOffset]);
    }
}

} // namespace ds5::adaptive_trigger

#endif // DS5_BRIDGE_ADAPTIVE_TRIGGER_VALIDATOR_H
