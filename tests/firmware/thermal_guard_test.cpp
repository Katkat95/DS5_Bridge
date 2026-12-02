#include <cassert>
#include <cstdint>

#include "thermal_guard.h"

using ds5::thermal::ThermalGuard;
using ds5::thermal::ThermalLevel;
using ds5::thermal::adc_raw12_to_milli_c;
using ds5::thermal::kThermalPollIntervalUs;

int main() {
    // 0.706 V -> ~876 raw12 -> ~27 C
    const int32_t t27 = adc_raw12_to_milli_c(876u);
    assert(t27 >= 25000 && t27 <= 29000);

    ThermalGuard guard;
    assert(guard.poll_due(0u));
    auto s = guard.update_from_milli_c(45000, 1000u);
    assert(s.level == ThermalLevel::Nominal);
    assert(s.led_scale_percent == 100u);
    assert(!s.shed_secondary_load);
    assert(!guard.poll_due(1000u + kThermalPollIntervalUs - 1u));
    assert(guard.poll_due(1000u + kThermalPollIntervalUs));

    // Progressive load-shedding across Warm -> Hot -> Critical.
    s = guard.update_from_milli_c(72000, 1000000u);
    assert(s.level == ThermalLevel::Warm);
    assert(s.led_scale_percent == 50u);
    assert(!s.shed_secondary_load);

    // Hysteresis holds Warm above 65 C.
    s = guard.update_from_milli_c(67000, 1500000u);
    assert(s.level == ThermalLevel::Warm);

    s = guard.update_from_milli_c(82000, 2000000u);
    assert(s.level == ThermalLevel::Hot);
    assert(s.led_scale_percent == 20u);
    assert(s.shed_secondary_load);

    s = guard.update_from_milli_c(91000, 2500000u);
    assert(s.level == ThermalLevel::Critical);
    assert(s.led_scale_percent == 0u);
    assert(s.shed_secondary_load);

    // Cool down below 65 C returns to Nominal.
    s = guard.update_from_milli_c(64000, 3000000u);
    assert(s.level == ThermalLevel::Nominal);
    assert(s.led_scale_percent == 100u);
    return 0;
}
