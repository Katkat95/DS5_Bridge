#include "ab_boot_journal.h"

#include <array>
#include <cstring>

#include "wake_on_lan_crc32.h"

namespace ds5::ab_journal {
namespace {

constexpr uint32_t kJournalMagic = 0x4A355344u; // 'DS5J'
constexpr uint16_t kJournalFormatVersion = 1u;
constexpr uint32_t kCommitMagic = 0x544D4F43u; // 'COMT'

uint32_t read_u32_le(const uint8_t *p) {
    return static_cast<uint32_t>(p[0]) |
           (static_cast<uint32_t>(p[1]) << 8) |
           (static_cast<uint32_t>(p[2]) << 16) |
           (static_cast<uint32_t>(p[3]) << 24);
}

uint16_t read_u16_le(const uint8_t *p) {
    return static_cast<uint16_t>(p[0]) |
           static_cast<uint16_t>(static_cast<uint16_t>(p[1]) << 8);
}

void write_u32_le(uint8_t *p, uint32_t v) {
    p[0] = static_cast<uint8_t>(v & 0xffu);
    p[1] = static_cast<uint8_t>((v >> 8) & 0xffu);
    p[2] = static_cast<uint8_t>((v >> 16) & 0xffu);
    p[3] = static_cast<uint8_t>((v >> 24) & 0xffu);
}

void write_u16_le(uint8_t *p, uint16_t v) {
    p[0] = static_cast<uint8_t>(v & 0xffu);
    p[1] = static_cast<uint8_t>((v >> 8) & 0xffu);
}

bool valid_boot_slot(JournalSlot slot) {
    return slot == JournalSlot::SlotA || slot == JournalSlot::SlotB;
}

bool valid_pending_slot(JournalSlot slot) {
    return slot == JournalSlot::None || slot == JournalSlot::SlotA || slot == JournalSlot::SlotB;
}

bool valid_state(JournalState state) {
    return state == JournalState::Confirmed ||
           state == JournalState::TrialPending ||
           state == JournalState::RolledBack;
}

bool records_equal(const JournalRecord &a, const JournalRecord &b) {
    return a.sequence == b.sequence &&
           a.active_slot == b.active_slot &&
           a.pending_slot == b.pending_slot &&
           a.last_confirmed_slot == b.last_confirmed_slot &&
           a.state == b.state &&
           a.boot_attempts == b.boot_attempts &&
           a.flags == b.flags;
}

} // namespace

bool AbBootJournal::read_sector(
    uint32_t sector_index,
    JournalRecord &out_record,
    bool &out_io_error
) const {
    out_io_error = false;
    if (sector_index >= kJournalSectorCount || ports_.read == nullptr) {
        out_io_error = true;
        return false;
    }

    std::array<uint8_t, kJournalPageSizeBytes> page0{};
    std::array<uint8_t, 4> commit_marker{};
    const uint32_t base = sector_index * kJournalSectorSizeBytes;

    if (!ports_.read(base, page0.data(), page0.size(), ports_.context) ||
        !ports_.read(base + kJournalPageSizeBytes, commit_marker.data(), commit_marker.size(), ports_.context)) {
        out_io_error = true;
        return false;
    }

    if (read_u32_le(commit_marker.data()) != kCommitMagic) {
        return false;
    }
    if (read_u32_le(page0.data() + 0u) != kJournalMagic ||
        read_u16_le(page0.data() + 4u) != kJournalFormatVersion ||
        read_u16_le(page0.data() + 6u) != 0u) {
        return false;
    }

    const uint32_t seq = read_u32_le(page0.data() + 8u);
    if (seq == 0u) {
        return false;
    }

    const uint32_t expected_crc = ds5::wake_on_lan::crc32_seeded(page0.data(), 252u, 0u);
    if (read_u32_le(page0.data() + 252u) != expected_crc) {
        return false;
    }

    const auto active = static_cast<JournalSlot>(page0[12]);
    const auto pending = static_cast<JournalSlot>(page0[13]);
    const auto state = static_cast<JournalState>(page0[14]);
    const uint8_t attempts = page0[15];
    const auto last_confirmed = static_cast<JournalSlot>(page0[16]);
    if (!valid_boot_slot(active) ||
        !valid_pending_slot(pending) ||
        !valid_state(state) ||
        !valid_boot_slot(last_confirmed) ||
        page0[17] != 0u || page0[18] != 0u || page0[19] != 0u) {
        return false;
    }

    out_record.sequence = seq;
    out_record.active_slot = active;
    out_record.pending_slot = pending;
    out_record.state = state;
    out_record.boot_attempts = attempts;
    out_record.last_confirmed_slot = last_confirmed;
    out_record.flags = read_u32_le(page0.data() + 20u);
    return true;
}

JournalLoadStatus AbBootJournal::load(
    JournalRecord &out_record,
    uint32_t &out_active_sector_index
) const {
    out_record = JournalRecord{};
    out_active_sector_index = 0u;

    JournalRecord rec0{};
    JournalRecord rec1{};
    bool io_err0 = false;
    bool io_err1 = false;
    const bool valid0 = read_sector(0u, rec0, io_err0);
    const bool valid1 = read_sector(1u, rec1, io_err1);

    if (io_err0 || io_err1) {
        return JournalLoadStatus::IoError;
    }
    if (!valid0 && !valid1) {
        return JournalLoadStatus::Empty;
    }
    if (valid0 && valid1) {
        if (rec0.sequence == rec1.sequence) {
            if (!records_equal(rec0, rec1)) {
                return JournalLoadStatus::AmbiguousSequence;
            }
            out_record = rec0;
            out_active_sector_index = 0u;
            return JournalLoadStatus::Ok;
        }
        if (rec1.sequence > rec0.sequence) {
            out_record = rec1;
            out_active_sector_index = 1u;
        } else {
            out_record = rec0;
            out_active_sector_index = 0u;
        }
        return JournalLoadStatus::Ok;
    }
    if (valid1) {
        out_record = rec1;
        out_active_sector_index = 1u;
    } else {
        out_record = rec0;
        out_active_sector_index = 0u;
    }
    return JournalLoadStatus::Ok;
}

bool AbBootJournal::commit(
    const JournalRecord &desired_record,
    uint32_t &out_written_sequence
) {
    out_written_sequence = 0u;
    if (ports_.read == nullptr || ports_.erase_sector == nullptr || ports_.program_page == nullptr) {
        return false;
    }
    if (!valid_boot_slot(desired_record.active_slot) ||
        !valid_pending_slot(desired_record.pending_slot) ||
        !valid_state(desired_record.state) ||
        !valid_boot_slot(desired_record.last_confirmed_slot)) {
        return false;
    }

    JournalRecord current{};
    uint32_t current_sector = 0u;
    const JournalLoadStatus load_status = load(current, current_sector);
    if (load_status == JournalLoadStatus::IoError ||
        load_status == JournalLoadStatus::AmbiguousSequence) {
        return false;
    }

    const uint32_t next_sector = (load_status == JournalLoadStatus::Ok) ? (current_sector ^ 1u) : 0u;
    const uint32_t next_seq = (load_status == JournalLoadStatus::Ok) ? (current.sequence + 1u) : 1u;
    if (next_seq == 0u) {
        return false;
    }

    std::array<uint8_t, kJournalPageSizeBytes> page0{};
    write_u32_le(page0.data() + 0u, kJournalMagic);
    write_u16_le(page0.data() + 4u, kJournalFormatVersion);
    write_u16_le(page0.data() + 6u, 0u);
    write_u32_le(page0.data() + 8u, next_seq);
    page0[12] = static_cast<uint8_t>(desired_record.active_slot);
    page0[13] = static_cast<uint8_t>(desired_record.pending_slot);
    page0[14] = static_cast<uint8_t>(desired_record.state);
    page0[15] = desired_record.boot_attempts;
    page0[16] = static_cast<uint8_t>(desired_record.last_confirmed_slot);
    page0[17] = 0u;
    page0[18] = 0u;
    page0[19] = 0u;
    write_u32_le(page0.data() + 20u, desired_record.flags);
    const uint32_t crc = ds5::wake_on_lan::crc32_seeded(page0.data(), 252u, 0u);
    write_u32_le(page0.data() + 252u, crc);

    std::array<uint8_t, kJournalPageSizeBytes> page1{};
    page1.fill(0xffu);
    write_u32_le(page1.data(), kCommitMagic);

    const uint32_t target_base = next_sector * kJournalSectorSizeBytes;
    if (!ports_.erase_sector(next_sector, ports_.context)) {
        return false;
    }
    if (!ports_.program_page(target_base, page0.data(), page0.size(), ports_.context)) {
        return false;
    }
    if (!ports_.program_page(target_base + kJournalPageSizeBytes, page1.data(), page1.size(), ports_.context)) {
        return false;
    }

    out_written_sequence = next_seq;
    return true;
}

} // namespace ds5::ab_journal
