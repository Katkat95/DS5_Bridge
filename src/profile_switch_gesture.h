#ifndef DS5_BRIDGE_PROFILE_SWITCH_GESTURE_H
#define DS5_BRIDGE_PROFILE_SWITCH_GESTURE_H

#include <cstdint>

namespace ds5::profile_switch {

struct RgbColor {
    uint8_t r = 0;
    uint8_t g = 0;
    uint8_t b = 0;
};

enum class LedAction : uint8_t {
    None = 0,
    SetColor = 1,
    Restore = 2,
};

struct StepResult {
    bool toggle_triggered = false;
    bool mask_combo_buttons = false;
};

struct FlashStepResult {
    LedAction action = LedAction::None;
    RgbColor color{};
};

/**
 * Pure state machine for the PS + Touchpad 2.5 s hardware profile switch
 * gesture and its non-blocking 3-blink LED confirmation sequence.
 */
class ProfileSwitchGesture {
public:
    static constexpr uint32_t kHoldDurationMs = 2500;
    static constexpr uint32_t kFlashHalfPeriodMs = 150;
    static constexpr uint32_t kFlashCount = 3;
    static constexpr uint32_t kFlashTotalDurationMs = kFlashCount * 2u * kFlashHalfPeriodMs;

    StepResult update(
        bool ps_pressed,
        bool touchpad_pressed,
        bool other_buttons_pressed,
        uint32_t now_ms
    ) noexcept {
        StepResult result{};

        if (!ps_pressed && !touchpad_pressed) {
            hold_pending_ = false;
            hold_triggered_ = false;
            hold_started_ms_ = 0;
            return result;
        }

        if (hold_triggered_) {
            // Keep PS and Touchpad masked until both are released so releasing
            // one slightly earlier does not leak a stray tap to the host.
            result.mask_combo_buttons = true;
            return result;
        }

        if (ps_pressed && touchpad_pressed && !other_buttons_pressed) {
            result.mask_combo_buttons = true;
            if (!hold_pending_) {
                hold_pending_ = true;
                hold_started_ms_ = now_ms;
            } else if (static_cast<uint32_t>(now_ms - hold_started_ms_) >= kHoldDurationMs) {
                hold_pending_ = false;
                hold_triggered_ = true;
                result.toggle_triggered = true;
            }
        } else {
            hold_pending_ = false;
            hold_started_ms_ = 0;
        }

        return result;
    }

    FlashStepResult start_flash(RgbColor color, uint32_t now_ms) noexcept {
        flash_active_ = true;
        flash_started_ms_ = now_ms;
        flash_last_phase_on_ = true;
        flash_color_ = color;
        return {LedAction::SetColor, flash_color_};
    }

    FlashStepResult poll_flash(uint32_t now_ms) noexcept {
        if (!flash_active_) {
            return {};
        }

        const uint32_t elapsed = static_cast<uint32_t>(now_ms - flash_started_ms_);
        if (elapsed >= kFlashTotalDurationMs) {
            flash_active_ = false;
            flash_last_phase_on_ = false;
            return {LedAction::Restore, {}};
        }

        const bool phase_on = ((elapsed / kFlashHalfPeriodMs) % 2u) == 0u;
        if (phase_on != flash_last_phase_on_) {
            flash_last_phase_on_ = phase_on;
            return {LedAction::SetColor, phase_on ? flash_color_ : RgbColor{0, 0, 0}};
        }

        return {};
    }

    bool is_flash_active() const noexcept {
        return flash_active_;
    }

    void reset() noexcept {
        hold_pending_ = false;
        hold_triggered_ = false;
        hold_started_ms_ = 0;
        flash_active_ = false;
        flash_started_ms_ = 0;
        flash_last_phase_on_ = false;
        flash_color_ = {};
    }

private:
    bool hold_pending_ = false;
    bool hold_triggered_ = false;
    uint32_t hold_started_ms_ = 0;
    bool flash_active_ = false;
    uint32_t flash_started_ms_ = 0;
    bool flash_last_phase_on_ = false;
    RgbColor flash_color_{};
};

} // namespace ds5::profile_switch

#endif // DS5_BRIDGE_PROFILE_SWITCH_GESTURE_H
