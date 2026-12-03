#include <cassert>
#include <cstdint>

#include "dualsense_battery_status.h"

namespace {

using ds5::dualsense_battery::BatteryHysteresisFilter;
using ds5::dualsense_battery::Reading;
using ds5::dualsense_battery::kBatteryConfirmSamples;
using ds5::dualsense_battery::kPowerCharging;
using ds5::dualsense_battery::kPowerDischarging;
using ds5::dualsense_battery::kUnknownPercent;

void test_initial_reading_and_jitter_suppression() {
    BatteryHysteresisFilter filter;

    // Unknown initial reading does not initialize the filter.
    auto out = filter.update(Reading{kUnknownPercent, kPowerDischarging});
    assert(out.percent == kUnknownPercent);

    // First valid reading is accepted immediately.
    out = filter.update(Reading{15, kPowerDischarging});
    assert(out.percent == 15);
    assert(out.raw_power_state == kPowerDischarging);
    assert(!filter.low_battery_alert_active());

    // Single-sample voltage sag to 5% does not trigger low-battery alert.
    for (uint8_t i = 0; i < kBatteryConfirmSamples - 1; ++i) {
        out = filter.update(Reading{5, kPowerDischarging});
        assert(out.percent == 15);
        assert(!filter.low_battery_alert_active());
    }

    // Bounce back to 15% resets pending transition.
    out = filter.update(Reading{15, kPowerDischarging});
    assert(out.percent == 15);
    assert(!filter.low_battery_alert_active());
}

void test_low_battery_schmitt_hysteresis() {
    BatteryHysteresisFilter filter;
    filter.update(Reading{15, kPowerDischarging});

    // Sustained drop to 5% confirms and latches low-battery alert.
    for (uint8_t i = 0; i < kBatteryConfirmSamples; ++i) {
        filter.update(Reading{5, kPowerDischarging});
    }
    assert(filter.current().percent == 5);
    assert(filter.low_battery_alert_active());

    // Rising back to 15% while still discharging keeps low-battery alert latched
    // (hysteresis prevents oscillation around 15%).
    for (uint8_t i = 0; i < kBatteryConfirmSamples; ++i) {
        filter.update(Reading{15, kPowerDischarging});
    }
    assert(filter.current().percent == 15);
    assert(filter.low_battery_alert_active());

    // Rising to 25% clears the low-battery alert.
    for (uint8_t i = 0; i < kBatteryConfirmSamples; ++i) {
        filter.update(Reading{25, kPowerDischarging});
    }
    assert(filter.current().percent == 25);
    assert(!filter.low_battery_alert_active());
}

void test_power_state_hysteresis_and_reset() {
    BatteryHysteresisFilter filter;
    filter.update(Reading{5, kPowerDischarging});
    assert(filter.low_battery_alert_active());

    // Brief charging flicker (< confirm samples) does not clear discharging state.
    for (uint8_t i = 0; i < kBatteryConfirmSamples - 1; ++i) {
        auto out = filter.update(Reading{5, kPowerCharging});
        assert(out.raw_power_state == kPowerDischarging);
        assert(filter.low_battery_alert_active());
    }

    // Confirming charging clears low-battery alert.
    auto out = filter.update(Reading{5, kPowerCharging});
    assert(out.raw_power_state == kPowerCharging);
    assert(!filter.low_battery_alert_active());

    filter.reset();
    assert(filter.current().percent == kUnknownPercent);
    assert(!filter.low_battery_alert_active());
}

} // namespace

int main() {
    test_initial_reading_and_jitter_suppression();
    test_low_battery_schmitt_hysteresis();
    test_power_state_hysteresis_and_reset();
    return 0;
}
