#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::stack_guard {

constexpr uint32_t kMspLimAlignmentBytes = 8u;
constexpr uint32_t kMpuRegionAlignmentBytes = 32u;

struct MpuGuardRegion {
    bool valid = false;
    uint32_t rbar = 0;
    uint32_t rlar = 0;
    uint32_t msplim = 0;
};

// ARMv8-M MPU RBAR/RLAR encoding for a privileged Read-Only, Execute-Never
// stack guard band (any stack push/write into the guard faults immediately
// with MemManage, while PRIVDEFENA=1 preserves default access elsewhere).
constexpr MpuGuardRegion compute_core_stack_guard(
    uintptr_t guard_base,
    size_t guard_bytes,
    uintptr_t stack_base
) {
    MpuGuardRegion out{};
    if (guard_bytes < kMpuRegionAlignmentBytes || stack_base < guard_base) {
        return out;
    }

    const uintptr_t aligned_guard_start =
        (guard_base + (kMpuRegionAlignmentBytes - 1u)) &
        ~static_cast<uintptr_t>(kMpuRegionAlignmentBytes - 1u);
    const uintptr_t guard_end = guard_base + guard_bytes;
    const uintptr_t aligned_guard_end =
        guard_end & ~static_cast<uintptr_t>(kMpuRegionAlignmentBytes - 1u);

    if (aligned_guard_end <= aligned_guard_start ||
        (aligned_guard_end - aligned_guard_start) < kMpuRegionAlignmentBytes) {
        return out;
    }

    const uintptr_t aligned_msplim =
        (stack_base + (kMspLimAlignmentBytes - 1u)) &
        ~static_cast<uintptr_t>(kMspLimAlignmentBytes - 1u);

    // RBAR: BASE[31:5] | SH[4:3]=0 | AP[2:1]=0b10 (RO priv) | XN[0]=1
    const uint32_t rbar =
        (static_cast<uint32_t>(aligned_guard_start) & 0xFFFFFFE0u) |
        (0x2u << 1) |
        0x1u;

    // RLAR: LIMIT[31:5] (inclusive last 32B block) | AttrIndx[3:1]=0 | EN[0]=1
    const uint32_t limit_addr = static_cast<uint32_t>(aligned_guard_end - kMpuRegionAlignmentBytes);
    const uint32_t rlar = (limit_addr & 0xFFFFFFE0u) | 0x1u;

    out.valid = true;
    out.rbar = rbar;
    out.rlar = rlar;
    out.msplim = static_cast<uint32_t>(aligned_msplim);
    return out;
}

} // namespace ds5::stack_guard
