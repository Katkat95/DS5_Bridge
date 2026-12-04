#pragma once

#include <cstdint>

#include "flash_bounds_guard.h"

namespace ds5::flash_guard {

struct FlashWriteLockStats {
    uint32_t blocked_raw_ops = 0;
    uint32_t last_blocked_offset = 0;
    FlashBoundsStatus last_blocked_status = FlashBoundsStatus::Ok;
};

FlashLayoutBounds current_flash_layout_bounds();
FlashWriteLockStats flash_write_lock_stats();

// Must only be called from a flash-safe SRAM context (e.g. inside flash_safe_execute).
bool guarded_flash_range_erase(FlashWriteRegion region, uint32_t offset, uint32_t length);
bool guarded_flash_range_program(FlashWriteRegion region, uint32_t offset, const uint8_t *data, uint32_t length);

} // namespace ds5::flash_guard
