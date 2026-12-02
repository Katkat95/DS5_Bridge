#pragma once

#include "ab_auto_rollback.h"

namespace ds5::ab_rollback {

struct AbRollbackRuntimeState {
    ds5::ab_journal::JournalSlot running_slot = ds5::ab_journal::JournalSlot::SlotA;
    ds5::ab_journal::JournalState journal_state = ds5::ab_journal::JournalState::Confirmed;
    uint8_t boot_attempts = 0;
    bool trial_active = false;
    bool confirmed_this_boot = false;
    bool rolled_back_prior = false;
};

// Called on Core 0 right after flash_slot_remap_init() and early watchdog arming.
// May reboot immediately via rom_reboot() if trial boot attempts are exhausted.
void ab_auto_rollback_boot_eval();

// Called if audio_init() or cyw43_arch_init() fails fatally while a trial slot
// is active; triggers immediate rollback reboot to the last confirmed slot.
void ab_auto_rollback_on_fatal_init_failure();

// Called in the main loop; confirms the trial slot once CYW43439 and USB/HID
// are locally ready (independent of controller pairing).
void ab_auto_rollback_confirm_if_ready(bool cyw43_ready, bool usb_hid_ready);

const AbRollbackRuntimeState &ab_auto_rollback_runtime_state();

} // namespace ds5::ab_rollback
