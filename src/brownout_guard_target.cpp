#include "brownout_guard_target.h"

#include "hardware/regs/powman.h"
#include "hardware/structs/powman.h"
#include "pico/platform.h"

namespace ds5::brownout {
namespace {

BrownoutGuard g_brownout_guard{};

} // namespace

void brownout_guard_init() {
    g_brownout_guard.reset();
#if PICO_RP2350
    const bool had_bor = (powman_hw->chip_reset & POWMAN_CHIP_RESET_HAD_BOR_BITS) != 0u;
    g_brownout_guard.set_had_bor_at_boot(had_bor);
    if ((powman_hw->bod & POWMAN_BOD_EN_BITS) == 0u) {
        powman_hw->bod = POWMAN_PASSWORD_BITS | (powman_hw->bod & POWMAN_BOD_BITS) | POWMAN_BOD_EN_BITS;
    }
    brownout_guard_poll(0u);
#endif
}

void brownout_guard_poll(uint32_t now_us) {
#if PICO_RP2350
    const bool bod_en = (powman_hw->bod & POWMAN_BOD_EN_BITS) != 0u;
    const bool vout_ok = (powman_hw->vreg_sts & POWMAN_VREG_STS_VOUT_OK_BITS) != 0u;
    (void)g_brownout_guard.evaluate(bod_en, vout_ok, now_us);
#else
    (void)g_brownout_guard.evaluate(true, true, now_us);
#endif
}

const BrownoutSnapshot &brownout_guard_snapshot() {
    return g_brownout_guard.snapshot();
}

} // namespace ds5::brownout
