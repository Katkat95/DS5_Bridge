#include "bt_input_sequence_filter.h"

namespace ds5::bt {

void BtInputSequenceFilter::reset() noexcept {
    stats_ = InputSequenceStats{};
}

SequenceDecision BtInputSequenceFilter::evaluate(uint8_t seq) noexcept {
    if (!stats_.initialized) {
        stats_.initialized = true;
        stats_.last_seq = seq;
        ++stats_.accepted_count;
        return SequenceDecision::Accept;
    }

    const uint8_t delta = static_cast<uint8_t>(seq - stats_.last_seq);
    if (delta == 0u) {
        ++stats_.duplicate_drops;
        return SequenceDecision::Duplicate;
    }
    if (delta >= 128u) {
        ++stats_.out_of_order_drops;
        return SequenceDecision::OutOfOrder;
    }

    if (delta > 1u) {
        ++stats_.gap_events;
    }
    stats_.last_seq = seq;
    ++stats_.accepted_count;
    return SequenceDecision::Accept;
}

} // namespace ds5::bt
