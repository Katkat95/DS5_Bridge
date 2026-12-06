#include <cassert>

#include "bt_input_sequence_filter.h"

using ds5::bt::BtInputSequenceFilter;
using ds5::bt::SequenceDecision;

int main() {
    BtInputSequenceFilter filter;

    // 1. First frame establishes baseline.
    assert(filter.evaluate(254u) == SequenceDecision::Accept);
    assert(filter.evaluate(255u) == SequenceDecision::Accept);

    // 2. Wrap-around 255 -> 0 -> 1 is accepted cleanly.
    assert(filter.evaluate(0u) == SequenceDecision::Accept);
    assert(filter.evaluate(1u) == SequenceDecision::Accept);

    // 3. Duplicate frame (seq == 1) is dropped.
    assert(filter.evaluate(1u) == SequenceDecision::Duplicate);
    assert(filter.stats().duplicate_drops == 1u);

    // 4. Out-of-order / stale frames (0, 255) are dropped.
    assert(filter.evaluate(0u) == SequenceDecision::OutOfOrder);
    assert(filter.evaluate(255u) == SequenceDecision::OutOfOrder);
    assert(filter.stats().out_of_order_drops == 2u);

    // 5. Forward skip (1 -> 4) is accepted and records a gap event.
    assert(filter.evaluate(4u) == SequenceDecision::Accept);
    assert(filter.stats().gap_events == 1u);
    assert(filter.stats().accepted_count == 5u);

    // 6. Reset clears baseline for next session.
    filter.reset();
    assert(!filter.stats().initialized);
    assert(filter.evaluate(0u) == SequenceDecision::Accept);

    // 7. BT 0x31 with constant payload[6]=0x00 and 4-bit seq in data[2] >> 4 (wrapping 15 -> 0).
    filter.reset();
    assert(filter.evaluate_bt_31(0xE1u, 0x00u) == SequenceDecision::Accept);
    assert(filter.evaluate_bt_31(0xF1u, 0x00u) == SequenceDecision::Accept);
    assert(filter.evaluate_bt_31(0x01u, 0x00u) == SequenceDecision::Accept);
    assert(filter.evaluate_bt_31(0x01u, 0x00u) == SequenceDecision::Duplicate);
    assert(filter.evaluate_bt_31(0xF1u, 0x00u) == SequenceDecision::OutOfOrder);
    assert(filter.evaluate_bt_31(0x11u, 0x00u) == SequenceDecision::Accept);

    // 8. BT 0x31 fallback when neither counter increments (never starve valid CRC-32 frames).
    filter.reset();
    assert(filter.evaluate_bt_31(0x01u, 0x00u) == SequenceDecision::Accept);
    assert(filter.evaluate_bt_31(0x01u, 0x00u) == SequenceDecision::Accept);
    assert(filter.evaluate_bt_31(0x01u, 0x00u) == SequenceDecision::Accept);
    return 0;
}
