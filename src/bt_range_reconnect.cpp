#include "bt_range_reconnect.h"

namespace ds5::bt {

bool is_radio_range_loss_reason(uint8_t hci_reason) noexcept {
    return hci_reason == kHciReasonConnectionTimeout
        || hci_reason == kHciReasonLmpResponseTimeout;
}

void BtRangeReconnectCoordinator::reset() noexcept {
    stats_ = RangeReconnectStats{};
}

DisconnectTransitionAction BtRangeReconnectCoordinator::on_disconnect(
    uint8_t hci_reason,
    bool expected_disconnect,
    bool host_suspended
) noexcept {
    if (expected_disconnect || host_suspended) {
        stats_.fast_reconnect_armed = false;
        return DisconnectTransitionAction::ExpectedSleepKeepAlive;
    }

    if (is_radio_range_loss_reason(hci_reason)) {
        ++stats_.range_loss_events;
        stats_.fast_reconnect_armed = true;
        return DisconnectTransitionAction::ImmediateBridgeOnlyAndFastReconnect;
    }

    stats_.fast_reconnect_armed = false;
    return DisconnectTransitionAction::StandardBridgeOnlyAndScan;
}

void BtRangeReconnectCoordinator::on_reconnected() noexcept {
    if (stats_.fast_reconnect_armed) {
        ++stats_.fast_reconnect_completions;
        stats_.fast_reconnect_armed = false;
    }
}

} // namespace ds5::bt
