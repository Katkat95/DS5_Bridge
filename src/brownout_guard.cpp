#include "brownout_guard.h"

namespace ds5::brownout {

void BrownoutGuard::reset() noexcept {
    snapshot_ = BrownoutSnapshot{};
    last_fault_us_ = 0u;
    has_fault_ = false;
}

void BrownoutGuard::set_had_bor_at_boot(bool had_bor) noexcept {
    snapshot_.had_bor_at_boot = had_bor;
}

BrownoutSnapshot BrownoutGuard::evaluate(bool bod_enabled, bool vout_ok, uint32_t now_us) noexcept {
    snapshot_.bod_enabled = bod_enabled;
    snapshot_.vout_ok = vout_ok;

    if (!vout_ok) {
        if (!snapshot_.undervoltage_active) {
            ++snapshot_.event_count;
        }
        snapshot_.undervoltage_active = true;
        snapshot_.shed_local_leds = true;
        snapshot_.actuator_scale_percent = 0u;
        has_fault_ = true;
        last_fault_us_ = now_us;
        return snapshot_;
    }

    if (has_fault_ && static_cast<uint32_t>(now_us - last_fault_us_) < kBrownoutHoldoffUs) {
        snapshot_.undervoltage_active = false;
        snapshot_.shed_local_leds = true;
        snapshot_.actuator_scale_percent = 50u;
        return snapshot_;
    }

    snapshot_.undervoltage_active = false;
    snapshot_.shed_local_leds = false;
    snapshot_.actuator_scale_percent = 100u;
    return snapshot_;
}

} // namespace ds5::brownout
