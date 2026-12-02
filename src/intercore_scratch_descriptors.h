#pragma once

#include <atomic>
#include <cstddef>
#include <cstdint>

namespace ds5::intercore_scratch {

constexpr uintptr_t kScratchXStart = 0x20080000u;
constexpr uintptr_t kScratchXEnd = 0x20080400u;
constexpr uintptr_t kMainRamStart = 0x20000000u;
constexpr uintptr_t kMainRamEnd = 0x20080000u;
constexpr uint32_t kScratchXBudgetBytes = 1024u;

struct alignas(4) IntercoreRingDescriptor {
    std::atomic<uint32_t> write_index{0};
    std::atomic<uint32_t> read_index{0};
    uint32_t capacity = 0;
    uintptr_t main_ram_buffer_addr = 0;
};

struct alignas(4) IntercoreScratchTable {
    IntercoreRingDescriptor audio_speaker_ring{};
    IntercoreRingDescriptor audio_mic_ring{};
    IntercoreRingDescriptor hid_handoff_ring{};
    std::atomic<uint32_t> core1_heartbeat_us{0};
    std::atomic<uint32_t> contention_drops{0};
};

static_assert(sizeof(IntercoreScratchTable) <= kScratchXBudgetBytes);

constexpr bool is_in_scratch_x(uintptr_t addr, std::size_t len) {
    return len > 0u && addr <= (UINTPTR_MAX - len) &&
           addr >= kScratchXStart && (addr + len) <= kScratchXEnd;
}

constexpr bool is_in_main_ram(uintptr_t addr, std::size_t len) {
    return len > 0u && addr <= (UINTPTR_MAX - len) &&
           addr >= kMainRamStart && (addr + len) <= kMainRamEnd;
}

IntercoreScratchTable &intercore_scratch_table();
void intercore_bind_ring(
    IntercoreRingDescriptor &desc,
    uintptr_t main_ram_buffer_addr,
    uint32_t capacity
);

} // namespace ds5::intercore_scratch
