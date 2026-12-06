#include "mpu_xn_target.h"

#include "hardware/regs/m33.h"
#include "hardware/structs/mpu.h"
#include "hardware/sync.h"
#include "mpu_xn_policy.h"
#include "pico/platform.h"

extern "C" char __bss_start__;
extern "C" char __bss_end__;
extern "C" char __StackTop;

namespace ds5::mpu_xn {

bool arm_core0_sram_data_xn() {
    const uintptr_t bss_start = reinterpret_cast<uintptr_t>(&__bss_start__);
    const uintptr_t bss_end = reinterpret_cast<uintptr_t>(&__bss_end__);
    const MpuXnRegion region = encode_rw_xn_region(bss_start, bss_end);
    if (!region.valid) {
        return false;
    }

#if defined(__arm__) || defined(__ARM_ARCH)
    mpu_hw->ctrl = 0u;
    __dsb();
    // Attr0 = Normal memory, Outer/Inner Non-Cacheable (0x44) so unaligned
    // accesses and LDREX/STREX exclusives in .bss/heap/stack do not fault.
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

bool __no_inline_not_in_flash_func(arm_core1_sram_data_xn)(
    uintptr_t guard_base,
    size_t guard_bytes
) {
    const uintptr_t bss_start = reinterpret_cast<uintptr_t>(&__bss_start__);
    const uintptr_t sram_end = reinterpret_cast<uintptr_t>(&__StackTop);
    const uintptr_t guard_end = guard_base + guard_bytes;

    // Split around Region 0 (Core 1 stack guard) so MPU regions never overlap.
    const MpuXnRegion low_bss = encode_rw_xn_region(bss_start, guard_base);
    const MpuXnRegion high_bss = encode_rw_xn_region(guard_end, sram_end);

#if defined(__arm__) || defined(__ARM_ARCH)
    mpu_hw->ctrl = 0u;
    __dsb();
    mpu_hw->mair[0] = (mpu_hw->mair[0] & ~0xFFu) | 0x44u;
    if (low_bss.valid) {
        mpu_hw->rnr = 1u;
        mpu_hw->rbar = low_bss.rbar;
        mpu_hw->rlar = low_bss.rlar;
    }
    if (high_bss.valid) {
        mpu_hw->rnr = 2u;
        mpu_hw->rbar = high_bss.rbar;
        mpu_hw->rlar = high_bss.rlar;
    }
    mpu_hw->ctrl = M33_MPU_CTRL_ENABLE_BITS | M33_MPU_CTRL_PRIVDEFENA_BITS;
    __dsb();
    __isb();
#else
    (void)low_bss;
    (void)high_bss;
#endif
    return true;
}

} // namespace ds5::mpu_xn
