#include <cassert>

#include "bt_range_reconnect.h"

using ds5::bt::BtRangeReconnectCoordinator;
using ds5::bt::DisconnectTransitionAction;
using ds5::bt::is_radio_range_loss_reason;
using ds5::bt::kHciReasonConnectionTimeout;
using ds5::bt::kHciReasonLmpResponseTimeout;

int main() {
    assert(is_radio_range_loss_reason(kHciReasonConnectionTimeout));
    assert(is_radio_range_loss_reason(kHciReasonLmpResponseTimeout));
    assert(!is_radio_range_loss_reason(0x13u)); // Remote user terminated

    BtRangeReconnectCoordinator coord;

    // 1. Radio range loss triggers immediate bridge-only transition & arms fast reconnect.
    const auto action = coord.on_disconnect(kHciReasonConnectionTimeout, false, false);
    assert(action == DisconnectTransitionAction::ImmediateBridgeOnlyAndFastReconnect);
    assert(coord.stats().fast_reconnect_armed);
    assert(coord.stats().range_loss_events == 1u);

    // 2. Reconnection completes the fast reconnect cycle.
    coord.on_reconnected();
    assert(!coord.stats().fast_reconnect_armed);
    assert(coord.stats().fast_reconnect_completions == 1u);

    // 3. Expected sleep disconnect does not arm fast reconnect.
    assert(coord.on_disconnect(0x13u, true, false) == DisconnectTransitionAction::ExpectedSleepKeepAlive);
    assert(!coord.stats().fast_reconnect_armed);

    // 4. Unexpected non-range-loss disconnect transitions to standard bridge-only + scan.
    assert(coord.on_disconnect(0x13u, false, false) == DisconnectTransitionAction::StandardBridgeOnlyAndScan);
    assert(!coord.stats().fast_reconnect_armed);

    coord.reset();
    assert(coord.stats().range_loss_events == 0u);
    assert(coord.stats().fast_reconnect_completions == 0u);
    return 0;
}
