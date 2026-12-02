#include <cassert>
#include <cstdint>

#include "mpu_xn_policy.h"

using ds5::mpu_xn::MpuXnRegion;
using ds5::mpu_xn::encode_rw_xn_region;

int main() {
    // Unaligned __bss_start__ (0x2004f348) must round UP to 0x2004f360 so .data code is never marked XN.
    const MpuXnRegion bss_xn = encode_rw_xn_region(0x2004f348u, 0x20082000u);
    assert(bss_xn.valid);
    assert((bss_xn.rbar & 0xFFFFFFE0u) == 0x2004f360u);
    assert((bss_xn.rbar & 0x7u) == 0x1u); // AP=0b00 (RW priv) | XN=1
    assert((bss_xn.rlar & 0xFFFFFFE0u) == 0x20081FE0u);
    assert((bss_xn.rlar & 0x1u) == 0x1u);

    // Region smaller than 32 bytes after alignment must be rejected.
    const MpuXnRegion too_small = encode_rw_xn_region(0x20050004u, 0x20050020u);
    assert(!too_small.valid);
    return 0;
}
