#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

#include "ab_boot_journal.h"

using ds5::ab_journal::AbBootJournal;
using ds5::ab_journal::JournalFlashPorts;
using ds5::ab_journal::JournalLoadStatus;
using ds5::ab_journal::JournalRecord;
using ds5::ab_journal::JournalSlot;
using ds5::ab_journal::JournalState;
using ds5::ab_journal::kJournalPageSizeBytes;
using ds5::ab_journal::kJournalSectorCount;
using ds5::ab_journal::kJournalSectorSizeBytes;

namespace {

struct SimFlash {
    std::array<uint8_t, kJournalSectorCount * kJournalSectorSizeBytes> bytes{};
    bool fail_on_program_page1 = false;
    bool fail_on_program_page0 = false;
    bool fail_on_erase = false;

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
    if (sector_index >= kJournalSectorCount || flash.fail_on_erase) {
        return false;
    }
    std::memset(flash.bytes.data() + sector_index * kJournalSectorSizeBytes, 0xff, kJournalSectorSizeBytes);
    return true;
}

bool sim_program(uint32_t offset, const uint8_t *page, size_t len, void *ctx) {
    auto &flash = *static_cast<SimFlash *>(ctx);
    if (len != kJournalPageSizeBytes || offset > flash.bytes.size() - len) {
        return false;
    }
    const uint32_t sector_offset = offset % kJournalSectorSizeBytes;
    if (sector_offset == 0u && flash.fail_on_program_page0) {
        return false;
    }
    if (sector_offset == kJournalPageSizeBytes && flash.fail_on_program_page1) {
        return false;
    }
    // Simulate NOR flash AND-programming semantics.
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

void test_empty_and_alternating_commits() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord rec{};
    uint32_t active_sector = 99u;
    assert(journal.load(rec, active_sector) == JournalLoadStatus::Empty);

    JournalRecord desired{};
    desired.active_slot = JournalSlot::SlotA;
    desired.pending_slot = JournalSlot::SlotB;
    desired.last_confirmed_slot = JournalSlot::SlotA;
    desired.state = JournalState::TrialPending;
    desired.boot_attempts = 1u;
    desired.flags = 0x1234u;

    uint32_t seq = 0u;
    assert(journal.commit(desired, seq));
    assert(seq == 1u);
    assert(journal.load(rec, active_sector) == JournalLoadStatus::Ok);
    assert(active_sector == 0u);
    assert(rec.sequence == 1u);
    assert(rec.active_slot == JournalSlot::SlotA);
    assert(rec.pending_slot == JournalSlot::SlotB);
    assert(rec.state == JournalState::TrialPending);
    assert(rec.boot_attempts == 1u);
    assert(rec.flags == 0x1234u);

    // Second commit alternates to sector 1, sequence 2.
    desired.active_slot = JournalSlot::SlotB;
    desired.pending_slot = JournalSlot::None;
    desired.last_confirmed_slot = JournalSlot::SlotB;
    desired.state = JournalState::Confirmed;
    desired.boot_attempts = 0u;
    assert(journal.commit(desired, seq));
    assert(seq == 2u);
    assert(journal.load(rec, active_sector) == JournalLoadStatus::Ok);
    assert(active_sector == 1u);
    assert(rec.sequence == 2u);
    assert(rec.active_slot == JournalSlot::SlotB);
    assert(rec.state == JournalState::Confirmed);

    // Third commit alternates back to sector 0, sequence 3.
    desired.flags = 0x5678u;
    assert(journal.commit(desired, seq));
    assert(seq == 3u);
    assert(journal.load(rec, active_sector) == JournalLoadStatus::Ok);
    assert(active_sector == 0u);
    assert(rec.sequence == 3u);
    assert(rec.flags == 0x5678u);
}

void test_power_loss_and_crc_fault_injection() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord base{};
    base.active_slot = JournalSlot::SlotA;
    base.last_confirmed_slot = JournalSlot::SlotA;
    base.state = JournalState::Confirmed;
    uint32_t seq = 0u;
    assert(journal.commit(base, seq));
    assert(seq == 1u);

    // Simulate power loss after Page 0 write, before COMT marker on sector 1.
    flash.fail_on_program_page1 = true;
    JournalRecord next = base;
    next.active_slot = JournalSlot::SlotB;
    assert(!journal.commit(next, seq));
    flash.fail_on_program_page1 = false;

    // Sector 0 must still be selected cleanly.
    JournalRecord loaded{};
    uint32_t active_sector = 99u;
    assert(journal.load(loaded, active_sector) == JournalLoadStatus::Ok);
    assert(active_sector == 0u);
    assert(loaded.sequence == 1u);
    assert(loaded.active_slot == JournalSlot::SlotA);

    // Commit successfully to sector 1 (sequence 2), then corrupt sector 1 CRC-32.
    assert(journal.commit(next, seq));
    assert(seq == 2u);
    flash.bytes[kJournalSectorSizeBytes + 20u] ^= 0x01u;

    // Must fall back to valid sector 0 (sequence 1).
    assert(journal.load(loaded, active_sector) == JournalLoadStatus::Ok);
    assert(active_sector == 0u);
    assert(loaded.sequence == 1u);
    assert(loaded.active_slot == JournalSlot::SlotA);
}

void test_ambiguous_equal_sequence_rejected() {
    SimFlash flash;
    AbBootJournal journal(make_ports(flash));

    JournalRecord r0{};
    r0.active_slot = JournalSlot::SlotA;
    r0.last_confirmed_slot = JournalSlot::SlotA;
    r0.state = JournalState::Confirmed;
    uint32_t seq = 0u;
    assert(journal.commit(r0, seq)); // sector 0, seq 1

    // Duplicate sector 0 into sector 1 with identical sequence=1 but different payload?
    // Build another sector-0-like record with seq=1 by resetting flash, committing different payload,
    // and copying sector 0 to sector 1 of the first flash.
    SimFlash flash_alt;
    AbBootJournal journal_alt(make_ports(flash_alt));
    JournalRecord r1 = r0;
    r1.active_slot = JournalSlot::SlotB;
    assert(journal_alt.commit(r1, seq)); // sector 0, seq 1, SlotB
    std::memcpy(
        flash.bytes.data() + kJournalSectorSizeBytes,
        flash_alt.bytes.data(),
        kJournalSectorSizeBytes);

    JournalRecord loaded{};
    uint32_t active_sector = 99u;
    assert(journal.load(loaded, active_sector) == JournalLoadStatus::AmbiguousSequence);
    assert(!journal.commit(r0, seq));
}

} // namespace

int main() {
    test_empty_and_alternating_commits();
    test_power_loss_and_crc_fault_injection();
    test_ambiguous_equal_sequence_rejected();
    return 0;
}
