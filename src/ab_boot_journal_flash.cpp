#include "ab_boot_journal_flash.h"

#include <array>
#include <cstring>

#include "flash_bounds_ops.h"
#include "hardware/flash.h"
#include "hardware/regs/addressmap.h"
#include "pico/btstack_flash_bank.h"
#include "pico/flash.h"
#include "pico/platform.h"

namespace ds5::ab_journal {
namespace {

constexpr uint32_t kJournalFlashOffset = DS5_FLASH_NVS_OFFSET;
constexpr uint32_t kJournalTotalBytes = kJournalSectorCount * kJournalSectorSizeBytes;
constexpr uint32_t kFlashLockoutTimeoutMs = 500u;

static_assert(kJournalSectorSizeBytes == FLASH_SECTOR_SIZE);
static_assert(kJournalPageSizeBytes == FLASH_PAGE_SIZE);
static_assert(kJournalFlashOffset + kJournalTotalBytes <= PICO_FLASH_BANK_STORAGE_OFFSET - 4u * FLASH_SECTOR_SIZE);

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

} // namespace

JournalLoadStatus ab_boot_journal_flash_load(JournalRecord &out_record, uint32_t &out_active_sector_index) {
    const AbBootJournal journal(make_ports());
    return journal.load(out_record, out_active_sector_index);
}

bool ab_boot_journal_flash_commit(const JournalRecord &desired_record, uint32_t &out_written_sequence) {
    AbBootJournal journal(make_ports());
    return journal.commit(desired_record, out_written_sequence);
}

} // namespace ds5::ab_journal
