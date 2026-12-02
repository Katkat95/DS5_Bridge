#include "trigger_mode_transition.h"

#include <algorithm>
#include <cstring>

namespace ds5::trigger_transition {

namespace {

[[nodiscard]] uint8_t scale_u8_clamped(uint8_t value, uint8_t num, uint8_t den) noexcept {
    if (den == 0u || value == 0u) {
        return 0u;
    }
    const uint16_t scaled = (static_cast<uint16_t>(value) * num) / den;
    return static_cast<uint8_t>(std::min<uint16_t>(scaled, 255u));
}

[[nodiscard]] uint8_t max_parameter_delta(const uint8_t *a, const uint8_t *b) noexcept {
    uint8_t max_delta = 0u;
    for (uint16_t i = 1u; i < kTriggerEffectBlockSize; ++i) {
        const uint8_t diff = (a[i] >= b[i]) ? static_cast<uint8_t>(a[i] - b[i])
                                            : static_cast<uint8_t>(b[i] - a[i]);
        if (diff > max_delta) {
            max_delta = diff;
        }
    }
    return max_delta;
}

} // namespace

void scale_trigger_effect_force(
    const uint8_t *raw_11,
    uint8_t *out_11,
    uint8_t num,
    uint8_t den
) noexcept {
    if (raw_11 == nullptr || out_11 == nullptr) {
        return;
    }
    std::memcpy(out_11, raw_11, kTriggerEffectBlockSize);
    const uint8_t mode = out_11[0];
    switch (mode) {
        case 0x01u:
        case 0x06u:
            out_11[2] = scale_u8_clamped(out_11[2], num, den);
            break;
        case 0x02u:
        case 0x25u:
        case 0x26u:
            out_11[3] = scale_u8_clamped(out_11[3], num, den);
            break;
        case 0x21u:
        case 0x22u:
        case 0x23u:
        case 0x27u: {
            const uint32_t zones =
                static_cast<uint32_t>(out_11[3])
                | (static_cast<uint32_t>(out_11[4]) << 8)
                | (static_cast<uint32_t>(out_11[5]) << 16)
                | (static_cast<uint32_t>(out_11[6]) << 24);
            uint32_t scaled_zones = 0u;
            for (uint32_t i = 0u; i < 10u; ++i) {
                const uint8_t z = static_cast<uint8_t>((zones >> (3u * i)) & 0x07u);
                const uint8_t sz = scale_u8_clamped(z, num, den) & 0x07u;
                scaled_zones |= (static_cast<uint32_t>(sz) << (3u * i));
            }
            out_11[3] = static_cast<uint8_t>(scaled_zones & 0xFFu);
            out_11[4] = static_cast<uint8_t>((scaled_zones >> 8) & 0xFFu);
            out_11[5] = static_cast<uint8_t>((scaled_zones >> 16) & 0xFFu);
            out_11[6] = static_cast<uint8_t>((scaled_zones >> 24) & 0xFFu);
            break;
        }
        default:
            break;
    }
}

void TriggerChannelSmoother::reset() noexcept {
    std::memset(active_block_, 0, sizeof(active_block_));
    std::memset(target_block_, 0, sizeof(target_block_));
    has_active_ = false;
    has_emitted_ = false;
    has_mode_change_ = false;
    in_transition_ = false;
    phase_ = Phase::Idle;
    last_emit_us_ = 0u;
    last_mode_change_us_ = 0u;
    suppressed_oscillations_ = 0u;
}

bool TriggerChannelSmoother::submit_target(
    const uint8_t *target_11,
    uint32_t now_us,
    uint8_t *out_11
) noexcept {
    if (target_11 == nullptr || out_11 == nullptr) {
        return false;
    }

    if (!has_active_) {
        std::memcpy(active_block_, target_11, kTriggerEffectBlockSize);
        std::memcpy(target_block_, target_11, kTriggerEffectBlockSize);
        std::memcpy(out_11, target_11, kTriggerEffectBlockSize);
        has_active_ = true;
        has_emitted_ = true;
        in_transition_ = false;
        phase_ = Phase::Idle;
        last_emit_us_ = now_us;
        return true;
    }

    const uint8_t current_mode = active_block_[0];
    const uint8_t next_mode = target_11[0];

    if (current_mode == next_mode && !in_transition_) {
        if (max_parameter_delta(active_block_, target_11) <= kSetpointHysteresisDelta) {
            ++suppressed_oscillations_;
            return false;
        }
        std::memcpy(active_block_, target_11, kTriggerEffectBlockSize);
        std::memcpy(target_block_, target_11, kTriggerEffectBlockSize);
        std::memcpy(out_11, target_11, kTriggerEffectBlockSize);
        has_emitted_ = true;
        last_emit_us_ = now_us;
        return true;
    }

    if (!in_transition_ || target_block_[0] != next_mode) {
        if (has_mode_change_ && static_cast<uint32_t>(now_us - last_mode_change_us_) < kModeChatterDwellUs) {
            ++suppressed_oscillations_;
            return in_transition_ ? tick(now_us, out_11) : false;
        }
        last_mode_change_us_ = now_us;
        has_mode_change_ = true;
        std::memcpy(target_block_, target_11, kTriggerEffectBlockSize);
        if (is_active_trigger_mode(current_mode) && current_mode != next_mode) {
            phase_ = Phase::ReleaseOld;
        } else if (is_active_trigger_mode(next_mode)) {
            phase_ = Phase::EngageNew;
        } else {
            phase_ = Phase::FinalTarget;
        }
        in_transition_ = true;
    } else {
        if (max_parameter_delta(target_block_, target_11) > kSetpointHysteresisDelta) {
            std::memcpy(target_block_, target_11, kTriggerEffectBlockSize);
        } else {
            ++suppressed_oscillations_;
        }
    }

    return tick(now_us, out_11);
}

bool TriggerChannelSmoother::tick(uint32_t now_us, uint8_t *out_11) noexcept {
    if (!in_transition_ || out_11 == nullptr) {
        return false;
    }
    if (has_emitted_ && static_cast<uint32_t>(now_us - last_emit_us_) < min_interval_us_) {
        return false;
    }

    switch (phase_) {
        case Phase::ReleaseOld:
            scale_trigger_effect_force(active_block_, out_11, kAttenuationNum, kAttenuationDen);
            last_emit_us_ = now_us;
            has_emitted_ = true;
            phase_ = is_active_trigger_mode(target_block_[0])
                ? Phase::EngageNew
                : Phase::FinalTarget;
            return true;

        case Phase::EngageNew:
            scale_trigger_effect_force(target_block_, out_11, kAttenuationNum, kAttenuationDen);
            last_emit_us_ = now_us;
            has_emitted_ = true;
            phase_ = Phase::FinalTarget;
            return true;

        case Phase::FinalTarget:
            std::memcpy(active_block_, target_block_, kTriggerEffectBlockSize);
            std::memcpy(out_11, target_block_, kTriggerEffectBlockSize);
            last_emit_us_ = now_us;
            has_emitted_ = true;
            in_transition_ = false;
            phase_ = Phase::Idle;
            return true;

        case Phase::Idle:
        default:
            in_transition_ = false;
            return false;
    }
}

void DualTriggerTransitionSmoother::reset() noexcept {
    right_.reset();
    left_.reset();
}

void DualTriggerTransitionSmoother::apply_to_common_payload(
    uint8_t *payload,
    uint16_t len,
    uint32_t now_us
) noexcept {
    if (payload == nullptr || len < kMinCommonPayloadSize) {
        return;
    }
    uint8_t out_block[kTriggerEffectBlockSize]{};
    if (payload[kValidFlag0Offset] & kFlag0RightTriggerEffect) {
        if (right_.submit_target(payload + kRightTriggerOffset, now_us, out_block)) {
            std::memcpy(payload + kRightTriggerOffset, out_block, kTriggerEffectBlockSize);
        } else {
            payload[kValidFlag0Offset] &= static_cast<uint8_t>(~kFlag0RightTriggerEffect);
        }
    }
    if (payload[kValidFlag0Offset] & kFlag0LeftTriggerEffect) {
        if (left_.submit_target(payload + kLeftTriggerOffset, now_us, out_block)) {
            std::memcpy(payload + kLeftTriggerOffset, out_block, kTriggerEffectBlockSize);
        } else {
            payload[kValidFlag0Offset] &= static_cast<uint8_t>(~kFlag0LeftTriggerEffect);
        }
    }
}

bool DualTriggerTransitionSmoother::tick_common_payload(
    uint8_t *payload,
    uint16_t len,
    uint32_t now_us
) noexcept {
    if (payload == nullptr || len < kMinCommonPayloadSize) {
        return false;
    }
    bool emitted = false;
    uint8_t out_block[kTriggerEffectBlockSize]{};
    if (right_.tick(now_us, out_block)) {
        payload[kValidFlag0Offset] |= kFlag0RightTriggerEffect;
        std::memcpy(payload + kRightTriggerOffset, out_block, kTriggerEffectBlockSize);
        emitted = true;
    }
    if (left_.tick(now_us, out_block)) {
        payload[kValidFlag0Offset] |= kFlag0LeftTriggerEffect;
        std::memcpy(payload + kLeftTriggerOffset, out_block, kTriggerEffectBlockSize);
        emitted = true;
    }
    return emitted;
}

} // namespace ds5::trigger_transition
