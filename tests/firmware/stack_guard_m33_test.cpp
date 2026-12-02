#include <cassert>
#include <cstdint>

#include "stack_guard_m33.h"

using ds5::stack_guard::MpuGuardRegion;
using ds5::stack_guard::compute_core_stack_guard;

int main() {
    // Valid 256-byte guard band immediately below a 32-byte aligned stack.
    const MpuGuardRegion ok = compute_core_stack_guard(0x20010000u, 256u, 0x20010100u);
    assert(ok.valid);
    assert((ok.rbar & 0xFFFFFFE0u) == 0x20010000u);
    assert((ok.rbar & 0x7u) == 0x5u); // AP=0b10 (RO priv) | XN=1
    assert((ok.rlar & 0xFFFFFFE0u) == 0x200100E0u);
    assert((ok.rlar & 0x1u) == 0x1u); // EN=1
    assert(ok.msplim == 0x20010100u);

    // Too small guard (< 32 bytes) must be rejected.
    const MpuGuardRegion too_small = compute_core_stack_guard(0x20010000u, 16u, 0x20010010u);
    assert(!too_small.valid);

    // Inverted stack_base < guard_base must be rejected.
    const MpuGuardRegion inverted = compute_core_stack_guard(0x20010100u, 256u, 0x20010000u);
    assert(!inverted.valid);
    return 0;
}
