#ifndef DS5_BRIDGE_BATTERY_LED_INDICATOR_H
#define DS5_BRIDGE_BATTERY_LED_INDICATOR_H

#include <cstdint>

namespace ds5::battery_led {

struct RgbColor {
    uint8_t r = 0;
    uint8_t g = 0;
    uint8_t b = 0;
};

enum class Action : uint8_t {
    None = 0,
    SetColor = 1,
    Restore = 2,
};

struct StepResult {
    Action action = Action::None;
    RgbColor color{};
};

/**
 * Pure state machine for the PS + Mute 1.5 s battery lightbar indicator.
 *
 * When PS + Mute is pressed simultaneously (rising edge), flashes the
 * DualSense lightbar for 1500 ms (250 ms ON / 250 ms OFF) in:
 *   - Green  (> 60%)
 *   - Orange (25% .. 60%)
 *   - Red    (< 25% or unknown)
 * and then emits Action::Restore so the caller restores the previous LED state.
 */
class BatteryLedIndicator {
public:
    static constexpr uint32_t kDurationMs = 1500;
    static constexpr uint32_t kHalfPeriodMs = 250;
    static constexpr uint32_t kDebounceMs = 30;

    static RgbColor color_for_battery(uint8_t battery_percent) noexcept {
        if (battery_percent <= 100) {
            if (battery_percent > 60) {
                return {0, 255, 0};
            }
            if (battery_percent >= 25) {
                return {255, 140, 0};
            }
        }
        return {255, 0, 0};
    }

    StepResult update(bool ps_pressed, bool mute_pressed, uint8_t battery_percent, uint32_t now_ms) noexcept {
        const bool combo_pressed = ps_pressed && mute_pressed;
        bool confirmed_trigger = false;

        if (!combo_pressed) {
            combo_hold_pending_ = false;
            combo_triggered_ = false;
        } else if (!combo_triggered_) {
            if (!combo_hold_pending_) {
                combo_hold_pending_ = true;
                combo_hold_started_ms_ = now_ms;
            } else if (static_cast<uint32_t>(now_ms - combo_hold_started_ms_) >= kDebounceMs) {
                combo_hold_pending_ = false;
                combo_triggered_ = true;
                confirmed_trigger = true;
            }
        }

        if (confirmed_trigger) {
            active_ = true;
            started_ms_ = now_ms;
            active_color_ = color_for_battery(battery_percent);
            last_phase_on_ = true;
            return {Action::SetColor, active_color_};
        }

        if (!active_) {
            return {};
        }

        const uint32_t elapsed = static_cast<uint32_t>(now_ms - started_ms_);
        if (elapsed >= kDurationMs) {
            active_ = false;
            last_phase_on_ = false;
            return {Action::Restore, {}};
        }

        const bool phase_on = ((elapsed / kHalfPeriodMs) % 2u) == 0u;
        if (phase_on != last_phase_on_) {
            last_phase_on_ = phase_on;
            return {Action::SetColor, phase_on ? active_color_ : RgbColor{0, 0, 0}};
        }

        return {};
    }

    bool is_active() const noexcept {
        return active_;
    }

    void reset() noexcept {
        combo_hold_pending_ = false;
        combo_triggered_ = false;
        combo_hold_started_ms_ = 0;
        active_ = false;
        started_ms_ = 0;
        last_phase_on_ = false;
        active_color_ = {};
    }

private:
    bool combo_hold_pending_ = false;
    bool combo_triggered_ = false;
    uint32_t combo_hold_started_ms_ = 0;
    bool active_ = false;
    uint32_t started_ms_ = 0;
    bool last_phase_on_ = false;
    RgbColor active_color_{};
};

} // namespace ds5::battery_led

#endif // DS5_BRIDGE_BATTERY_LED_INDICATOR_H
