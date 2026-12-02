#include "flash_bounds_ops.h"

#include "hardware/flash.h"
#include "hardware/regs/qmi.h"
#include "hardware/structs/qmi.h"
#include "pico/platform.h"

namespace ds5::flash_guard {

FlashLayoutBounds __no_inline_not_in_flash_func(current_flash_layout_bounds)() {
    FlashLayoutBounds bounds{};
    bounds.total_bytes = PICO_FLASH_SIZE_BYTES;
    bounds.boot_pt_bytes = DS5_FLASH_BOOT_PT_BYTES;
    bounds.slot_size_bytes = DS5_FLASH_SLOT_SIZE_BYTES;
    bounds.nvs_offset = DS5_FLASH_NVS_OFFSET;
    bounds.nvs_size_bytes = DS5_FLASH_NVS_SIZE_BYTES;
#if PICO_RP2350
    const uint32_t base_sectors = qmi_hw->atrans[0] & QMI_ATRANS0_BASE_BITS;
    bounds.active_slot_offset = base_sectors * FLASH_SECTOR_SIZE;
    bounds.active_slot_size_bytes = DS5_FLASH_SLOT_SIZE_BYTES;
#else
    bounds.active_slot_offset = 0u;
    bounds.active_slot_size_bytes = DS5_FLASH_SLOT_SIZE_BYTES;
#endif
    return bounds;
}

bool __no_inline_not_in_flash_func(guarded_flash_range_erase)(
    FlashWriteRegion region,
    uint32_t offset,
    uint32_t length
) {
    const FlashLayoutBounds layout = current_flash_layout_bounds();
    if (validate_flash_erase_range(layout, region, offset, length) != FlashBoundsStatus::Ok) {
        return false;
    }
    flash_range_erase(offset, length);
    return true;
}

bool __no_inline_not_in_flash_func(guarded_flash_range_program)(
    FlashWriteRegion region,
    uint32_t offset,
    const uint8_t *data,
    uint32_t length
) {
    if (data == nullptr) {
        return false;
    }
    const FlashLayoutBounds layout = current_flash_layout_bounds();
    if (validate_flash_program_range(layout, region, offset, length) != FlashBoundsStatus::Ok) {
        return false;
    }
    flash_range_program(offset, data, length);
    return true;
}

} // namespace ds5::flash_guard
