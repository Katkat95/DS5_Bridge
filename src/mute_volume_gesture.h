#ifndef DS5_BRIDGE_MUTE_VOLUME_GESTURE_H
#define DS5_BRIDGE_MUTE_VOLUME_GESTURE_H

#include <cstdint>

namespace ds5::mute_volume {

enum class VolumeAction : uint8_t {
    None = 0,
    StepUp = 1,
    StepDown = 2,
};

struct StepResult {
    VolumeAction volume_action = VolumeAction::None;
    bool emit_mute_short_press = false;
    bool mask_dpad = false;
};

/**
 * Pure state machine for Mute + D-Pad Up/Down on-the-fly gain adjustment.
 * Defers a plain Mute single-press until release if no D-Pad volume chord
 * was used during the hold.
 */
class MuteVolumeGesture {
public:
    static constexpr uint32_t kRepeatInitialDelayMs = 350;
    static constexpr uint32_t kRepeatIntervalMs = 150;

    StepResult update(
        bool mute_pressed,
        bool dpad_up,
        bool dpad_down,
        uint32_t now_ms
    ) noexcept {
        StepResult result{};

        if (!mute_pressed) {
            if (mute_was_pressed_) {
                mute_was_pressed_ = false;
                last_dir_ = 0;
                if (!chord_used_) {
                    result.emit_mute_short_press = true;
                }
                chord_used_ = false;
            }
            return result;
        }

        if (!mute_was_pressed_) {
            mute_was_pressed_ = true;
            chord_used_ = false;
            last_dir_ = 0;
        }

        int8_t dir = 0;
        if (dpad_up && !dpad_down) {
            dir = 1;
        } else if (dpad_down && !dpad_up) {
            dir = -1;
        }

        if (dir == 0) {
            last_dir_ = 0;
            return result;
        }

        chord_used_ = true;
        result.mask_dpad = true;

        if (dir != last_dir_) {
            last_dir_ = dir;
            hold_started_ms_ = now_ms;
            last_repeat_ms_ = now_ms;
            result.volume_action = dir > 0 ? VolumeAction::StepUp : VolumeAction::StepDown;
            return result;
        }

        if (
            static_cast<uint32_t>(now_ms - hold_started_ms_) >= kRepeatInitialDelayMs
            && static_cast<uint32_t>(now_ms - last_repeat_ms_) >= kRepeatIntervalMs
        ) {
            last_repeat_ms_ = now_ms;
            result.volume_action = dir > 0 ? VolumeAction::StepUp : VolumeAction::StepDown;
        }

        return result;
    }

    void reset() noexcept {
        mute_was_pressed_ = false;
        chord_used_ = false;
        last_dir_ = 0;
        hold_started_ms_ = 0;
        last_repeat_ms_ = 0;
    }

private:
    bool mute_was_pressed_ = false;
    bool chord_used_ = false;
    int8_t last_dir_ = 0;
    uint32_t hold_started_ms_ = 0;
    uint32_t last_repeat_ms_ = 0;
};

} // namespace ds5::mute_volume

#endif // DS5_BRIDGE_MUTE_VOLUME_GESTURE_H
