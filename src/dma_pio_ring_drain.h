#pragma once

#include <cstdint>

#include "intercore_scratch_descriptors.h"

namespace ds5::dma_pio {

struct RingDrainPorts {
    void *context = nullptr;
    bool (*abort_dma)(void *context) = nullptr;
    bool (*drain_pio_fifo)(void *context) = nullptr;
};

struct RingDrainResult {
    bool dma_aborted = false;
    bool pio_drained = false;
    bool pointers_realigned = false;
    uint32_t discarded_elements = 0;
};

RingDrainResult drain_and_realign_ring(
    const RingDrainPorts &ports,
    ds5::intercore_scratch::IntercoreRingDescriptor &desc,
    uint32_t frame_align_elements = 1u
);

} // namespace ds5::dma_pio
