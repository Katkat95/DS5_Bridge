#include "intercore_scratch_descriptors.h"

namespace ds5::intercore_scratch {
namespace {

#if defined(LIB_PICO_PLATFORM)
__attribute__((section(".scratch_x.ds5_intercore"))) IntercoreScratchTable g_scratch_table{};
#else
IntercoreScratchTable g_scratch_table{};
#endif

} // namespace

IntercoreScratchTable &intercore_scratch_table() {
    return g_scratch_table;
}

void intercore_bind_ring(
    IntercoreRingDescriptor &desc,
    uintptr_t main_ram_buffer_addr,
    uint32_t capacity
) {
    desc.write_index.store(0u, std::memory_order_relaxed);
    desc.read_index.store(0u, std::memory_order_relaxed);
    desc.capacity = capacity;
    desc.main_ram_buffer_addr = main_ram_buffer_addr;
}

} // namespace ds5::intercore_scratch
