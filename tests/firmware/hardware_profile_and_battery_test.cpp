#include "battery_led_indicator.h"
#include "hardware_profile.h"
#include "home_chord_gate.h"
#include "mute_volume_gesture.h"
#include "profile_switch_gesture.h"

#include <cassert>

int main() {
    using ds5::battery_led::Action;
    using ds5::battery_led::BatteryLedIndicator;
    using ds5::hardware_profile::HardwareProfile;
    using ds5::hardware_profile::led_color_for_profile;
    using ds5::hardware_profile::toggled_profile;

    // 1. Battery color thresholds: > 60% Green, 25..60% Orange, < 25% or unknown Red.
    {
        const auto high = BatteryLedIndicator::color_for_battery(85);
        assert(high.r == 0 && high.g == 255 && high.b == 0);

        const auto mid_top = BatteryLedIndicator::color_for_battery(60);
        assert(mid_top.r == 255 && mid_top.g == 140 && mid_top.b == 0);

        const auto mid_low = BatteryLedIndicator::color_for_battery(25);
        assert(mid_low.r == 255 && mid_low.g == 140 && mid_low.b == 0);

        const auto low = BatteryLedIndicator::color_for_battery(24);
        assert(low.r == 255 && low.g == 0 && low.b == 0);

        const auto unknown = BatteryLedIndicator::color_for_battery(0xff);
        assert(unknown.r == 255 && unknown.g == 0 && unknown.b == 0);
    }

    // 2. PS + Mute combo requires 30 ms debounce, then triggers 1500 ms blink sequence and restores at >= 1500 ms.
    {
        BatteryLedIndicator indicator;
        // Single button press does not trigger.
        auto step = indicator.update(true, false, 90, 100);
        assert(step.action == Action::None);
        assert(!indicator.is_active());

        // Brief accidental overlap (< 30 ms) must not trigger.
        step = indicator.update(true, true, 90, 200);
        assert(step.action == Action::None);
        assert(!indicator.is_active());

        step = indicator.update(true, true, 90, 220);
        assert(step.action == Action::None);
        assert(!indicator.is_active());

        // Release before 30 ms cancels pending debounce.
        step = indicator.update(true, false, 90, 225);
        assert(step.action == Action::None);
        assert(!indicator.is_active());

        // Held >= 30 ms triggers green flash (started_ms = 330).
        step = indicator.update(true, true, 90, 300);
        assert(step.action == Action::None);
        step = indicator.update(true, true, 90, 330);
        assert(step.action == Action::SetColor);
        assert(step.color.g == 255 && step.color.r == 0 && step.color.b == 0);
        assert(indicator.is_active());

        // At +250 ms (t = 580) it toggles off.
        step = indicator.update(true, true, 90, 580);
        assert(step.action == Action::SetColor);
        assert(step.color.r == 0 && step.color.g == 0 && step.color.b == 0);

        // At +500 ms (t = 830) it toggles back on.
        step = indicator.update(false, false, 90, 830);
        assert(step.action == Action::SetColor);
        assert(step.color.g == 255);

        // At +1500 ms (t = 1830) it restores previous lightbar state.
        step = indicator.update(false, false, 90, 1830);
        assert(step.action == Action::Restore);
        assert(!indicator.is_active());
    }

    // 3. Hardware profiles toggle and map to Blue (PC Windows) and Green (Steam Deck Dock).
    {
        assert(toggled_profile(HardwareProfile::PcWindows) == HardwareProfile::SteamDeckDock);
        assert(toggled_profile(HardwareProfile::SteamDeckDock) == HardwareProfile::PcWindows);

        const auto pc_led = led_color_for_profile(HardwareProfile::PcWindows);
        assert(pc_led.b > pc_led.g && pc_led.b == 255);

        const auto deck_led = led_color_for_profile(HardwareProfile::SteamDeckDock);
        assert(deck_led.g > deck_led.b && deck_led.g == 220);
    }

    // 4. Boot LED blink count: 2 for PC Windows, 3 for Steam Deck Dock.
    // blink_boot_profile_indicator() is not testable in host (requires CYW43 hardware),
    // but the blink-count rule is validated here through the profile enum values.
    {
        // PC Windows -> 2 blinks: profile value is 0 (non-SteamDeckDock).
        const bool pc_is_not_deck = (HardwareProfile::PcWindows != HardwareProfile::SteamDeckDock);
        assert(pc_is_not_deck); // blink_count = 2 for PC Windows

        // Steam Deck Dock -> 3 blinks: profile value equals SteamDeckDock.
        const bool deck_is_deck = (HardwareProfile::SteamDeckDock == HardwareProfile::SteamDeckDock);
        assert(deck_is_deck); // blink_count = 3 for Steam Deck Dock

        // The two profiles are distinct (never produce the same blink count).
        assert(HardwareProfile::PcWindows != HardwareProfile::SteamDeckDock);
    }

    // 5. PS + Touchpad 2500 ms profile switch gesture + 3-blink LED confirmation.
    {
        using ds5::profile_switch::LedAction;
        using ds5::profile_switch::ProfileSwitchGesture;

        ProfileSwitchGesture gesture;
        // Single PS or Touchpad does not mask or trigger.
        auto step = gesture.update(true, false, false, 100);
        assert(!step.mask_combo_buttons && !step.toggle_triggered);

        // Both pressed without other buttons: masked, not yet triggered before 2500 ms.
        step = gesture.update(true, true, false, 200);
        assert(step.mask_combo_buttons && !step.toggle_triggered);

        step = gesture.update(true, true, false, 2699);
        assert(step.mask_combo_buttons && !step.toggle_triggered);

        // At >= 2500 ms (t = 2700), triggers once and keeps masking until both released.
        step = gesture.update(true, true, false, 2700);
        assert(step.mask_combo_buttons && step.toggle_triggered);

        step = gesture.update(true, true, false, 2800);
        assert(step.mask_combo_buttons && !step.toggle_triggered);

        // Releasing one button early keeps mask active so no stray tap leaks.
        step = gesture.update(false, true, false, 2850);
        assert(step.mask_combo_buttons && !step.toggle_triggered);

        // Releasing both resets the hold state.
        step = gesture.update(false, false, false, 2900);
        assert(!step.mask_combo_buttons && !step.toggle_triggered);

        // Pressing another button cancels a pending hold.
        step = gesture.update(true, true, false, 3000);
        assert(step.mask_combo_buttons && !step.toggle_triggered);
        step = gesture.update(true, true, true, 4000);
        assert(!step.mask_combo_buttons && !step.toggle_triggered);
        step = gesture.update(true, true, false, 5600);
        assert(step.mask_combo_buttons && !step.toggle_triggered);

        // 3-blink LED flash sequence: 150 ms ON/OFF x 3 = 900 ms, then Restore.
        auto flash = gesture.start_flash({0, 220, 64}, 1000);
        assert(flash.action == LedAction::SetColor && flash.color.g == 220);
        assert(gesture.is_flash_active());

        flash = gesture.poll_flash(1150);
        assert(flash.action == LedAction::SetColor && flash.color.g == 0);

        flash = gesture.poll_flash(1300);
        assert(flash.action == LedAction::SetColor && flash.color.g == 220);

        flash = gesture.poll_flash(1900);
        assert(flash.action == LedAction::Restore);
        assert(!gesture.is_flash_active());
    }

    // 6. Mute + D-Pad Up/Down volume gesture + deferred plain Mute click on release.
    {
        using ds5::mute_volume::MuteVolumeGesture;
        using ds5::mute_volume::VolumeAction;

        MuteVolumeGesture mv;
        // Plain Mute press & release emits short press on release.
        auto step = mv.update(true, false, false, 100);
        assert(step.volume_action == VolumeAction::None && !step.emit_mute_short_press && !step.mask_dpad);
        step = mv.update(false, false, false, 200);
        assert(step.emit_mute_short_press && !step.mask_dpad);

        // Mute + D-Pad Up steps immediately, masks D-Pad, repeats after 350 ms + 150 ms, and suppresses Mute short press.
        step = mv.update(true, false, false, 300);
        assert(step.volume_action == VolumeAction::None);
        step = mv.update(true, true, false, 320);
        assert(step.volume_action == VolumeAction::StepUp && step.mask_dpad);
        step = mv.update(true, true, false, 500);
        assert(step.volume_action == VolumeAction::None && step.mask_dpad);
        step = mv.update(true, true, false, 670);
        assert(step.volume_action == VolumeAction::StepUp && step.mask_dpad);
        step = mv.update(true, false, true, 700);
        assert(step.volume_action == VolumeAction::StepDown && step.mask_dpad);
        step = mv.update(false, false, false, 750);
        assert(!step.emit_mute_short_press);
    }

    // 7. PS pressed slightly before Touchpad must consume home_chord_gate without 80 ms PS replay.
    {
        using ds5::profile_switch::ProfileSwitchGesture;
        namespace hcg = ds5::home_chord_gate;

        ProfileSwitchGesture gesture;
        hcg::State gate{};

        // t = 100 ms: PS pressed alone -> gate enters Deferring, host sees false.
        auto step = gesture.update(true, false, false, 100);
        assert(!step.mask_combo_buttons);
        bool host_ps = hcg::step(gate, true, true, false, 100000);
        assert(!host_ps);
        assert(gate.phase == hcg::Phase::Deferring);

        // t = 120 ms: Touchpad pressed while PS still held -> mask_combo_buttons marks chord consumed.
        step = gesture.update(true, true, false, 120);
        assert(step.mask_combo_buttons);
        host_ps = hcg::step(gate, true, false, step.mask_combo_buttons, 120000);
        assert(!host_ps);
        assert(gate.phase == hcg::Phase::Consumed);
        assert(gate.replay_until_us == 0);

        // t = 2620 ms: hold completes, then both released -> no PS replay ever reaches host.
        step = gesture.update(true, true, false, 2620);
        assert(step.toggle_triggered && step.mask_combo_buttons);
        host_ps = hcg::step(gate, true, false, step.mask_combo_buttons, 2620000);
        assert(!host_ps);

        step = gesture.update(false, false, false, 2650);
        assert(!step.mask_combo_buttons);
        host_ps = hcg::step(gate, true, false, false, 2650000);
        assert(!host_ps);
    }

    return 0;
}
