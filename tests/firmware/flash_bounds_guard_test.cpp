#include <cassert>
#include <cstdint>
#include <fstream>
#include <string>

#include "flash_bounds_guard.h"

using ds5::flash_guard::FlashBoundsStatus;
using ds5::flash_guard::FlashLayoutBounds;
using ds5::flash_guard::FlashWriteRegion;
using ds5::flash_guard::kFlashBlockBytes;
using ds5::flash_guard::kFlashPageBytes;
using ds5::flash_guard::kFlashSectorBytes;
using ds5::flash_guard::validate_flash_erase_range;
using ds5::flash_guard::validate_flash_program_range;
using ds5::flash_guard::validate_raw_flash_erase_range;
using ds5::flash_guard::validate_raw_flash_program_range;

namespace {

constexpr FlashLayoutBounds kLayout4MbSlotA{
    .total_bytes = 4u * 1024u * 1024u,
    .boot_pt_bytes = kFlashBlockBytes,
    .slot_size_bytes = 1984u * 1024u,
    .nvs_offset = 4032u * 1024u,
    .nvs_size_bytes = kFlashBlockBytes,
    .active_slot_offset = kFlashBlockBytes,
    .active_slot_size_bytes = 1984u * 1024u,
};

constexpr FlashLayoutBounds kLayout16MbSlotB{
    .total_bytes = 16u * 1024u * 1024u,
    .boot_pt_bytes = kFlashBlockBytes,
    .slot_size_bytes = 8128u * 1024u,
    .nvs_offset = 16320u * 1024u,
    .nvs_size_bytes = kFlashBlockBytes,
    .active_slot_offset = 8192u * 1024u,
    .active_slot_size_bytes = 8128u * 1024u,
};

void test_nvs_valid_ranges(const FlashLayoutBounds &layout) {
    const uint32_t errata_start = layout.total_bytes - kFlashSectorBytes;
    const uint32_t hw_profile_offset = layout.total_bytes - 7u * kFlashSectorBytes;
    const uint32_t wol_offset = layout.total_bytes - 6u * kFlashSectorBytes;
    const uint32_t auth_offset = layout.total_bytes - 4u * kFlashSectorBytes;
    const uint32_t btstack_offset = layout.total_bytes - 3u * kFlashSectorBytes;

    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, hw_profile_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, wol_offset, 2u * kFlashSectorBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, auth_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, btstack_offset, 2u * kFlashSectorBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_program_range(
               layout,
               FlashWriteRegion::NvsFixed,
               errata_start - kFlashPageBytes,
               kFlashPageBytes) == FlashBoundsStatus::Ok);
}

void test_nvs_rejections(const FlashLayoutBounds &layout) {
    const uint32_t errata_start = layout.total_bytes - kFlashSectorBytes;

    // Zero length & alignment errors.
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset, 0u) ==
           FlashBoundsStatus::ZeroLength);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset + kFlashPageBytes, kFlashSectorBytes) ==
           FlashBoundsStatus::BadAlignment);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset, kFlashPageBytes) ==
           FlashBoundsStatus::BadAlignment);
    assert(validate_flash_program_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset + 128u, kFlashPageBytes) ==
           FlashBoundsStatus::BadAlignment);
    assert(validate_flash_program_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset, 128u) ==
           FlashBoundsStatus::BadAlignment);

    // Integer overflow.
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, 0xFFFFF000u, 2u * kFlashSectorBytes) ==
           FlashBoundsStatus::IntegerOverflow);

    // Protected RP2350-E10 sector at end of flash.
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, errata_start, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedErrataSector);
    assert(validate_flash_program_range(layout, FlashWriteRegion::NvsFixed, errata_start, kFlashPageBytes) ==
           FlashBoundsStatus::ProtectedErrataSector);

    // Underflow into Slot B / Boot / Slot A.
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.nvs_offset - kFlashSectorBytes, kFlashSectorBytes) ==
           FlashBoundsStatus::OutOfBounds);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, 0u, kFlashSectorBytes) ==
           FlashBoundsStatus::OutOfBounds);
    assert(validate_flash_erase_range(layout, FlashWriteRegion::NvsFixed, layout.active_slot_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::OutOfBounds);
}

void test_passive_slot_guards() {
    // 4 MiB active = Slot A -> only Slot B is writable.
    const uint32_t slot_b_start_4mb = kLayout4MbSlotA.boot_pt_bytes + kLayout4MbSlotA.slot_size_bytes;
    assert(validate_flash_erase_range(kLayout4MbSlotA, FlashWriteRegion::PassiveSlot, slot_b_start_4mb, kFlashBlockBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_program_range(kLayout4MbSlotA, FlashWriteRegion::PassiveSlot, slot_b_start_4mb, kFlashPageBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(kLayout4MbSlotA, FlashWriteRegion::PassiveSlot, kLayout4MbSlotA.active_slot_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_flash_erase_range(kLayout4MbSlotA, FlashWriteRegion::PassiveSlot, 0u, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_flash_erase_range(kLayout4MbSlotA, FlashWriteRegion::PassiveSlot, kLayout4MbSlotA.nvs_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::OutOfBounds);

    // 16 MiB active = Slot B -> only Slot A is writable.
    const uint32_t slot_a_start_16mb = kLayout16MbSlotB.boot_pt_bytes;
    assert(validate_flash_erase_range(kLayout16MbSlotB, FlashWriteRegion::PassiveSlot, slot_a_start_16mb, kFlashBlockBytes) ==
           FlashBoundsStatus::Ok);
    assert(validate_flash_erase_range(kLayout16MbSlotB, FlashWriteRegion::PassiveSlot, kLayout16MbSlotB.active_slot_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);

    // Unpartitioned active slot (offset 0) cannot write to PassiveSlot.
    FlashLayoutBounds unpartitioned = kLayout4MbSlotA;
    unpartitioned.active_slot_offset = 0u;
    assert(validate_flash_erase_range(unpartitioned, FlashWriteRegion::PassiveSlot, slot_b_start_4mb, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
}

void test_raw_flash_write_lock(const FlashLayoutBounds &layout) {
    const uint32_t errata_start = layout.total_bytes - kFlashSectorBytes;
    const uint32_t btstack_offset = layout.total_bytes - 3u * kFlashSectorBytes;
    const uint32_t passive_slot_start =
        (layout.active_slot_offset == layout.boot_pt_bytes)
            ? (layout.boot_pt_bytes + layout.slot_size_bytes)
            : layout.boot_pt_bytes;

    // Stage-2 + partition table [0, boot_pt_bytes) are unconditionally locked.
    assert(validate_raw_flash_erase_range(layout, 0u, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_raw_flash_erase_range(layout, layout.boot_pt_bytes - kFlashSectorBytes, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_raw_flash_program_range(layout, 0u, kFlashPageBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_raw_flash_program_range(layout, layout.boot_pt_bytes - kFlashPageBytes, kFlashPageBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);

    // Active slot is unconditionally locked.
    assert(validate_raw_flash_erase_range(layout, layout.active_slot_offset, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);
    assert(validate_raw_flash_program_range(layout, layout.active_slot_offset, kFlashPageBytes) ==
           FlashBoundsStatus::ProtectedBootOrActiveSlot);

    // Passive slot cannot be written via raw flash_range_* (must use guarded_flash_range_*).
    assert(validate_raw_flash_erase_range(layout, passive_slot_start, kFlashSectorBytes) ==
           FlashBoundsStatus::OutOfBounds);
    assert(validate_raw_flash_program_range(layout, passive_slot_start, kFlashPageBytes) ==
           FlashBoundsStatus::OutOfBounds);

    // RP2350-E10 errata sector remains locked.
    assert(validate_raw_flash_erase_range(layout, errata_start, kFlashSectorBytes) ==
           FlashBoundsStatus::ProtectedErrataSector);

    // NvsFixed (ab_boot_journal + btstack_flash_bank) remains permitted for flash_safe_execute.
    uint32_t real_calls = 0;
    auto sim_raw_erase = [&](uint32_t offset, uint32_t length) {
        if (validate_raw_flash_erase_range(layout, offset, length) == FlashBoundsStatus::Ok) {
            ++real_calls;
        }
    };
    sim_raw_erase(0u, kFlashSectorBytes);
    sim_raw_erase(layout.active_slot_offset, kFlashSectorBytes);
    sim_raw_erase(passive_slot_start, kFlashSectorBytes);
    sim_raw_erase(errata_start, kFlashSectorBytes);
    assert(real_calls == 0u);

    sim_raw_erase(layout.nvs_offset, kFlashSectorBytes);
    sim_raw_erase(btstack_offset, 2u * kFlashSectorBytes);
    assert(real_calls == 2u);
    assert(validate_raw_flash_program_range(layout, btstack_offset, kFlashPageBytes) ==
           FlashBoundsStatus::Ok);
}

void test_partition_tables_lock_unpartitioned_preserve_bootsel() {
#ifdef DS5_SOURCE_ROOT
    const std::string root(DS5_SOURCE_ROOT);
    const char *files[] = {
        "/cmake/partitions/ds5_partitions_4mb.json",
        "/cmake/partitions/ds5_partitions_16mb.json",
    };
    for (const char *rel : files) {
        std::ifstream in(root + rel);
        assert(in.is_open());
        const std::string json((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
        assert(json.find("\"unpartitioned\"") != std::string::npos);
        assert(json.find("\"secure\": \"r\"") != std::string::npos);
        assert(json.find("\"nonsecure\": \"r\"") != std::string::npos);
        assert(json.find("\"bootloader\": \"rw\"") != std::string::npos);
    }
#endif
}

} // namespace

int main() {
    test_nvs_valid_ranges(kLayout4MbSlotA);
    test_nvs_valid_ranges(kLayout16MbSlotB);
    test_nvs_rejections(kLayout4MbSlotA);
    test_nvs_rejections(kLayout16MbSlotB);
    test_passive_slot_guards();
    test_raw_flash_write_lock(kLayout4MbSlotA);
    test_raw_flash_write_lock(kLayout16MbSlotB);
    test_partition_tables_lock_unpartitioned_preserve_bootsel();
    return 0;
}
