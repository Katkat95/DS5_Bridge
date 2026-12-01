#ifndef DS5_BRIDGE_BACKUP_MOUSE_GESTURE_H
#define DS5_BRIDGE_BACKUP_MOUSE_GESTURE_H

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace ds5::backup_mouse {

enum class ActivationCombo : uint8_t {
    Disabled = 0,
    PsPlusR3 = 1,
    MutePlusR3 = 2,
};

struct MouseReport {
    bool active = false;
    bool left_button = false;
    bool right_button = false;
    int8_t dx = 0;
    int8_t dy = 0;
};

/**
 * Pure hardware HID backup mouse (opt-in, OFF by default, zero macros/rapid-fire).
 * Toggles on a 2.0 s hold of PS + R3 or Mute + R3.
 */
class BackupMouseController {
public:
    static constexpr uint32_t kHoldDurationMs = 2000;
    static constexpr int kDeadzone = 16;
    static constexpr float kMaxSpeed = 14.0f;

    void set_combo(ActivationCombo combo) noexcept {
        if (combo_ != combo) {
            combo_ = combo;
            if (combo_ == ActivationCombo::Disabled) {
                mouse_enabled_ = false;
            }
            hold_pending_ = false;
            hold_triggered_ = false;
            hold_started_ms_ = 0;
        }
    }

    ActivationCombo combo() const noexcept { return combo_; }
    bool is_mouse_enabled() const noexcept { return mouse_enabled_; }

    bool update_toggle(
        bool ps_pressed,
        bool mute_pressed,
        bool r3_pressed,
        bool other_buttons_pressed,
        uint32_t now_ms
    ) noexcept {
        if (combo_ == ActivationCombo::Disabled) {
            mouse_enabled_ = false;
            return false;
        }

        const bool primary_pressed = (combo_ == ActivationCombo::PsPlusR3) ? ps_pressed : mute_pressed;
        if (!primary_pressed && !r3_pressed) {
            hold_pending_ = false;
            hold_triggered_ = false;
            hold_started_ms_ = 0;
            return false;
        }

        if (hold_triggered_) {
            return false;
        }

        if (primary_pressed && r3_pressed && !other_buttons_pressed) {
            if (!hold_pending_) {
                hold_pending_ = true;
                hold_started_ms_ = now_ms;
            } else if (static_cast<uint32_t>(now_ms - hold_started_ms_) >= kHoldDurationMs) {
                hold_pending_ = false;
                hold_triggered_ = true;
                mouse_enabled_ = !mouse_enabled_;
                return true;
            }
        } else {
            hold_pending_ = false;
            hold_started_ms_ = 0;
        }

        return false;
    }

    MouseReport compute_report(
        uint8_t stick_x,
        uint8_t stick_y,
        bool left_click,
        bool right_click
    ) const noexcept {
        MouseReport report{};
        if (!mouse_enabled_) {
            return report;
        }
        report.active = true;
        report.left_button = left_click;
        report.right_button = right_click;
        report.dx = scale_axis(stick_x);
        report.dy = scale_axis(stick_y);
        return report;
    }

private:
    static int8_t scale_axis(uint8_t raw) noexcept {
        const int delta = static_cast<int>(raw) - 128;
        const int abs_delta = delta < 0 ? -delta : delta;
        if (abs_delta <= kDeadzone) {
            return 0;
        }
        const float norm = static_cast<float>(abs_delta - kDeadzone) / static_cast<float>(127 - kDeadzone);
        const float curved = norm * norm;
        const int scaled = static_cast<int>(std::lround(curved * kMaxSpeed));
        const int clamped = std::clamp(scaled, 1, 127);
        return static_cast<int8_t>(delta < 0 ? -clamped : clamped);
    }

    ActivationCombo combo_ = ActivationCombo::Disabled;
    bool mouse_enabled_ = false;
    bool hold_pending_ = false;
    bool hold_triggered_ = false;
    uint32_t hold_started_ms_ = 0;
};

} // namespace ds5::backup_mouse

#endif // DS5_BRIDGE_BACKUP_MOUSE_GESTURE_H
