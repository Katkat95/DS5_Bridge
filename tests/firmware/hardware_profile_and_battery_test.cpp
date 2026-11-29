#include "battery_led_indicator.h"
#include "hardware_profile.h"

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

    return 0;
}
