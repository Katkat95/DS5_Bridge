#ifndef DS5_BRIDGE_HARDWARE_PROFILE_H
#define DS5_BRIDGE_HARDWARE_PROFILE_H

#include <cstdint>

namespace ds5::hardware_profile {

enum class HardwareProfile : uint8_t {
    PcWindows = 0,     // Blue LED: speaker audio enabled with HPF 250 Hz + limiter
    SteamDeckDock = 1, // Green LED: speaker audio disabled for max BT HID bandwidth & battery
};

struct ProfileLedColor {
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t brightness_percent;
};

constexpr ProfileLedColor led_color_for_profile(HardwareProfile profile) {
    if (profile == HardwareProfile::SteamDeckDock) {
        return {0, 220, 64, 80};
    }
    return {0, 96, 255, 80};
}

constexpr HardwareProfile toggled_profile(HardwareProfile current) {
    return current == HardwareProfile::PcWindows
        ? HardwareProfile::SteamDeckDock
        : HardwareProfile::PcWindows;
}

} // namespace ds5::hardware_profile

void hardware_profile_init();
ds5::hardware_profile::HardwareProfile hardware_profile_current();
ds5::hardware_profile::HardwareProfile hardware_profile_set(ds5::hardware_profile::HardwareProfile profile);
ds5::hardware_profile::HardwareProfile hardware_profile_toggle();
void hardware_profile_apply_to_controller();

#endif // DS5_BRIDGE_HARDWARE_PROFILE_H
