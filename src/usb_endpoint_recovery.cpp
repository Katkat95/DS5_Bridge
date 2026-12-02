#include "usb_endpoint_recovery.h"

namespace ds5::usb_recovery {

void UsbEndpointRecovery::reset() noexcept {
    for (uint32_t i = 0; i < kMaxEndpointSlots; ++i) {
        endpoints_[i] = EndpointRecoveryState{};
    }
    bus_babble_streak_ = 0;
    stats_ = UsbEndpointRecoveryStats{};
}

uint8_t UsbEndpointRecovery::slot_index(uint8_t ep_addr) noexcept {
    const uint8_t ep_num = static_cast<uint8_t>(ep_addr & 0x0Fu);
    const uint8_t dir = (ep_addr & 0x80u) ? 1u : 0u;
    return static_cast<uint8_t>((ep_num << 1u) | dir);
}

void UsbEndpointRecovery::record_success(uint8_t ep_addr) noexcept {
    const uint8_t idx = slot_index(ep_addr);
    endpoints_[idx] = EndpointRecoveryState{};
    bus_babble_streak_ = 0;
}

RecoveryAction UsbEndpointRecovery::record_stall(uint8_t ep_addr) noexcept {
    ++stats_.total_stalls;
    stats_.last_ep_addr = ep_addr;
    stats_.last_reason = RecoveryReason::RepeatedStall;

    // Control endpoint 0 STALLs are protocol-normal for unsupported requests.
    if ((ep_addr & 0x0Fu) == 0u) {
        stats_.last_action = RecoveryAction::None;
        return RecoveryAction::None;
    }

    EndpointRecoveryState &ep = endpoints_[slot_index(ep_addr)];
    if (ep.consecutive_stalls < 0xFFu) {
        ++ep.consecutive_stalls;
    }
    if (ep.consecutive_stalls < kRepeatedStallThreshold) {
        stats_.last_action = RecoveryAction::None;
        return RecoveryAction::None;
    }

    ep.consecutive_stalls = 0;
    if (ep.clears_since_success < 0xFFu) {
        ++ep.clears_since_success;
    }

    if (ep.clears_since_success >= kMaxEndpointClearsBeforeReset) {
        ep.clears_since_success = 0;
        ++stats_.total_endpoint_resets;
        stats_.last_action = RecoveryAction::ResetEndpoint;
        return RecoveryAction::ResetEndpoint;
    }

    ++stats_.total_clear_stalls;
    stats_.last_action = RecoveryAction::ClearStall;
    return RecoveryAction::ClearStall;
}

RecoveryAction UsbEndpointRecovery::record_babble(uint8_t ep_addr) noexcept {
    ++stats_.total_babbles;
    stats_.last_ep_addr = ep_addr;
    stats_.last_reason = RecoveryReason::BabbleOrBusError;

    if (bus_babble_streak_ < 0xFFu) {
        ++bus_babble_streak_;
    }

    if ((ep_addr & 0x0Fu) != 0u) {
        EndpointRecoveryState &ep = endpoints_[slot_index(ep_addr)];
        if (ep.consecutive_babbles < 0xFFu) {
            ++ep.consecutive_babbles;
        }
        if (ep.consecutive_babbles >= kRepeatedBabbleThreshold) {
            ep.consecutive_babbles = 0;
            ep.consecutive_stalls = 0;
            ++stats_.total_endpoint_resets;
            stats_.last_action = RecoveryAction::ResetEndpoint;
            return RecoveryAction::ResetEndpoint;
        }
        stats_.last_action = RecoveryAction::None;
        return RecoveryAction::None;
    }

    if (bus_babble_streak_ >= (kRepeatedBabbleThreshold + 2u)) {
        bus_babble_streak_ = 0;
        ++stats_.total_bus_recoveries;
        stats_.last_action = RecoveryAction::SilentBusRecovery;
        return RecoveryAction::SilentBusRecovery;
    }

    if (bus_babble_streak_ >= kRepeatedBabbleThreshold) {
        ++stats_.total_endpoint_resets;
        stats_.last_action = RecoveryAction::ResetEndpoint;
        return RecoveryAction::ResetEndpoint;
    }

    stats_.last_action = RecoveryAction::None;
    return RecoveryAction::None;
}

} // namespace ds5::usb_recovery
