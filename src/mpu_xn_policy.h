#pragma once

#include <cstdint>

namespace ds5::mpu_xn {

constexpr uint32_t kMpuAlignBytes = 32u;

struct MpuXnRegion {
    bool valid = false;
    uint32_t rbar = 0;
    uint32_t rlar = 0;
};

// Encodes an ARMv8-M MPU region [start, end) as Read/Write Privileged + XN
// (never overlapping .data SRAM code below bss_start).
constexpr MpuXnRegion encode_rw_xn_region(uintptr_t start_addr, uintptr_t end_addr) {
    MpuXnRegion out{};
    const uintptr_t aligned_start =
        (start_addr + (kMpuAlignBytes - 1u)) & ~static_cast<uintptr_t>(kMpuAlignBytes - 1u);
    const uintptr_t aligned_end =
        end_addr & ~static_cast<uintptr_t>(kMpuAlignBytes - 1u);
    if (aligned_end <= aligned_start || (aligned_end - aligned_start) < kMpuAlignBytes) {
        return out;
    }

    // RBAR: BASE[31:5] | SH[4:3]=0 | AP[2:1]=0b00 (RW priv) | XN[0]=1
    out.rbar = (static_cast<uint32_t>(aligned_start) & 0xFFFFFFE0u) | 0x1u;
    // RLAR: LIMIT[31:5] (inclusive last 32B block) | AttrIndx[3:1]=0 | EN[0]=1
    out.rlar = (static_cast<uint32_t>(aligned_end - kMpuAlignBytes) & 0xFFFFFFE0u) | 0x1u;
    out.valid = true;
    return out;
}

} // namespace ds5::mpu_xn
