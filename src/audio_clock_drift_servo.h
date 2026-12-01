#ifndef DS5_BRIDGE_AUDIO_CLOCK_DRIFT_SERVO_H
#define DS5_BRIDGE_AUDIO_CLOCK_DRIFT_SERVO_H

#include <cstdint>

namespace ds5::audio_servo {

/**
 * Proportional ring-buffer fill-level servo to absorb USB host <-> RP2350
 * clock drift without requiring a dedicated USB SOF feedback endpoint.
 * Returns -1 (hold/repeat 1 sample), 0 (nominal), or +1 (drop 1 sample).
 */
class ClockDriftServo {
public:
    explicit constexpr ClockDriftServo(uint32_t target_fill_frames, uint32_t deadband_frames) noexcept
        : target_fill_frames_(target_fill_frames), deadband_frames_(deadband_frames) {}

    int8_t step(uint32_t current_fill_frames) noexcept {
        if (current_fill_frames > target_fill_frames_ + deadband_frames_) {
            // Producer is slightly faster than consumer: consume +1 extra frame.
            return 1;
        }
        if (current_fill_frames + deadband_frames_ < target_fill_frames_) {
            // Producer is slightly slower than consumer: repeat/hold 1 frame.
            return -1;
        }
        return 0;
    }

private:
    uint32_t target_fill_frames_;
    uint32_t deadband_frames_;
};

} // namespace ds5::audio_servo

#endif // DS5_BRIDGE_AUDIO_CLOCK_DRIFT_SERVO_H
