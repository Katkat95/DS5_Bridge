#include <cassert>
#include <cstdint>

#include "audio_clock_drift_servo.h"
#include "backup_mouse_gesture.h"
#include "controller_output_policy.h"
#include "dualsense_battery_status.h"
#include "hardware_profile.h"
#include "haptics_watchdog.h"

int main() {
    // 1. Critical battery <5% safety & immediate clear on charging
    {
        using namespace ds5::dualsense_battery;
        Reading critical{4, kPowerDischarging};
        assert(is_critical_safety_active(critical));
        assert(is_low_battery_led_alert(critical));
        assert(scale_actuator_for_critical_battery(200, critical) == 50);

        Reading charging{4, kPowerCharging};
        assert(!is_critical_safety_active(charging));
        assert(!is_low_battery_led_alert(charging));
        assert(scale_actuator_for_critical_battery(200, charging) == 200);
    }

    // 2. Hardware haptics watchdog (150-200 ms)
    {
        ds5::haptics_watchdog::HapticsWatchdog wd(175'000);
        wd.feed(1'000'000);
        assert(!wd.poll(1'100'000));
        assert(wd.poll(1'175'000));
        assert(wd.is_tripped());
        assert(!wd.poll(1'200'000));
    }

    // 3. Pure hardware backup mouse (PS+R3 or Mute+R3 2s, opt-in OFF by default)
    {
        ds5::backup_mouse::BackupMouseController mouse;
        assert(!mouse.is_mouse_enabled());
        assert(!mouse.update_toggle(true, false, true, false, 3000)); // Disabled by default

        mouse.set_combo(ds5::backup_mouse::ActivationCombo::PsPlusR3);
        assert(!mouse.update_toggle(true, false, true, false, 1000));
        assert(mouse.update_toggle(true, false, true, false, 3000));
        assert(mouse.is_mouse_enabled());

        auto report = mouse.compute_report(255, 128, true, false);
        assert(report.active);
        assert(report.dx > 0);
        assert(report.dy == 0);
        assert(report.left_button);
        assert(!report.right_button);
    }

    // 4. Flash write debouncer (2.5 s)
    {
        ds5::hardware_profile::FlashWriteDebouncer debouncer(2500);
        debouncer.mark_dirty(1000);
        assert(!debouncer.poll_ready(3000));
        debouncer.mark_dirty(3000);
        assert(!debouncer.poll_ready(5000));
        assert(debouncer.poll_ready(5500));
        assert(!debouncer.is_dirty());
    }

    // 5. USB audio ring-buffer clock-drift servo
    {
        ds5::audio_servo::ClockDriftServo servo(960, 96);
        assert(servo.step(960) == 0);
        assert(servo.step(1200) == 1);
        assert(servo.step(700) == -1);
    }

    // 6. Full mechanical reset payload & policy wiring (175ms watchdog + <5% battery safety)
    {
        uint8_t payload[47]{};
        assert(controller_output_policy_render_full_reset_payload(payload, sizeof(payload)));
        assert(payload[10] == 0x05);
        assert(payload[21] == 0x05);
        assert(payload[44] == 0 && payload[45] == 0 && payload[46] == 0);

        controller_output_policy_set_classic_rumble_gain(100);
        controller_output_policy_set_battery_status(4, ds5::dualsense_battery::kPowerDischarging);
        assert(controller_output_policy_scale_classic_rumble_byte(200) == 50);
        controller_output_policy_set_battery_status(4, ds5::dualsense_battery::kPowerCharging);
        assert(controller_output_policy_scale_classic_rumble_byte(200) == 200);

        controller_output_policy_note_audio_haptics_producer_frame(1'000'000);
        assert(!controller_output_policy_poll_haptics_watchdog(1'100'000));
        assert(controller_output_policy_poll_haptics_watchdog(1'175'000));
        assert(!controller_output_policy_poll_audio_haptics_producer(1'175'000));
        assert(controller_output_policy_poll_audio_haptics_producer(1'250'000));
    }

    return 0;
}
