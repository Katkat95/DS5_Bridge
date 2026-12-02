#include "hardware_profile.h"
#include "flash_bounds_ops.h"

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>

#include "audio.h"
#include "bt.h"
#include "hardware/flash.h"
#include "hardware/regs/addressmap.h"
#include "hardware/regs/watchdog.h"
#include "hardware/structs/watchdog.h"
#include "hardware/watchdog.h"
#include "pico/btstack_flash_bank.h"
#include "pico/cyw43_arch.h"
#include "pico/flash.h"
#include "pico/platform.h"
#include "pico/time.h"
#include "utils.h"

extern "C" char __flash_binary_end;

namespace {

using ds5::hardware_profile::HardwareProfile;
using ds5::hardware_profile::led_color_for_profile;
using ds5::hardware_profile::toggled_profile;

constexpr uint32_t kFlashMagic = 0x31504844u; // 'DHP1'
constexpr uint16_t kFlashFormat = 1;
constexpr uint32_t kCrcSeed = 0x44533550u; // 'DS5P'
// Sector 1 = bootloader auth, sectors 2..3 = wake_on_lan, sector 4 = hardware profile.
constexpr uint32_t kFlashOffset = PICO_FLASH_BANK_STORAGE_OFFSET - 4 * FLASH_SECTOR_SIZE;
constexpr uint32_t kFlashLockoutTimeoutMs = 500;

struct PersistentProfileRecord {
    uint8_t profile = static_cast<uint8_t>(HardwareProfile::PcWindows);
    uint8_t reserved[3]{};
};

struct FlashEnvelope {
    uint32_t magic = kFlashMagic;
    uint16_t format = kFlashFormat;
    uint16_t record_size = sizeof(PersistentProfileRecord);
    PersistentProfileRecord record{};
    uint32_t checksum = 0;
};

struct FlashMutation {
    alignas(4) std::array<uint8_t, FLASH_PAGE_SIZE> page{};
};

static_assert(PICO_FLASH_BANK_STORAGE_OFFSET >= 4 * FLASH_SECTOR_SIZE);
static_assert(sizeof(FlashEnvelope) <= FLASH_PAGE_SIZE);

HardwareProfile active_profile = HardwareProfile::PcWindows;
ds5::hardware_profile::FlashWriteDebouncer profile_flash_debouncer;

uintptr_t flash_read_base() {
#if PICO_RP2040
    return XIP_BASE;
#else
    return XIP_NOCACHE_NOALLOC_NOTRANSLATE_BASE;
#endif
}

bool flash_region_available() {
    const uintptr_t binary_end_offset = reinterpret_cast<uintptr_t>(&__flash_binary_end) - XIP_BASE;
    return binary_end_offset <= kFlashOffset;
}

uint32_t envelope_checksum(FlashEnvelope const &envelope) {
    return crc32_seeded(
        reinterpret_cast<uint8_t const *>(&envelope),
        offsetof(FlashEnvelope, checksum),
        kCrcSeed
    );
}

void __no_inline_not_in_flash_func(flash_mutate)(void *context) {
    auto &mutation = *static_cast<FlashMutation *>(context);
    if (!ds5::flash_guard::guarded_flash_range_erase(
            ds5::flash_guard::FlashWriteRegion::NvsFixed,
            kFlashOffset,
            FLASH_SECTOR_SIZE)) {
        return;
    }
    (void)ds5::flash_guard::guarded_flash_range_program(
        ds5::flash_guard::FlashWriteRegion::NvsFixed,
        kFlashOffset,
        mutation.page.data(),
        mutation.page.size());
}

HardwareProfile load_profile_from_flash() {
    if (!flash_region_available()) {
        return HardwareProfile::PcWindows;
    }
    FlashEnvelope envelope{};
    std::memcpy(
        &envelope,
        reinterpret_cast<void const *>(flash_read_base() + kFlashOffset),
        sizeof(envelope)
    );
    if (
        envelope.magic != kFlashMagic
        || envelope.format != kFlashFormat
        || envelope.record_size != sizeof(PersistentProfileRecord)
        || envelope.checksum != envelope_checksum(envelope)
    ) {
        return HardwareProfile::PcWindows;
    }
    return envelope.record.profile == static_cast<uint8_t>(HardwareProfile::SteamDeckDock)
        ? HardwareProfile::SteamDeckDock
        : HardwareProfile::PcWindows;
}

bool save_profile_to_flash(HardwareProfile profile) {
    if (!flash_region_available()) {
        return false;
    }
    FlashEnvelope envelope{};
    envelope.record.profile = static_cast<uint8_t>(profile);
    envelope.checksum = envelope_checksum(envelope);

    static FlashMutation mutation{};
    mutation.page.fill(0xff);
    std::memcpy(mutation.page.data(), &envelope, sizeof(envelope));

    watchdog_update();
    const int result = flash_safe_execute(flash_mutate, &mutation, kFlashLockoutTimeoutMs);
    watchdog_update();
    return result == PICO_OK;
}

void apply_profile_effects(HardwareProfile profile, bool push_led_now) {
    const bool steam_deck_dock = profile == HardwareProfile::SteamDeckDock;
    // Profile 2 (Steam Deck Dock) disables speaker audio routing/processing
    // to maximize Bluetooth HID bandwidth and controller battery life.
    audio_set_quiet_mode(steam_deck_dock);

    const auto color = led_color_for_profile(profile);
    bt_save_lightbar_color(color.r, color.g, color.b, color.brightness_percent);
    bt_set_lightbar_restore_enabled(true);
    if (push_led_now && bt_is_controller_connected()) {
        bt_set_lightbar_color(color.r, color.g, color.b, color.brightness_percent);
    }
}

inline void kick_watchdog_if_enabled() {
    if ((watchdog_hw->ctrl & WATCHDOG_CTRL_ENABLE_BITS) != 0u) {
        watchdog_update();
    }
}

// Blink the Pico onboard LED (CYW43 GPIO) to indicate the active profile at boot.
// Profile 1 (PC Windows) -> 2 blinks: 100 ms on / 150 ms off, final 150 ms pause.
// Profile 2 (Steam Deck) -> 3 blinks: same rhythm.
// Runs synchronously before the main loop; total duration <= 750 ms.
void blink_boot_profile_indicator(HardwareProfile profile) {
    const int blink_count = (profile == HardwareProfile::SteamDeckDock) ? 3 : 2;
    for (int i = 0; i < blink_count; ++i) {
        cyw43_arch_gpio_put(CYW43_WL_GPIO_LED_PIN, true);
        sleep_ms(100);
        kick_watchdog_if_enabled();
        cyw43_arch_gpio_put(CYW43_WL_GPIO_LED_PIN, false);
        sleep_ms(150);
        kick_watchdog_if_enabled();
    }
}

} // namespace

void hardware_profile_init() {
    active_profile = load_profile_from_flash();
    blink_boot_profile_indicator(active_profile);
    apply_profile_effects(active_profile, false);
}

HardwareProfile hardware_profile_current() {
    return active_profile;
}

HardwareProfile hardware_profile_set(HardwareProfile profile) {
    if (active_profile != profile) {
        active_profile = profile;
        (void)save_profile_to_flash(active_profile);
        apply_profile_effects(active_profile, true);
    }
    return active_profile;
}

HardwareProfile hardware_profile_set_debounced(HardwareProfile profile, uint32_t now_ms) {
    if (active_profile != profile) {
        active_profile = profile;
        profile_flash_debouncer.mark_dirty(now_ms);
        apply_profile_effects(active_profile, true);
    }
    return active_profile;
}

void hardware_profile_poll(uint32_t now_ms) {
    if (profile_flash_debouncer.poll_ready(now_ms)) {
        (void)save_profile_to_flash(active_profile);
    }
}

HardwareProfile hardware_profile_toggle() {
    active_profile = toggled_profile(active_profile);
    (void)save_profile_to_flash(active_profile);
    apply_profile_effects(active_profile, true);
    return active_profile;
}

void hardware_profile_apply_to_controller() {
    apply_profile_effects(active_profile, true);
}
