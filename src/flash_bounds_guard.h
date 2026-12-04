#pragma once

#include <cstdint>

#if defined(__GNUC__) || defined(__clang__)
#define DS5_FLASH_GUARD_ALWAYS_INLINE __attribute__((always_inline)) inline
#else
#define DS5_FLASH_GUARD_ALWAYS_INLINE inline
#endif

namespace ds5::flash_guard {

constexpr uint32_t kFlashPageBytes = 256u;
constexpr uint32_t kFlashSectorBytes = 4096u;
constexpr uint32_t kFlashBlockBytes = 65536u;

enum class FlashWriteRegion : uint8_t {
    NvsFixed = 0,
    PassiveSlot = 1,
};

enum class FlashBoundsStatus : uint8_t {
    Ok = 0,
    ZeroLength = 1,
    BadAlignment = 2,
    IntegerOverflow = 3,
    InvalidLayout = 4,
    OutOfBounds = 5,
    ProtectedBootOrActiveSlot = 6,
    ProtectedErrataSector = 7,
};

struct FlashLayoutBounds {
    uint32_t total_bytes = 0;
    uint32_t boot_pt_bytes = 0;
    uint32_t slot_size_bytes = 0;
    uint32_t nvs_offset = 0;
    uint32_t nvs_size_bytes = 0;
    uint32_t active_slot_offset = 0;
    uint32_t active_slot_size_bytes = 0;
};

namespace detail {

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr bool range_end(uint32_t offset, uint32_t length, uint32_t &end_out) {
    if (offset > UINT32_MAX - length) {
        return false;
    }
    end_out = offset + length;
    return true;
}

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr bool layout_valid(const FlashLayoutBounds &layout) {
    if (layout.total_bytes < 4u * kFlashBlockBytes ||
        layout.boot_pt_bytes == 0u ||
        layout.slot_size_bytes == 0u ||
        layout.nvs_size_bytes <= kFlashSectorBytes) {
        return false;
    }
    if ((layout.boot_pt_bytes % kFlashBlockBytes) != 0u ||
        (layout.slot_size_bytes % kFlashBlockBytes) != 0u ||
        (layout.nvs_offset % kFlashBlockBytes) != 0u) {
        return false;
    }
    uint32_t two_slots = 0;
    uint32_t slots_end = 0;
    uint32_t nvs_end = 0;
    if (!range_end(layout.slot_size_bytes, layout.slot_size_bytes, two_slots) ||
        !range_end(layout.boot_pt_bytes, two_slots, slots_end) ||
        !range_end(layout.nvs_offset, layout.nvs_size_bytes, nvs_end)) {
        return false;
    }
    return slots_end <= layout.nvs_offset && nvs_end == layout.total_bytes;
}

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr FlashBoundsStatus validate_flash_range(
    const FlashLayoutBounds &layout,
    FlashWriteRegion region,
    uint32_t offset,
    uint32_t length,
    uint32_t required_alignment
) {
    if (length == 0u) {
        return FlashBoundsStatus::ZeroLength;
    }
    if ((offset % required_alignment) != 0u || (length % required_alignment) != 0u) {
        return FlashBoundsStatus::BadAlignment;
    }
    if (!layout_valid(layout)) {
        return FlashBoundsStatus::InvalidLayout;
    }
    uint32_t end = 0;
    if (!range_end(offset, length, end)) {
        return FlashBoundsStatus::IntegerOverflow;
    }

    const uint32_t errata_start = layout.total_bytes - kFlashSectorBytes;
    if (end > errata_start) {
        return FlashBoundsStatus::ProtectedErrataSector;
    }

    if (region == FlashWriteRegion::NvsFixed) {
        if (offset < layout.nvs_offset || end > errata_start) {
            return FlashBoundsStatus::OutOfBounds;
        }
        return FlashBoundsStatus::Ok;
    }

    // FlashWriteRegion::PassiveSlot: only allow writing to the opposite A/B slot.
    const uint32_t slot_a_start = layout.boot_pt_bytes;
    const uint32_t slot_a_end = slot_a_start + layout.slot_size_bytes;
    const uint32_t slot_b_start = slot_a_end;
    const uint32_t slot_b_end = slot_b_start + layout.slot_size_bytes;

    if (offset < slot_a_start) {
        return FlashBoundsStatus::ProtectedBootOrActiveSlot;
    }

    uint32_t passive_start = 0;
    uint32_t passive_end = 0;
    if (layout.active_slot_offset == slot_a_start) {
        passive_start = slot_b_start;
        passive_end = slot_b_end;
    } else if (layout.active_slot_offset == slot_b_start) {
        passive_start = slot_a_start;
        passive_end = slot_a_end;
    } else {
        return FlashBoundsStatus::ProtectedBootOrActiveSlot;
    }

    if (offset >= layout.active_slot_offset &&
        offset < (layout.active_slot_offset + layout.active_slot_size_bytes)) {
        return FlashBoundsStatus::ProtectedBootOrActiveSlot;
    }
    if (offset < passive_start || end > passive_end) {
        return FlashBoundsStatus::OutOfBounds;
    }
    return FlashBoundsStatus::Ok;
}

} // namespace detail

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr FlashBoundsStatus validate_flash_erase_range(
    const FlashLayoutBounds &layout,
    FlashWriteRegion region,
    uint32_t offset,
    uint32_t length
) {
    return detail::validate_flash_range(layout, region, offset, length, kFlashSectorBytes);
}

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr FlashBoundsStatus validate_flash_program_range(
    const FlashLayoutBounds &layout,
    FlashWriteRegion region,
    uint32_t offset,
    uint32_t length
) {
    return detail::validate_flash_range(layout, region, offset, length, kFlashPageBytes);
}

// Raw flash_range_erase / flash_range_program calls (e.g. SDK btstack_flash_bank)
// are restricted exclusively to NvsFixed, unconditionally locking stage-2,
// partition table, both A/B slots, and the RP2350-E10 errata sector.
DS5_FLASH_GUARD_ALWAYS_INLINE constexpr FlashBoundsStatus validate_raw_flash_erase_range(
    const FlashLayoutBounds &layout,
    uint32_t offset,
    uint32_t length
) {
    if (offset < layout.boot_pt_bytes ||
        (offset >= layout.active_slot_offset &&
         offset < (layout.active_slot_offset + layout.active_slot_size_bytes))) {
        return FlashBoundsStatus::ProtectedBootOrActiveSlot;
    }
    return detail::validate_flash_range(layout, FlashWriteRegion::NvsFixed, offset, length, kFlashSectorBytes);
}

DS5_FLASH_GUARD_ALWAYS_INLINE constexpr FlashBoundsStatus validate_raw_flash_program_range(
    const FlashLayoutBounds &layout,
    uint32_t offset,
    uint32_t length
) {
    if (offset < layout.boot_pt_bytes ||
        (offset >= layout.active_slot_offset &&
         offset < (layout.active_slot_offset + layout.active_slot_size_bytes))) {
        return FlashBoundsStatus::ProtectedBootOrActiveSlot;
    }
    return detail::validate_flash_range(layout, FlashWriteRegion::NvsFixed, offset, length, kFlashPageBytes);
}

} // namespace ds5::flash_guard
