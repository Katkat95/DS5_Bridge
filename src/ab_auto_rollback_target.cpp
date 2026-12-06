#include "ab_auto_rollback_target.h"

#include <array>
#include <cstring>

#include "ab_boot_journal.h"
#include "boot/picoboot_constants.h"
#include "flash_bounds_ops.h"
#include "flash_slot_remap.h"
#include "hardware/flash.h"
#include "hardware/regs/addressmap.h"
#include "pico/bootrom.h"
#include "pico/bootrom_constants.h"
#include "pico/flash.h"
#include "pico/platform.h"
#include "volatile_purge_target.h"

namespace ds5::ab_rollback {
namespace {

using ds5::ab_journal::AbBootJournal;
using ds5::ab_journal::JournalFlashPorts;
using ds5::ab_journal::JournalSlot;
using ds5::ab_journal::JournalState;
using ds5::ab_journal::kJournalPageSizeBytes;
using ds5::ab_journal::kJournalSectorCount;
using ds5::ab_journal::kJournalSectorSizeBytes;
using ds5::flash_slot::ActiveFlashSlot;

constexpr uint32_t kJournalFlashOffset = DS5_FLASH_NVS_OFFSET;
constexpr uint32_t kJournalTotalBytes = kJournalSectorCount * kJournalSectorSizeBytes;
constexpr uint32_t kFlashLockoutTimeoutMs = 500u;

AbRollbackRuntimeState g_runtime{};

uintptr_t flash_read_base() {
#if PICO_RP2040
    return XIP_BASE;
#else
    return XIP_NOCACHE_NOALLOC_NOTRANSLATE_BASE;
#endif
}

struct FlashMutation {
    bool erase = false;
    uint32_t offset = 0;
    alignas(4) std::array<uint8_t, FLASH_PAGE_SIZE> page{};
    bool ok = false;
};

void __no_inline_not_in_flash_func(flash_mutate)(void *context) {
    auto &mutation = *static_cast<FlashMutation *>(context);
    if (mutation.erase) {
        mutation.ok = ds5::flash_guard::guarded_flash_range_erase(
            ds5::flash_guard::FlashWriteRegion::NvsFixed,
            mutation.offset,
            FLASH_SECTOR_SIZE);
    } else {
        mutation.ok = ds5::flash_guard::guarded_flash_range_program(
            ds5::flash_guard::FlashWriteRegion::NvsFixed,
            mutation.offset,
            mutation.page.data(),
            mutation.page.size());
    }
}

bool port_read(uint32_t offset, uint8_t *out, size_t len, void *) {
    if (out == nullptr || len == 0u || offset > kJournalTotalBytes || len > (kJournalTotalBytes - offset)) {
        return false;
    }
    const auto *src = reinterpret_cast<const uint8_t *>(flash_read_base() + kJournalFlashOffset + offset);
    std::memcpy(out, src, len);
    return true;
}

bool port_erase_sector(uint32_t sector_index, void *) {
    if (sector_index >= kJournalSectorCount) {
        return false;
    }
    FlashMutation mutation{};
    mutation.erase = true;
    mutation.offset = kJournalFlashOffset + sector_index * kJournalSectorSizeBytes;
    const int rc = flash_safe_execute(flash_mutate, &mutation, kFlashLockoutTimeoutMs);
    return rc == PICO_OK && mutation.ok;
}

bool port_program_page(uint32_t offset, const uint8_t *page, size_t len, void *) {
    if (page == nullptr || len != FLASH_PAGE_SIZE || (offset % FLASH_PAGE_SIZE) != 0u ||
        offset > (kJournalTotalBytes - FLASH_PAGE_SIZE)) {
        return false;
    }
    FlashMutation mutation{};
    mutation.erase = false;
    mutation.offset = kJournalFlashOffset + offset;
    std::memcpy(mutation.page.data(), page, FLASH_PAGE_SIZE);
    const int rc = flash_safe_execute(flash_mutate, &mutation, kFlashLockoutTimeoutMs);
    return rc == PICO_OK && mutation.ok;
}

JournalFlashPorts make_ports() {
    return JournalFlashPorts{
        .context = nullptr,
        .read = port_read,
        .erase_sector = port_erase_sector,
        .program_page = port_program_page,
    };
}

JournalSlot resolve_running_slot() {
    const ActiveFlashSlot slot = ds5::flash_slot::flash_slot_remap_active_slot();
    if (slot == ActiveFlashSlot::SlotB) {
        return JournalSlot::SlotB;
    }
    return JournalSlot::SlotA;
}

uint32_t slot_physical_base(JournalSlot slot) {
    if (slot == JournalSlot::SlotB) {
        return DS5_FLASH_BOOT_PT_BYTES + DS5_FLASH_SLOT_SIZE_BYTES;
    }
    return DS5_FLASH_BOOT_PT_BYTES;
}

[[noreturn]] void reboot_to_slot(JournalSlot slot) {
    (void)ds5::volatile_purge::run_target_volatile_purge(ds5::volatile_purge::PurgeReason::RollbackReboot);
    const uint32_t target_addr = XIP_BASE + slot_physical_base(slot);
    (void)rom_reboot(
        REBOOT2_FLAG_REBOOT_TYPE_FLASH_UPDATE | REBOOT2_FLAG_NO_RETURN_ON_SUCCESS,
        10u,
        target_addr,
        0u);
    while (true) {
        tight_loop_contents();
    }
}

void try_explicit_buy_if_tbyb() {
    boot_info_t boot_info{};
    if (!rom_get_boot_info(&boot_info) || boot_info.tbyb_and_update_info == 0u) {
        return;
    }
    alignas(4) static std::array<uint8_t, FLASH_SECTOR_SIZE> tbyb_scratch{};
    (void)rom_explicit_buy(tbyb_scratch.data(), tbyb_scratch.size());
}

} // namespace

void ab_auto_rollback_boot_eval() {
    g_runtime = AbRollbackRuntimeState{};
    g_runtime.running_slot = resolve_running_slot();

    AbBootJournal journal(make_ports());
    const AbAutoRollback engine;
    const RollbackEvaluation eval = engine.evaluate_boot(journal, g_runtime.running_slot);
    g_runtime.journal_state = eval.state;
    g_runtime.boot_attempts = eval.boot_attempts;
    g_runtime.trial_active = eval.trial_active;
    g_runtime.rolled_back_prior = (eval.state == JournalState::RolledBack);

    if (eval.action == BootEvalAction::RebootToFallback) {
        reboot_to_slot(eval.target_slot);
    }
}

void ab_auto_rollback_on_fatal_init_failure() {
    AbBootJournal journal(make_ports());
    const AbAutoRollback engine;
    const RollbackEvaluation eval = engine.handle_fatal_init_failure(journal, g_runtime.running_slot);
    if (eval.action == BootEvalAction::RebootToFallback) {
        reboot_to_slot(eval.target_slot);
    }
}

void ab_auto_rollback_confirm_if_ready(bool cyw43_ready, bool usb_hid_ready) {
    if (g_runtime.confirmed_this_boot || !cyw43_ready || !usb_hid_ready) {
        return;
    }

    if (g_runtime.trial_active) {
        AbBootJournal journal(make_ports());
        const AbAutoRollback engine;
        if (!engine.confirm_local_health(journal, g_runtime.running_slot, cyw43_ready, usb_hid_ready)) {
            return;
        }
        g_runtime.journal_state = JournalState::Confirmed;
        g_runtime.boot_attempts = 0u;
        g_runtime.trial_active = false;
    }

    // Confirm RP2350 Bootrom TBYB even when flashed via BOOTSEL UF2 without a TrialPending journal entry.
    try_explicit_buy_if_tbyb();
    g_runtime.confirmed_this_boot = true;
}

const AbRollbackRuntimeState &ab_auto_rollback_runtime_state() {
    return g_runtime;
}

} // namespace ds5::ab_rollback
