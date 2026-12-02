#pragma once

#include <cstdint>

#include "ab_boot_journal.h"

namespace ds5::ab_rollback {

constexpr uint8_t kMaxTrialBootAttempts = 3u;

enum class BootEvalAction : uint8_t {
    Continue = 0,
    RebootToFallback = 1,
};

struct RollbackEvaluation {
    BootEvalAction action = BootEvalAction::Continue;
    ds5::ab_journal::JournalSlot target_slot = ds5::ab_journal::JournalSlot::SlotA;
    ds5::ab_journal::JournalState state = ds5::ab_journal::JournalState::Confirmed;
    uint8_t boot_attempts = 0;
    bool trial_active = false;
    bool journal_present = false;
};

class AbAutoRollback {
public:
    RollbackEvaluation evaluate_boot(
        ds5::ab_journal::AbBootJournal &journal,
        ds5::ab_journal::JournalSlot running_slot
    ) const;

    bool confirm_local_health(
        ds5::ab_journal::AbBootJournal &journal,
        ds5::ab_journal::JournalSlot running_slot,
        bool cyw43_ready,
        bool usb_hid_ready
    ) const;

    RollbackEvaluation handle_fatal_init_failure(
        ds5::ab_journal::AbBootJournal &journal,
        ds5::ab_journal::JournalSlot running_slot
    ) const;
};

} // namespace ds5::ab_rollback
