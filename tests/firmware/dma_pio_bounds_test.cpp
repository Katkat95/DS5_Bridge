#include <cassert>
#include <cstdint>

#include "dma_pio_bounds.h"

using ds5::dma_pio::AlignedDmaBuffer;
using ds5::dma_pio::DmaBoundsStatus;
using ds5::dma_pio::DmaTransferWidth;
using ds5::dma_pio::validate_dma_buffer;
using ds5::dma_pio::validate_dma_descriptor_table;

int main() {
    AlignedDmaBuffer<uint32_t, 64> buf{};
    static_assert(alignof(decltype(buf)) >= 4u);
    assert((reinterpret_cast<uintptr_t>(buf.data()) & 0x3u) == 0u);
    assert(buf.size_bytes() == 256u);

    // Valid SRAM 32-bit DMA buffer.
    assert(validate_dma_buffer(0x20010000u, 256u, DmaTransferWidth::Width32) ==
           DmaBoundsStatus::Ok);
    // Unaligned address rejected.
    assert(validate_dma_buffer(0x20010002u, 256u, DmaTransferWidth::Width32) ==
           DmaBoundsStatus::UnalignedAddress);
    // Unaligned length rejected.
    assert(validate_dma_buffer(0x20010000u, 254u, DmaTransferWidth::Width32) ==
           DmaBoundsStatus::UnalignedLength);
    // Out-of-SRAM rejected when SRAM required.
    assert(validate_dma_buffer(0x20081F80u, 256u, DmaTransferWidth::Width32) ==
           DmaBoundsStatus::OutOfMemoryWindow);
    // XIP source allowed when require_sram == false.
    assert(validate_dma_buffer(0x10010000u, 256u, DmaTransferWidth::Width32, false) ==
           DmaBoundsStatus::Ok);

    // Valid descriptor table in SCRATCH_X.
    assert(validate_dma_descriptor_table(0x20080000u, 8u, 16u) ==
           DmaBoundsStatus::Ok);
    // Unaligned stride rejected.
    assert(validate_dma_descriptor_table(0x20080000u, 8u, 14u) ==
           DmaBoundsStatus::UnalignedAddress);
    return 0;
}
