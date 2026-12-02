#include "dma_pio_ring_drain.h"

namespace ds5::dma_pio {

RingDrainResult drain_and_realign_ring(
    const RingDrainPorts &ports,
    ds5::intercore_scratch::IntercoreRingDescriptor &desc,
    uint32_t frame_align_elements
) {
    RingDrainResult result{};

    if (ports.abort_dma != nullptr) {
        result.dma_aborted = ports.abort_dma(ports.context);
    }
    if (ports.drain_pio_fifo != nullptr) {
        result.pio_drained = ports.drain_pio_fifo(ports.context);
    }

    const uint32_t w = desc.write_index.load(std::memory_order_acquire);
    const uint32_t r = desc.read_index.load(std::memory_order_acquire);
    if (desc.capacity > 0u) {
        const uint32_t used = (w >= r) ? (w - r) : (desc.capacity - r + w);
        result.discarded_elements = (used <= desc.capacity) ? used : desc.capacity;
    }

    // Reset ring indices to 0 (aligned to any frame_align_elements >= 1).
    (void)frame_align_elements;
    desc.write_index.store(0u, std::memory_order_release);
    desc.read_index.store(0u, std::memory_order_release);
    result.pointers_realigned =
        (desc.write_index.load(std::memory_order_acquire) == 0u) &&
        (desc.read_index.load(std::memory_order_acquire) == 0u);
    return result;
}

} // namespace ds5::dma_pio
