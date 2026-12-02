#ifndef DS5_BRIDGE_TRIGGER_MODE_TRANSITION_H
#define DS5_BRIDGE_TRIGGER_MODE_TRANSITION_H

#include <cstdint>

namespace ds5::trigger_transition {

inline constexpr uint16_t kTriggerEffectBlockSize = 11u;
inline constexpr uint32_t kMinTransitionIntervalUs = 15000u; // ~66.7 Hz max to avoid L2CAP saturation
inline constexpr uint32_t kModeChatterDwellUs = 45000u;     // Minimum dwell between mode flips from noisy thresholds
inline constexpr uint8_t kSetpointHysteresisDelta = 3u;     // Ignore <= 3 LSB parameter jitter within same mode
inline constexpr uint8_t kAttenuationNum = 1u;
inline constexpr uint8_t kAttenuationDen = 2u;

inline constexpr uint16_t kValidFlag0Offset = 0u;
inline constexpr uint8_t kFlag0RightTriggerEffect = 0x04u;
inline constexpr uint8_t kFlag0LeftTriggerEffect = 0x08u;
inline constexpr uint16_t kRightTriggerOffset = 10u;
inline constexpr uint16_t kLeftTriggerOffset = 21u;
inline constexpr uint16_t kMinCommonPayloadSize = kLeftTriggerOffset + kTriggerEffectBlockSize;

[[nodiscard]] inline bool is_active_trigger_mode(uint8_t mode) noexcept {
    return mode != 0x00u && mode != 0x05u;
}

void scale_trigger_effect_force(
    const uint8_t *raw_11,
    uint8_t *out_11,
    uint8_t num,
    uint8_t den
) noexcept;

class TriggerChannelSmoother {
public:
    explicit TriggerChannelSmoother(uint32_t min_interval_us = kMinTransitionIntervalUs) noexcept
        : min_interval_us_(min_interval_us) {}

    void reset() noexcept;

    [[nodiscard]] bool in_transition() const noexcept {
        return in_transition_;
    }

    [[nodiscard]] uint32_t suppressed_oscillations() const noexcept {
        return suppressed_oscillations_;
    }

    bool submit_target(const uint8_t *target_11, uint32_t now_us, uint8_t *out_11) noexcept;
    bool tick(uint32_t now_us, uint8_t *out_11) noexcept;

private:
    enum class Phase : uint8_t {
        Idle = 0,
        ReleaseOld = 1,
        EngageNew = 2,
        FinalTarget = 3,
    };

    uint32_t min_interval_us_ = kMinTransitionIntervalUs;
    uint8_t active_block_[kTriggerEffectBlockSize]{};
    uint8_t target_block_[kTriggerEffectBlockSize]{};
    bool has_active_ = false;
    bool has_emitted_ = false;
    bool has_mode_change_ = false;
    bool in_transition_ = false;
    Phase phase_ = Phase::Idle;
    uint32_t last_emit_us_ = 0u;
    uint32_t last_mode_change_us_ = 0u;
    uint32_t suppressed_oscillations_ = 0u;
};

class DualTriggerTransitionSmoother {
public:
    explicit DualTriggerTransitionSmoother(uint32_t min_interval_us = kMinTransitionIntervalUs) noexcept
        : right_(min_interval_us), left_(min_interval_us) {}

    void reset() noexcept;

    [[nodiscard]] bool in_transition() const noexcept {
        return right_.in_transition() || left_.in_transition();
    }

    [[nodiscard]] uint32_t suppressed_oscillations() const noexcept {
        return right_.suppressed_oscillations() + left_.suppressed_oscillations();
    }

    void apply_to_common_payload(uint8_t *payload, uint16_t len, uint32_t now_us) noexcept;
    bool tick_common_payload(uint8_t *payload, uint16_t len, uint32_t now_us) noexcept;

private:
    TriggerChannelSmoother right_;
    TriggerChannelSmoother left_;
};

} // namespace ds5::trigger_transition

#endif // DS5_BRIDGE_TRIGGER_MODE_TRANSITION_H
