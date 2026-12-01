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

/**
 * Debounces Flash persistence writes (2.5 s) so rapid Mute + D-Pad gain steps
 * or idle timeout adjustments do not wear RP2350 Flash or stall audio/BT.
 */
class FlashWriteDebouncer {
public:
    static constexpr uint32_t kDefaultDebounceMs = 2500;

    explicit constexpr FlashWriteDebouncer(uint32_t debounce_ms = kDefaultDebounceMs) noexcept
        : debounce_ms_(debounce_ms) {}

    void mark_dirty(uint32_t now_ms) noexcept {
        dirty_ = true;
        last_change_ms_ = now_ms;
    }

    bool poll_ready(uint32_t now_ms) noexcept {
        if (!dirty_) {
            return false;
        }
        if (static_cast<uint32_t>(now_ms - last_change_ms_) >= debounce_ms_) {
            dirty_ = false;
            return true;
        }
        return false;
    }

    bool is_dirty() const noexcept { return dirty_; }

private:
    uint32_t debounce_ms_;
    uint32_t last_change_ms_ = 0;
    bool dirty_ = false;
};

} // namespace ds5::hardware_profile

void hardware_profile_init();
ds5::hardware_profile::HardwareProfile hardware_profile_current();
ds5::hardware_profile::HardwareProfile hardware_profile_set(ds5::hardware_profile::HardwareProfile profile);
ds5::hardware_profile::HardwareProfile hardware_profile_set_debounced(
    ds5::hardware_profile::HardwareProfile profile,
    uint32_t now_ms
);
void hardware_profile_poll(uint32_t now_ms);
ds5::hardware_profile::HardwareProfile hardware_profile_toggle();
void hardware_profile_apply_to_controller();

#endif // DS5_BRIDGE_HARDWARE_PROFILE_H
