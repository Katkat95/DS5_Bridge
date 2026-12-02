#pragma once

#include <cstdint>

namespace ds5::flash_slot {

enum class ActiveFlashSlot : uint8_t {
    Unpartitioned = 0,
    SlotA = 1,
    SlotB = 2,
};

struct FlashSlotRemapState {
    ActiveFlashSlot active_slot = ActiveFlashSlot::Unpartitioned;
    int8_t boot_partition_index = -1;
    uint8_t boot_type = 0;
    uint32_t slot_physical_offset = 0;
    uint32_t slot_size_bytes = DS5_FLASH_SLOT_SIZE_BYTES;
    uint32_t xip_base_storage_offset = 0;
    bool partition_table_loaded = false;
    bool qmi_atrans_aligned = false;
    bool qmi_atrans_reprogrammed = false;
};

// Must be called on Core 0 during early startup before launching Core 1 (audio_init)
// or touching flash storage. Resolves the active A/B partition from the RP2350
// bootrom and verifies/aligns QMI ATRAN so the active slot maps to XIP_BASE.
bool flash_slot_remap_init();

const FlashSlotRemapState &flash_slot_remap_state();
ActiveFlashSlot flash_slot_remap_active_slot();

} // namespace ds5::flash_slot
