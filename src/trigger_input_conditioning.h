#ifndef DS5_BRIDGE_TRIGGER_INPUT_CONDITIONING_H
#define DS5_BRIDGE_TRIGGER_INPUT_CONDITIONING_H

#include <algorithm>
#include <cstdint>

namespace ds5::trigger_input {

inline constexpr uint8_t kMaxTriggerDeadzone = 64u;
inline constexpr uint8_t kL2DigitalBit = 0x04u;
inline constexpr uint8_t kR2DigitalBit = 0x08u;

struct TriggerSample {
    uint8_t analog = 0u;
    bool digital_pressed = false;
};

struct TriggerConditioningConfig {
    uint8_t l2_deadzone = 0u;
    uint8_t r2_deadzone = 0u;
    uint8_t l2_hair_trigger_threshold = 0u;
    uint8_t r2_hair_trigger_threshold = 0u;
    bool enforce_analog_digital_coherence = true;
};

// Validates raw L2/R2 analog/digital coherence and applies configurable
// inner deadzones and rapid hair-trigger thresholds (integer-only).
class TriggerInputConditioner {
public:
    void reset() noexcept {
        config_ = TriggerConditioningConfig{};
    }

    void configure(const TriggerConditioningConfig &config) noexcept {
        config_.l2_deadzone = std::min(config.l2_deadzone, kMaxTriggerDeadzone);
        config_.r2_deadzone = std::min(config.r2_deadzone, kMaxTriggerDeadzone);
        config_.l2_hair_trigger_threshold = config.l2_hair_trigger_threshold;
        config_.r2_hair_trigger_threshold = config.r2_hair_trigger_threshold;
        config_.enforce_analog_digital_coherence = config.enforce_analog_digital_coherence;
    }

    [[nodiscard]] const TriggerConditioningConfig &config() const noexcept {
        return config_;
    }

    [[nodiscard]] static TriggerSample process_channel(
        uint8_t raw_analog,
        bool raw_digital,
        uint8_t deadzone,
        uint8_t hair_threshold,
        bool enforce_coherence
    ) noexcept {
        uint8_t analog = raw_analog;
        bool digital = raw_digital;

        const uint8_t clamped_dz = std::min(deadzone, kMaxTriggerDeadzone);
        if (clamped_dz > 0u) {
            if (analog <= clamped_dz) {
                analog = 0u;
                if (enforce_coherence) {
                    digital = false;
                }
            } else {
                const uint32_t span = 255u - clamped_dz;
                const uint32_t scaled = (static_cast<uint32_t>(analog - clamped_dz) * 255u + (span / 2u)) / span;
                analog = static_cast<uint8_t>(std::min<uint32_t>(scaled, 255u));
            }
        }

        if (hair_threshold > 0u) {
            digital = (analog >= hair_threshold);
        } else if (enforce_coherence && digital && analog == 0u) {
            analog = 1u;
        }

        return {analog, digital};
    }

    void apply_dualsense_report(uint8_t *report, uint16_t len) const noexcept {
        if (report == nullptr || len < 9u) {
            return;
        }

        const bool l2_raw_dig = (report[8] & kL2DigitalBit) != 0u;
        const bool r2_raw_dig = (report[8] & kR2DigitalBit) != 0u;

        const TriggerSample l2 = process_channel(
            report[4],
            l2_raw_dig,
            config_.l2_deadzone,
            config_.l2_hair_trigger_threshold,
            config_.enforce_analog_digital_coherence
        );
        const TriggerSample r2 = process_channel(
            report[5],
            r2_raw_dig,
            config_.r2_deadzone,
            config_.r2_hair_trigger_threshold,
            config_.enforce_analog_digital_coherence
        );

        report[4] = l2.analog;
        report[5] = r2.analog;
        if (l2.digital_pressed) {
            report[8] |= kL2DigitalBit;
        } else {
            report[8] &= static_cast<uint8_t>(~kL2DigitalBit);
        }
        if (r2.digital_pressed) {
            report[8] |= kR2DigitalBit;
        } else {
            report[8] &= static_cast<uint8_t>(~kR2DigitalBit);
        }
    }

private:
    TriggerConditioningConfig config_{};
};

} // namespace ds5::trigger_input

#endif // DS5_BRIDGE_TRIGGER_INPUT_CONDITIONING_H
