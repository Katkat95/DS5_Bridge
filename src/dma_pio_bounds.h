#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace ds5::dma_pio {

constexpr uintptr_t kSramStart = 0x20000000u;
constexpr uintptr_t kSramEnd = 0x20082000u;
constexpr uintptr_t kXipStart = 0x10000000u;
constexpr uintptr_t kXipEnd = 0x11000000u;

enum class DmaTransferWidth : uint8_t {
    Width8 = 1,
    Width16 = 2,
    Width32 = 4,
};

enum class DmaBoundsStatus : uint8_t {
    Ok = 0,
    NullOrEmpty = 1,
    UnalignedAddress = 2,
    UnalignedLength = 3,
    OutOfMemoryWindow = 4,
    IntegerOverflow = 5,
};

constexpr bool address_range_in_sram(uintptr_t addr, size_t len) {
    if (len == 0u || addr > UINTPTR_MAX - len) {
        return false;
    }
    const uintptr_t end = addr + len;
    return addr >= kSramStart && end <= kSramEnd;
}

constexpr bool address_range_in_sram_or_xip(uintptr_t addr, size_t len) {
    if (len == 0u || addr > UINTPTR_MAX - len) {
        return false;
    }
    const uintptr_t end = addr + len;
    return (addr >= kSramStart && end <= kSramEnd) ||
           (addr >= kXipStart && end <= kXipEnd);
}

constexpr DmaBoundsStatus validate_dma_buffer(
    uintptr_t addr,
    size_t byte_len,
    DmaTransferWidth width,
    bool require_sram = true
) {
    if (addr == 0u || byte_len == 0u) {
        return DmaBoundsStatus::NullOrEmpty;
    }
    if (addr > UINTPTR_MAX - byte_len) {
        return DmaBoundsStatus::IntegerOverflow;
    }
    const size_t align = static_cast<size_t>(width);
    // Enforce 32-bit alignment (alignas(4)) for DMA/PIO buffers.
    if ((addr & 0x3u) != 0u || (addr % align) != 0u) {
        return DmaBoundsStatus::UnalignedAddress;
    }
    if ((byte_len % align) != 0u) {
        return DmaBoundsStatus::UnalignedLength;
    }
    const bool in_bounds = require_sram
                               ? address_range_in_sram(addr, byte_len)
                               : address_range_in_sram_or_xip(addr, byte_len);
    if (!in_bounds) {
        return DmaBoundsStatus::OutOfMemoryWindow;
    }
    return DmaBoundsStatus::Ok;
}

constexpr DmaBoundsStatus validate_dma_descriptor_table(
    uintptr_t desc_addr,
    size_t desc_count,
    size_t desc_stride_bytes
) {
    if (desc_addr == 0u || desc_count == 0u || desc_stride_bytes == 0u) {
        return DmaBoundsStatus::NullOrEmpty;
    }
    if (desc_count > (SIZE_MAX / desc_stride_bytes)) {
        return DmaBoundsStatus::IntegerOverflow;
    }
    const size_t total_bytes = desc_count * desc_stride_bytes;
    if ((desc_addr & 0x3u) != 0u || (desc_stride_bytes & 0x3u) != 0u) {
        return DmaBoundsStatus::UnalignedAddress;
    }
    if (!address_range_in_sram(desc_addr, total_bytes)) {
        return DmaBoundsStatus::OutOfMemoryWindow;
    }
    return DmaBoundsStatus::Ok;
}

template <typename T, std::size_t Count>
struct alignas(4) AlignedDmaBuffer {
    alignas(4) std::array<T, Count> storage{};

    constexpr T *data() noexcept { return storage.data(); }
    constexpr const T *data() const noexcept { return storage.data(); }
    constexpr std::size_t size() const noexcept { return Count; }
    constexpr std::size_t size_bytes() const noexcept { return Count * sizeof(T); }
};

} // namespace ds5::dma_pio
