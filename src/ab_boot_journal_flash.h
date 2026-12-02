#pragma once

#include <cstdint>

#include "ab_boot_journal.h"

namespace ds5::ab_journal {

// RP2350 Flash-backed dual-sector A/B boot journal stored at the base of
// NVS Fixed: [DS5_FLASH_NVS_OFFSET, DS5_FLASH_NVS_OFFSET + 8192).
JournalLoadStatus ab_boot_journal_flash_load(JournalRecord &out_record, uint32_t &out_active_sector_index);
bool ab_boot_journal_flash_commit(const JournalRecord &desired_record, uint32_t &out_written_sequence);

} // namespace ds5::ab_journal
