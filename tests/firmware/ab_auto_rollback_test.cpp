#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

#include "ab_auto_rollback.h"

using ds5::ab_journal::AbBootJournal;
using ds5::ab_journal::JournalFlashPorts;
using ds5::ab_journal::JournalLoadStatus;
using ds5::ab_journal::JournalRecord;
using ds5::ab_journal::JournalSlot;
using ds5::ab_journal::JournalState;
using ds5::ab_journal::kJournalPageSizeBytes;
using ds5::ab_journal::kJournalSectorCount;
using ds5::ab_journal::kJournalSectorSizeBytes;
using ds5::ab_rollback::AbAutoRollback;
using ds5::ab_rollback::BootEvalAction;
using ds5::ab_rollback::RollbackEvaluation;
using ds5::ab_rollback::kMaxTrialBootAttempts;

namespace {

struct SimFlash {
    std::array<uint8_t, kJournalSectorCount * kJournalSectorSizeBytes> bytes{};
    uint32_t erase_count = 0;
    uint32_t program_count = 0;

    SimFlash() { bytes.fill(0xffu); }
};

bool sim_read(uint32_t offset, uint8_t *out, size_t len, void *ctx) {
    const auto &flash = *static_cast<const SimFlash *>(ctx);
    if (offset > flash.bytes.size() || len > flash.bytes.size() - offset) {
        return false;
    }
    std::memcpy(out, flash.bytes.data() + offset, len);
    return true;
}

bool sim_erase(uint32_t sector_index, void *ctx) {
    auto &flash = *static_cast<SimFlash *>(ctx);
    if (sector_index >= kJournalSectorCount) {
        return false;
    }
    ++flash.erase_count;
    std::memset(flash.bytes.data() + sector_index * kJournalSectorSizeBytes, 0xff, kJournalSectorSizeBytes);
    return true;
}

bool sim_program(uint32_t offset, const uint8_t *page, size_t len, void *ctx) {
    auto &flash = *static_cast<SimFlash *>(ctx);
    if (len != kJournalPageSizeBytes || offset > flash.bytes.size() - len) {
        return false;
    }
    ++flash.program_count;
    for (size_t i = 0; i < len; ++i) {
        flash.bytes[offset + i] &= page[i];
    }
    return true;
}

JournalFlashPorts make_ports(SimFlash &flash) {
    return JournalFlashPorts{
        .context = &flash,
        .read = sim_read,
        .erase_sector = sim_erase,
        .program_page = sim_program,
    };
}

void test_confirmed_boot_does_not_write_flash() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord rec{};
    rec.active_slot = JournalSlot::SlotA;
    rec.last_confirmed_slot = JournalSlot::SlotA;
    rec.state = JournalState::Confirmed;
    uint32_t seq = 0u;
    assert(journal.commit(rec, seq));

    const uint32_t erases_before = flash.erase_count;
    const uint32_t progs_before = flash.program_count;

    const AbAutoRollback engine;
    const RollbackEvaluation eval = engine.evaluate_boot(journal, JournalSlot::SlotA);
    assert(eval.action == BootEvalAction::Continue);
    assert(!eval.trial_active);
    assert(eval.state == JournalState::Confirmed);
    assert(engine.confirm_local_health(journal, JournalSlot::SlotA, true, true));

    assert(flash.erase_count == erases_before);
    assert(flash.program_count == progs_before);
}

void test_trial_pending_confirms_on_local_health_only() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord trial{};
    trial.active_slot = JournalSlot::SlotB;
    trial.pending_slot = JournalSlot::SlotB;
    trial.last_confirmed_slot = JournalSlot::SlotA;
    trial.state = JournalState::TrialPending;
    trial.boot_attempts = 0u;
    uint32_t seq = 0u;
    assert(journal.commit(trial, seq));

    const AbAutoRollback engine;
    const RollbackEvaluation eval = engine.evaluate_boot(journal, JournalSlot::SlotB);
    assert(eval.action == BootEvalAction::Continue);
    assert(eval.trial_active);
    assert(eval.boot_attempts == 1u);

    // Not ready if either CYW43439 or USB/HID is not ready.
    assert(!engine.confirm_local_health(journal, JournalSlot::SlotB, false, true));
    assert(!engine.confirm_local_health(journal, JournalSlot::SlotB, true, false));

    // Ready once CYW43439 + USB/HID are up (no controller pairing required).
    assert(engine.confirm_local_health(journal, JournalSlot::SlotB, true, true));

    JournalRecord loaded{};
    uint32_t sector = 0u;
    assert(journal.load(loaded, sector) == JournalLoadStatus::Ok);
    assert(loaded.state == JournalState::Confirmed);
    assert(loaded.active_slot == JournalSlot::SlotB);
    assert(loaded.last_confirmed_slot == JournalSlot::SlotB);
    assert(loaded.pending_slot == JournalSlot::None);
    assert(loaded.boot_attempts == 0u);
}

void test_trial_exhaustion_triggers_rollback() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord trial{};
    trial.active_slot = JournalSlot::SlotB;
    trial.pending_slot = JournalSlot::SlotB;
    trial.last_confirmed_slot = JournalSlot::SlotA;
    trial.state = JournalState::TrialPending;
    trial.boot_attempts = 0u;
    uint32_t seq = 0u;
    assert(journal.commit(trial, seq));

    const AbAutoRollback engine;
    for (uint8_t attempt = 1u; attempt <= kMaxTrialBootAttempts; ++attempt) {
        const RollbackEvaluation eval = engine.evaluate_boot(journal, JournalSlot::SlotB);
        assert(eval.action == BootEvalAction::Continue);
        assert(eval.trial_active);
        assert(eval.boot_attempts == attempt);
    }

    // Next boot after max attempts triggers rollback to Slot A.
    const RollbackEvaluation rollback_eval = engine.evaluate_boot(journal, JournalSlot::SlotB);
    assert(rollback_eval.action == BootEvalAction::RebootToFallback);
    assert(rollback_eval.target_slot == JournalSlot::SlotA);
    assert(rollback_eval.state == JournalState::RolledBack);

    JournalRecord loaded{};
    uint32_t sector = 0u;
    assert(journal.load(loaded, sector) == JournalLoadStatus::Ok);
    assert(loaded.state == JournalState::RolledBack);
    assert(loaded.active_slot == JournalSlot::SlotA);
    assert(loaded.pending_slot == JournalSlot::None);
    assert(loaded.boot_attempts == 0u);
}

void test_fatal_init_failure_triggers_immediate_rollback() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord trial{};
    trial.active_slot = JournalSlot::SlotB;
    trial.pending_slot = JournalSlot::SlotB;
    trial.last_confirmed_slot = JournalSlot::SlotA;
    trial.state = JournalState::TrialPending;
    trial.boot_attempts = 1u;
    uint32_t seq = 0u;
    assert(journal.commit(trial, seq));

    const AbAutoRollback engine;
    const RollbackEvaluation eval = engine.handle_fatal_init_failure(journal, JournalSlot::SlotB);
    assert(eval.action == BootEvalAction::RebootToFallback);
    assert(eval.target_slot == JournalSlot::SlotA);
    assert(eval.state == JournalState::RolledBack);
}

} // namespace

int main() {
    test_confirmed_boot_does_not_write_flash();
    test_trial_pending_confirms_on_local_health_only();
    test_trial_exhaustion_triggers_rollback();
    test_fatal_init_failure_triggers_immediate_rollback();
    return 0;
}
