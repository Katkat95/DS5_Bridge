#include <cassert>

#include "bt_acl_credits.h"

using ds5::bt::BtAclCreditTracker;
using ds5::bt::BtAclLane;

int main() {
    BtAclCreditTracker tracker(4u, 1u);

    // 1. Interrupt lane can acquire 3 credits, leaving 1 reserved for Control.
    assert(tracker.available_for(BtAclLane::Interrupt) == 3u);
    assert(tracker.available_for(BtAclLane::Control) == 4u);
    assert(tracker.try_acquire(BtAclLane::Interrupt));
    assert(tracker.try_acquire(BtAclLane::Interrupt));
    assert(tracker.try_acquire(BtAclLane::Interrupt));
    assert(!tracker.try_acquire(BtAclLane::Interrupt));
    assert(tracker.stats().interrupt_throttled == 1u);

    // 2. Control lane can still acquire the 4th reserved credit.
    assert(tracker.can_send(BtAclLane::Control));
    assert(tracker.try_acquire(BtAclLane::Control));
    assert(!tracker.try_acquire(BtAclLane::Control));
    assert(tracker.stats().control_throttled == 1u);
    assert(tracker.stats().in_flight == 4u);
    assert(tracker.stats().peak_in_flight == 4u);

    // 3. Completing packets frees credits cleanly and saturates at 0.
    tracker.note_completed(2u);
    assert(tracker.stats().in_flight == 2u);
    assert(tracker.available_for(BtAclLane::Interrupt) == 1u);
    assert(tracker.available_for(BtAclLane::Control) == 2u);

    tracker.note_completed(10u);
    assert(tracker.stats().in_flight == 0u);
    assert(tracker.available_for(BtAclLane::Interrupt) == 3u);

    tracker.reset();
    assert(tracker.stats().total_sent == 0u);
    assert(tracker.stats().total_credits == 4u);
    assert(tracker.stats().control_reserved_credits == 1u);
    return 0;
}
