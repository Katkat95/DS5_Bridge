#include <cassert>
#include <cstdint>

#include "usb_endpoint_recovery.h"

using ds5::usb_recovery::RecoveryAction;
using ds5::usb_recovery::RecoveryReason;
using ds5::usb_recovery::UsbEndpointRecovery;
using ds5::usb_recovery::kMaxEndpointClearsBeforeReset;
using ds5::usb_recovery::kRepeatedBabbleThreshold;
using ds5::usb_recovery::kRepeatedStallThreshold;

int main() {
    UsbEndpointRecovery recovery;

    // Control endpoint 0 stalls are never escalated.
    for (int i = 0; i < 5; ++i) {
        assert(recovery.record_stall(0x00) == RecoveryAction::None);
        assert(recovery.record_stall(0x80) == RecoveryAction::None);
    }

    // Transient stalls below threshold do not trigger recovery.
    constexpr uint8_t kHidInEp = 0x81;
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);
    recovery.record_success(kHidInEp);
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);

    // Reaching kRepeatedStallThreshold triggers ClearStall.
    static_assert(kRepeatedStallThreshold == 3u);
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::ClearStall);
    assert(recovery.stats().total_clear_stalls == 1u);
    assert(recovery.stats().last_ep_addr == kHidInEp);
    assert(recovery.stats().last_reason == RecoveryReason::RepeatedStall);

    // Repeated ClearStall without success escalates to ResetEndpoint.
    static_assert(kMaxEndpointClearsBeforeReset == 3u);
    for (uint8_t cycle = 1; cycle < kMaxEndpointClearsBeforeReset; ++cycle) {
        assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);
        assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);
        const RecoveryAction expected = (cycle + 1u == kMaxEndpointClearsBeforeReset)
            ? RecoveryAction::ResetEndpoint
            : RecoveryAction::ClearStall;
        assert(recovery.record_stall(kHidInEp) == expected);
    }
    assert(recovery.stats().total_endpoint_resets == 1u);

    // Success clears escalation state.
    recovery.record_success(kHidInEp);
    assert(recovery.record_stall(kHidInEp) == RecoveryAction::None);

    // Targeted endpoint babble triggers ResetEndpoint at threshold.
    constexpr uint8_t kAudioOutEp = 0x03;
    static_assert(kRepeatedBabbleThreshold == 2u);
    assert(recovery.record_babble(kAudioOutEp) == RecoveryAction::None);
    assert(recovery.record_babble(kAudioOutEp) == RecoveryAction::ResetEndpoint);
    assert(recovery.stats().last_reason == RecoveryReason::BabbleOrBusError);
    assert(recovery.stats().total_endpoint_resets == 2u);

    // Bus-level babble escalates from ResetEndpoint to SilentBusRecovery.
    recovery.reset();
    assert(recovery.record_babble(0x00) == RecoveryAction::None);
    assert(recovery.record_babble(0x00) == RecoveryAction::ResetEndpoint);
    assert(recovery.record_babble(0x00) == RecoveryAction::ResetEndpoint);
    assert(recovery.record_babble(0x00) == RecoveryAction::SilentBusRecovery);
    assert(recovery.stats().total_bus_recoveries == 1u);

    return 0;
}
