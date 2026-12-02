#include <cassert>
#include <cstdint>

#include "intercore_scratch_descriptors.h"

using ds5::intercore_scratch::IntercoreScratchTable;
using ds5::intercore_scratch::intercore_bind_ring;
using ds5::intercore_scratch::intercore_scratch_table;
using ds5::intercore_scratch::is_in_main_ram;
using ds5::intercore_scratch::is_in_scratch_x;
using ds5::intercore_scratch::kScratchXBudgetBytes;

int main() {
    static_assert(sizeof(IntercoreScratchTable) <= kScratchXBudgetBytes);
    static_assert(is_in_scratch_x(0x20080000u, sizeof(IntercoreScratchTable)));
    static_assert(!is_in_scratch_x(0x20080400u, 64u)); // SCRATCH_Y belongs to Core 0 stack
    static_assert(is_in_main_ram(0x20050000u, 8192u));
    static_assert(!is_in_main_ram(0x20080000u, 64u));

    auto &tbl = intercore_scratch_table();
    intercore_bind_ring(tbl.audio_speaker_ring, 0x20050000u, 1024u);
    assert(tbl.audio_speaker_ring.main_ram_buffer_addr == 0x20050000u);
    assert(tbl.audio_speaker_ring.capacity == 1024u);
    assert(tbl.audio_speaker_ring.write_index.load() == 0u);
    assert(tbl.audio_speaker_ring.read_index.load() == 0u);
    return 0;
}
