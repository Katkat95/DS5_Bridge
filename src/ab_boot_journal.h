#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::ab_journal {

constexpr uint32_t kJournalSectorSizeBytes = 4096u;
constexpr uint32_t kJournalPageSizeBytes = 256u;
constexpr uint32_t kJournalSectorCount = 2u;

enum class JournalSlot : uint8_t {
    None = 0,
    SlotA = 1,
    SlotB = 2,
};

enum class JournalState : uint8_t {
    Confirmed = 0,
    TrialPending = 1,
    RolledBack = 2,
};

struct JournalRecord {
    uint32_t sequence = 0;
    JournalSlot active_slot = JournalSlot::SlotA;
    JournalSlot pending_slot = JournalSlot::None;
    JournalSlot last_confirmed_slot = JournalSlot::SlotA;
    JournalState state = JournalState::Confirmed;
    uint8_t boot_attempts = 0;
    uint32_t flags = 0;
};

enum class JournalLoadStatus : uint8_t {
    Ok = 0,
    Empty = 1,
    AmbiguousSequence = 2,
    IoError = 3,
};

// Offsets passed to read/program_page are relative to the start of the 2x4 KiB
// journal region (0 .. 8191).
struct JournalFlashPorts {
    void *context = nullptr;
    bool (*read)(uint32_t offset, uint8_t *out, size_t len, void *context) = nullptr;
    bool (*erase_sector)(uint32_t sector_index, void *context) = nullptr;
    bool (*program_page)(uint32_t offset, const uint8_t *page, size_t len, void *context) = nullptr;
};

class AbBootJournal {
public:
    explicit AbBootJournal(JournalFlashPorts ports) : ports_(ports) {}

    JournalLoadStatus load(JournalRecord &out_record, uint32_t &out_active_sector_index) const;
    bool commit(const JournalRecord &desired_record, uint32_t &out_written_sequence);

private:
    bool read_sector(uint32_t sector_index, JournalRecord &out_record, bool &out_io_error) const;
    JournalFlashPorts ports_;
};

} // namespace ds5::ab_journal
