#include "flash_slot_remap.h"

#include <algorithm>
#include <array>

#include "boot/picobin.h"
#include "hardware/flash.h"
#include "hardware/regs/addressmap.h"
#include "hardware/regs/qmi.h"
#include "hardware/structs/qmi.h"
#include "hardware/sync.h"
#include "pico/bootrom.h"
#include "pico/bootrom_constants.h"
#include "pico/platform.h"

namespace ds5::flash_slot {
namespace {

constexpr uint32_t kSectorSizeBytes = FLASH_SECTOR_SIZE; // 4096
constexpr uint32_t kQmiWindowMaxSectors = 0x400u;        // 4 MiB per QMI_ATRANSx
constexpr uint32_t kBootromWorkareaBytes = 3264u;

FlashSlotRemapState g_state{};

struct PartitionSpan {
    bool valid = false;
    uint32_t offset_bytes = 0;
    uint32_t size_bytes = 0;
};

uint32_t encode_qmi_atrans(uint32_t base_sectors, uint32_t size_sectors) {
    return ((size_sectors << QMI_ATRANS0_SIZE_LSB) & QMI_ATRANS0_SIZE_BITS) |
           ((base_sectors << QMI_ATRANS0_BASE_LSB) & QMI_ATRANS0_BASE_BITS);
}

PartitionSpan read_partition_span(uint32_t partition_index) {
    std::array<uint32_t, 4> buf{};
    const uint32_t query = PT_INFO_SINGLE_PARTITION |
                           PT_INFO_PARTITION_LOCATION_AND_FLAGS |
                           (partition_index << 24);
    const int rc = rom_get_partition_table_info(buf.data(), buf.size(), query);
    if (rc < 3 || (buf[0] & PT_INFO_PARTITION_LOCATION_AND_FLAGS) == 0u) {
        return {};
    }

    const uint32_t loc = buf[1];
    const uint32_t first_sector =
        (loc & PICOBIN_PARTITION_LOCATION_FIRST_SECTOR_BITS) >>
        PICOBIN_PARTITION_LOCATION_FIRST_SECTOR_LSB;
    const uint32_t last_sector =
        (loc & PICOBIN_PARTITION_LOCATION_LAST_SECTOR_BITS) >>
        PICOBIN_PARTITION_LOCATION_LAST_SECTOR_LSB;
    if (last_sector < first_sector) {
        return {};
    }

    PartitionSpan span{};
    span.valid = true;
    span.offset_bytes = first_sector * kSectorSizeBytes;
    span.size_bytes = (last_sector - first_sector + 1u) * kSectorSizeBytes;
    return span;
}

bool ensure_partition_table_loaded() {
    std::array<uint32_t, 4> pt_info{};
    int rc = rom_get_partition_table_info(pt_info.data(), pt_info.size(), PT_INFO_PT_INFO);
    if (rc == PICO_ERROR_NO_DATA) {
        alignas(4) std::array<uint8_t, kBootromWorkareaBytes> workarea{};
        const int load_rc = rom_load_partition_table(workarea.data(), workarea.size(), false);
        if (load_rc != PICO_OK) {
            return false;
        }
        rc = rom_get_partition_table_info(pt_info.data(), pt_info.size(), PT_INFO_PT_INFO);
    }
    return rc >= 1 && (pt_info[0] & PT_INFO_PT_INFO) != 0u;
}

void __no_inline_not_in_flash_func(apply_qmi_atrans_in_sram)(
    uint32_t atrans0,
    bool write_atrans1,
    uint32_t atrans1
) {
    const uint32_t irq_state = save_and_disable_interrupts();
    qmi_hw->atrans[0] = atrans0;
    if (write_atrans1) {
        qmi_hw->atrans[1] = atrans1;
    }
    __dsb();
    __isb();
    flash_flush_cache();
    restore_interrupts_from_disabled(irq_state);
}

} // namespace

bool flash_slot_remap_init() {
    g_state = FlashSlotRemapState{};

    boot_info_t boot_info{};
    if (rom_get_boot_info(&boot_info)) {
        g_state.boot_partition_index = boot_info.partition;
        g_state.boot_type = boot_info.boot_type;
    }

    g_state.partition_table_loaded = ensure_partition_table_loaded();

    const intptr_t storage_addr = rom_flash_runtime_to_storage_addr(XIP_BASE);
    if (storage_addr >= static_cast<intptr_t>(XIP_BASE)) {
        g_state.xip_base_storage_offset = static_cast<uint32_t>(storage_addr - XIP_BASE);
    }

    PartitionSpan slot_a{};
    PartitionSpan slot_b{};
    if (g_state.partition_table_loaded) {
        slot_a = read_partition_span(0u);
        slot_b = read_partition_span(1u);
    }

    if (g_state.boot_partition_index == 0 ||
        (slot_a.valid && g_state.xip_base_storage_offset == slot_a.offset_bytes)) {
        g_state.active_slot = ActiveFlashSlot::SlotA;
        g_state.slot_physical_offset = slot_a.valid ? slot_a.offset_bytes : DS5_FLASH_BOOT_PT_BYTES;
        g_state.slot_size_bytes = slot_a.valid ? slot_a.size_bytes : DS5_FLASH_SLOT_SIZE_BYTES;
    } else if (g_state.boot_partition_index == 1 ||
               (slot_b.valid && g_state.xip_base_storage_offset == slot_b.offset_bytes)) {
        g_state.active_slot = ActiveFlashSlot::SlotB;
        g_state.slot_physical_offset = slot_b.valid ? slot_b.offset_bytes
                                                    : (DS5_FLASH_BOOT_PT_BYTES + DS5_FLASH_SLOT_SIZE_BYTES);
        g_state.slot_size_bytes = slot_b.valid ? slot_b.size_bytes : DS5_FLASH_SLOT_SIZE_BYTES;
    } else {
        g_state.active_slot = ActiveFlashSlot::Unpartitioned;
        g_state.slot_physical_offset = 0u;
        g_state.slot_size_bytes = DS5_FLASH_SLOT_SIZE_BYTES;
    }

    if (g_state.active_slot == ActiveFlashSlot::Unpartitioned) {
        g_state.qmi_atrans_aligned = (g_state.xip_base_storage_offset == 0u);
        return g_state.qmi_atrans_aligned;
    }

    const uint32_t base_sectors = g_state.slot_physical_offset / kSectorSizeBytes;
    const uint32_t total_sectors = g_state.slot_size_bytes / kSectorSizeBytes;
    const uint32_t win0_sectors = std::min(total_sectors, kQmiWindowMaxSectors);
    const uint32_t expected_atrans0 = encode_qmi_atrans(base_sectors, win0_sectors);

    const bool need_win1 = total_sectors > kQmiWindowMaxSectors;
    const uint32_t win1_sectors = need_win1
                                      ? std::min(total_sectors - kQmiWindowMaxSectors, kQmiWindowMaxSectors)
                                      : 0u;
    const uint32_t expected_atrans1 = need_win1
                                          ? encode_qmi_atrans(base_sectors + kQmiWindowMaxSectors, win1_sectors)
                                          : 0u;

    const bool atrans0_ok = (qmi_hw->atrans[0] & (QMI_ATRANS0_SIZE_BITS | QMI_ATRANS0_BASE_BITS)) == expected_atrans0;
    const bool atrans1_ok = !need_win1 ||
                            ((qmi_hw->atrans[1] & (QMI_ATRANS1_SIZE_BITS | QMI_ATRANS1_BASE_BITS)) == expected_atrans1);

    if (!atrans0_ok || !atrans1_ok) {
        apply_qmi_atrans_in_sram(expected_atrans0, need_win1, expected_atrans1);
        g_state.qmi_atrans_reprogrammed = true;
        const intptr_t verified_storage = rom_flash_runtime_to_storage_addr(XIP_BASE);
        if (verified_storage >= static_cast<intptr_t>(XIP_BASE)) {
            g_state.xip_base_storage_offset = static_cast<uint32_t>(verified_storage - XIP_BASE);
        }
    }

    g_state.qmi_atrans_aligned = (g_state.xip_base_storage_offset == g_state.slot_physical_offset);
    return g_state.qmi_atrans_aligned;
}

const FlashSlotRemapState &flash_slot_remap_state() {
    return g_state;
}

ActiveFlashSlot flash_slot_remap_active_slot() {
    return g_state.active_slot;
}

} // namespace ds5::flash_slot
