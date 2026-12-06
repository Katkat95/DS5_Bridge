#include <cassert>
#include <cstdint>

#include "trigger_mechanical_telemetry.h"

using ds5::trigger_telemetry::TriggerMechanicalMonitor;
using ds5::trigger_telemetry::TriggerMechanicalState;
using ds5::trigger_telemetry::decode_trigger_mechanical_state;

int main() {
    uint8_t report[63]{};

    assert(!decode_trigger_mechanical_state(nullptr, 63).valid);
    assert(!decode_trigger_mechanical_state(report, 47).valid);

    // Byte 41: right_status=0x1 (load applied), right_stop=0x5
    // Byte 42: left_status=0x2 (weapon fired), left_stop=0x9
    // Byte 47: left_effect=0x2 (weapon), right_effect=0x1 (feedback)
    report[41] = 0x15u;
    report[42] = 0x29u;
    report[47] = 0x21u;

    const TriggerMechanicalState decoded = decode_trigger_mechanical_state(report, sizeof(report));
    assert(decoded.valid);
    assert(decoded.right_status == 0x1u);
    assert(decoded.right_stop_location == 0x5u);
    assert(decoded.left_status == 0x2u);
    assert(decoded.left_stop_location == 0x9u);
    assert(decoded.left_effect == 0x2u);
    assert(decoded.right_effect == 0x1u);
    assert(decoded.raw_byte_41 == 0x15u);
    assert(decoded.raw_byte_42 == 0x29u);
    assert(decoded.raw_byte_47 == 0x21u);

    TriggerMechanicalMonitor monitor;
    assert(!monitor.snapshot().valid);
    assert(monitor.snapshot().sample_count == 0u);

    monitor.update_from_report(report, 47u); // too short, ignored
    assert(!monitor.snapshot().valid);

    monitor.update_from_report(report, sizeof(report));
    const TriggerMechanicalState snap1 = monitor.snapshot();
    assert(snap1.valid);
    assert(snap1.sample_count == 1u);
    assert(snap1.raw_byte_41 == 0x15u);
    assert(snap1.raw_byte_42 == 0x29u);
    assert(snap1.raw_byte_47 == 0x21u);

    monitor.reset();
    const TriggerMechanicalState snap2 = monitor.snapshot();
    assert(!snap2.valid);
    assert(snap2.sample_count == 0u);

    return 0;
}
