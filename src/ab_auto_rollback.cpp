#include "ab_auto_rollback.h"

namespace ds5::ab_rollback {

using ds5::ab_journal::AbBootJournal;
using ds5::ab_journal::JournalLoadStatus;
using ds5::ab_journal::JournalRecord;
using ds5::ab_journal::JournalSlot;
using ds5::ab_journal::JournalState;

RollbackEvaluation AbAutoRollback::evaluate_boot(
    AbBootJournal &journal,
    JournalSlot running_slot
) const {
    RollbackEvaluation eval{};
    if (running_slot != JournalSlot::SlotA && running_slot != JournalSlot::SlotB) {
        return eval;
    }

    JournalRecord rec{};
    uint32_t sector = 0u;
    const JournalLoadStatus status = journal.load(rec, sector);
    if (status != JournalLoadStatus::Ok) {
        return eval;
    }

    eval.journal_present = true;
    eval.state = rec.state;
    eval.boot_attempts = rec.boot_attempts;
    eval.target_slot = rec.last_confirmed_slot;

    if (rec.state != JournalState::TrialPending || rec.pending_slot != running_slot) {
        return eval;
    }

    if (rec.boot_attempts >= kMaxTrialBootAttempts) {
        JournalRecord rollback = rec;
        rollback.active_slot = rec.last_confirmed_slot;
        rollback.pending_slot = JournalSlot::None;
        rollback.state = JournalState::RolledBack;
        rollback.boot_attempts = 0u;
        uint32_t seq = 0u;
        (void)journal.commit(rollback, seq);

        eval.action = BootEvalAction::RebootToFallback;
        eval.state = JournalState::RolledBack;
        eval.boot_attempts = 0u;
        eval.trial_active = false;
        return eval;
    }

    JournalRecord next = rec;
    next.boot_attempts = static_cast<uint8_t>(rec.boot_attempts + 1u);
    uint32_t seq = 0u;
    (void)journal.commit(next, seq);

    eval.trial_active = true;
    eval.boot_attempts = next.boot_attempts;
    return eval;
}

bool AbAutoRollback::confirm_local_health(
    AbBootJournal &journal,
    JournalSlot running_slot,
    bool cyw43_ready,
    bool usb_hid_ready
) const {
    if (!cyw43_ready || !usb_hid_ready) {
        return false;
    }
    if (running_slot != JournalSlot::SlotA && running_slot != JournalSlot::SlotB) {
        return false;
    }

    JournalRecord rec{};
    uint32_t sector = 0u;
    const JournalLoadStatus status = journal.load(rec, sector);
    if (status != JournalLoadStatus::Ok) {
        return true;
    }
    if (rec.state != JournalState::TrialPending || rec.pending_slot != running_slot) {
        return true;
    }

    JournalRecord confirmed = rec;
    confirmed.active_slot = running_slot;
    confirmed.pending_slot = JournalSlot::None;
    confirmed.last_confirmed_slot = running_slot;
    confirmed.state = JournalState::Confirmed;
    confirmed.boot_attempts = 0u;
    uint32_t seq = 0u;
    return journal.commit(confirmed, seq);
}

RollbackEvaluation AbAutoRollback::handle_fatal_init_failure(
    AbBootJournal &journal,
    JournalSlot running_slot
) const {
    RollbackEvaluation eval{};
    if (running_slot != JournalSlot::SlotA && running_slot != JournalSlot::SlotB) {
        return eval;
    }

    JournalRecord rec{};
    uint32_t sector = 0u;
    const JournalLoadStatus status = journal.load(rec, sector);
    if (status != JournalLoadStatus::Ok) {
        return eval;
    }

    eval.journal_present = true;
    eval.state = rec.state;
    eval.target_slot = rec.last_confirmed_slot;
    if (rec.state != JournalState::TrialPending || rec.pending_slot != running_slot) {
        return eval;
    }

    JournalRecord rollback = rec;
    rollback.active_slot = rec.last_confirmed_slot;
    rollback.pending_slot = JournalSlot::None;
    rollback.state = JournalState::RolledBack;
    rollback.boot_attempts = 0u;
    uint32_t seq = 0u;
    (void)journal.commit(rollback, seq);

    eval.action = BootEvalAction::RebootToFallback;
    eval.state = JournalState::RolledBack;
    eval.boot_attempts = 0u;
    return eval;
}

} // namespace ds5::ab_rollback
