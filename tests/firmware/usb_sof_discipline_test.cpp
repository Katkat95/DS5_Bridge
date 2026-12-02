#include <cassert>
#include <cstdint>

#include "usb_sof_discipline.h"

using ds5::usb_sof::UsbSofDiscipline;

int main() {
    UsbSofDiscipline sof;

    // Initial SOF sample.
    sof.observe_sof(100u, 1000u, false);
    assert(sof.snapshot().sampled);
    assert(!sof.snapshot().bus_idle);

    // 1 ms cadence with +1000 ppm drift (1001 us per frame).
    for (uint32_t i = 1u; i <= 16u; ++i) {
        sof.observe_sof((100u + i) & 0x7FFu, 1000u + i * 1001u, false);
    }
    assert(sof.snapshot().sof_locked);
    assert(sof.snapshot().filtered_drift_ppm > 0);
    assert(sof.snapshot().filtered_drift_ppm <= 1000);

    // Frame wraparound across 2047 -> 0.
    sof.reset();
    sof.observe_sof(2047u, 100000u, false);
    sof.observe_sof(0u, 101000u, false);
    assert(sof.snapshot().sof_locked);

    // Bus becomes idle -> SOF lock cleared.
    sof.observe_sof(0u, 121000u, true);
    assert(sof.snapshot().bus_idle);
    assert(!sof.snapshot().sof_locked);
    return 0;
}
