#pragma once

#include <cstdint>

#include "flash_bounds_guard.h"

namespace ds5::flash_guard {

FlashLayoutBounds current_flash_layout_bounds();

// Must only be called from a flash-safe SRAM context (e.g. inside flash_safe_execute).
bool guarded_flash_range_erase(FlashWriteRegion region, uint32_t offset, uint32_t length);
bool guarded_flash_range_program(FlashWriteRegion region, uint32_t offset, const uint8_t *data, uint32_t length);

} // namespace ds5::flash_guard
