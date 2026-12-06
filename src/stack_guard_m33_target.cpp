#include "stack_guard_m33_target.h"

#include "hardware/regs/m33.h"
#include "hardware/structs/mpu.h"
#include "hardware/sync.h"
#include "pico/platform.h"
#include "stack_guard_m33.h"

extern "C" char __StackBottom;

namespace ds5::stack_guard {

bool arm_core0_stack_guard() {
    const uintptr_t stack_bottom = reinterpret_cast<uintptr_t>(&__StackBottom);
    const uint32_t msplim = static_cast<uint32_t>(
        (stack_bottom + (kMspLimAlignmentBytes - 1u)) &
        ~static_cast<uintptr_t>(kMspLimAlignmentBytes - 1u));
#if defined(__arm__) || defined(__ARM_ARCH)
    __asm volatile("msr msplim, %0" : : "r"(msplim) : "memory");
    __dsb();
    __isb();
#else
    (void)msplim;
#endif
    return true;
}

bool __no_inline_not_in_flash_func(arm_core1_stack_guard)(
    uintptr_t guard_base,
    size_t guard_bytes,
    uintptr_t stack_base
) {
    const MpuGuardRegion region = compute_core_stack_guard(guard_base, guard_bytes, stack_base);
    if (!region.valid) {
        return false;
    }

#if defined(__arm__) || defined(__ARM_ARCH)
    __asm volatile("msr msplim, %0" : : "r"(region.msplim) : "memory");

    // Program MPU region 0 on Core 1 as a privileged-RO + XN guard band.
    mpu_hw->ctrl = 0u;
    __dsb();
    mpu_hw->mair[0] = (mpu_hw->mair[0] & ~0xFFu) | 0x44u;
    mpu_hw->rnr = 0u;
    mpu_hw->rbar = region.rbar;
    mpu_hw->rlar = region.rlar;
    mpu_hw->ctrl = M33_MPU_CTRL_ENABLE_BITS | M33_MPU_CTRL_PRIVDEFENA_BITS;
    __dsb();
    __isb();
#endif
    return true;
}

} // namespace ds5::stack_guard
