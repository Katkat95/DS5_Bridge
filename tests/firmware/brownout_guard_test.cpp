#include <cassert>
#include <cstdint>

#include "brownout_guard.h"

using ds5::brownout::BrownoutGuard;
using ds5::brownout::kBrownoutHoldoffUs;

int main() {
    BrownoutGuard guard;
    guard.set_had_bor_at_boot(true);

    auto s = guard.evaluate(true, true, 1000u);
    assert(s.bod_enabled);
    assert(s.had_bor_at_boot);
    assert(!s.undervoltage_active);
    assert(!s.shed_local_leds);
    assert(s.actuator_scale_percent == 100u);

    // VOUT_OK drops -> immediate LED shed + actuator 0%.
    s = guard.evaluate(true, false, 50000u);
    assert(s.undervoltage_active);
    assert(s.shed_local_leds);
    assert(s.actuator_scale_percent == 0u);
    assert(s.event_count == 1u);

    // VOUT_OK recovers -> holdoff keeps LEDs shed and actuators attenuated to 50%.
    s = guard.evaluate(true, true, 50000u + kBrownoutHoldoffUs - 1u);
    assert(!s.undervoltage_active);
    assert(s.shed_local_leds);
    assert(s.actuator_scale_percent == 50u);

    // After holdoff expires -> full recovery.
    s = guard.evaluate(true, true, 50000u + kBrownoutHoldoffUs);
    assert(!s.shed_local_leds);
    assert(s.actuator_scale_percent == 100u);
    return 0;
}
