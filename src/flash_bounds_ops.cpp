#include "flash_bounds_ops.h"

#include <cstddef>

#include "hardware/flash.h"
#include "hardware/regs/qmi.h"
#include "hardware/structs/qmi.h"
#include "pico/platform.h"

extern "C" {
void __real_flash_range_erase(uint32_t flash_offs, size_t count);
void __real_flash_range_program(uint32_t flash_offs, const uint8_t *data, size_t count);
void __wrap_flash_range_erase(uint32_t flash_offs, size_t count);
void __wrap_flash_range_program(uint32_t flash_offs, const uint8_t *data, size_t count);
}

namespace ds5::flash_guard {
namespace {

FlashWriteLockStats g_write_lock_stats{};

void __no_inline_not_in_flash_func(record_blocked_raw_op)(
    uint32_t offset,
    FlashBoundsStatus status
) {
    ++g_write_lock_stats.blocked_raw_ops;
    g_write_lock_stats.last_blocked_offset = offset;
    g_write_lock_stats.last_blocked_status = status;
}

} // namespace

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

FlashWriteLockStats flash_write_lock_stats() {
    return g_write_lock_stats;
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
    __real_flash_range_erase(offset, length);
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
    __real_flash_range_program(offset, data, length);
    return true;
}

} // namespace ds5::flash_guard

extern "C" {

void __no_inline_not_in_flash_func(__wrap_flash_range_erase)(
    uint32_t flash_offs,
    size_t count
) {
    if (count > UINT32_MAX) {
        ds5::flash_guard::record_blocked_raw_op(
            flash_offs,
            ds5::flash_guard::FlashBoundsStatus::IntegerOverflow
        );
        return;
    }
    const ds5::flash_guard::FlashLayoutBounds layout = ds5::flash_guard::current_flash_layout_bounds();
    const ds5::flash_guard::FlashBoundsStatus status =
        ds5::flash_guard::validate_raw_flash_erase_range(layout, flash_offs, static_cast<uint32_t>(count));
    if (status != ds5::flash_guard::FlashBoundsStatus::Ok) {
        ds5::flash_guard::record_blocked_raw_op(flash_offs, status);
        return;
    }
    __real_flash_range_erase(flash_offs, count);
}

void __no_inline_not_in_flash_func(__wrap_flash_range_program)(
    uint32_t flash_offs,
    const uint8_t *data,
    size_t count
) {
    if (data == nullptr || count > UINT32_MAX) {
        ds5::flash_guard::record_blocked_raw_op(
            flash_offs,
            data == nullptr
                ? ds5::flash_guard::FlashBoundsStatus::ZeroLength
                : ds5::flash_guard::FlashBoundsStatus::IntegerOverflow
        );
        return;
    }
    const ds5::flash_guard::FlashLayoutBounds layout = ds5::flash_guard::current_flash_layout_bounds();
    const ds5::flash_guard::FlashBoundsStatus status =
        ds5::flash_guard::validate_raw_flash_program_range(layout, flash_offs, static_cast<uint32_t>(count));
    if (status != ds5::flash_guard::FlashBoundsStatus::Ok) {
        ds5::flash_guard::record_blocked_raw_op(flash_offs, status);
        return;
    }
    __real_flash_range_program(flash_offs, data, count);
}

} // extern "C"
