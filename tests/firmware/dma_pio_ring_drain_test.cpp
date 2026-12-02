#include <cassert>
#include <cstdint>

#include "dma_pio_ring_drain.h"

using ds5::dma_pio::RingDrainPorts;
using ds5::dma_pio::RingDrainResult;
using ds5::dma_pio::drain_and_realign_ring;
using ds5::intercore_scratch::IntercoreRingDescriptor;

namespace {

struct MockHw {
    bool dma_aborted = false;
    bool pio_drained = false;
    int order[2]{};
    int idx = 0;
};

bool mock_abort(void *ctx) {
    auto *hw = static_cast<MockHw *>(ctx);
    hw->dma_aborted = true;
    hw->order[hw->idx++] = 1;
    return true;
}

bool mock_drain(void *ctx) {
    auto *hw = static_cast<MockHw *>(ctx);
    hw->pio_drained = true;
    hw->order[hw->idx++] = 2;
    return true;
}

} // namespace

int main() {
    MockHw hw{};
    RingDrainPorts ports{
        .context = &hw,
        .abort_dma = mock_abort,
        .drain_pio_fifo = mock_drain,
    };

    IntercoreRingDescriptor desc{};
    desc.capacity = 512u;
    desc.main_ram_buffer_addr = 0x20050000u;
    desc.write_index.store(301u);
    desc.read_index.store(128u);

    const RingDrainResult res = drain_and_realign_ring(ports, desc, 2u);
    assert(res.dma_aborted);
    assert(res.pio_drained);
    assert(res.pointers_realigned);
    assert(res.discarded_elements == 173u);
    assert(hw.order[0] == 1 && hw.order[1] == 2);
    assert(desc.write_index.load() == 0u);
    assert(desc.read_index.load() == 0u);
    return 0;
}
