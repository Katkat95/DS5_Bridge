#include "bt_input_sequence_filter.h"

namespace ds5::bt {

void BtInputSequenceFilter::reset() noexcept {
    stats_ = InputSequenceStats{};
    last_bt_tag_seq_ = 0u;
    bt_tag_active_ = false;
    payload_seq_active_ = false;
    static_frames_ = 0u;
}

SequenceDecision BtInputSequenceFilter::evaluate_bt_31(uint8_t bt_tag_byte, uint8_t payload_seq_byte) noexcept {
    const uint8_t seq4 = static_cast<uint8_t>((bt_tag_byte >> 4) & 0x0Fu);

    if (!stats_.initialized) {
        stats_.initialized = true;
        stats_.last_seq = payload_seq_byte;
        last_bt_tag_seq_ = seq4;
        ++stats_.accepted_count;
        return SequenceDecision::Accept;
    }

    // Prefer 8-bit payload sequence if this controller increments it over BT.
    if (payload_seq_active_ || payload_seq_byte != stats_.last_seq) {
        payload_seq_active_ = true;
        return evaluate(payload_seq_byte);
    }

    // Standard DualSense BT 0x31 places a 4-bit sequence counter in data[2] >> 4.
    if (bt_tag_active_ || seq4 != last_bt_tag_seq_) {
        bt_tag_active_ = true;
        const uint8_t delta4 = static_cast<uint8_t>((seq4 - last_bt_tag_seq_) & 0x0Fu);
        if (delta4 == 0u) {
            ++stats_.duplicate_drops;
            return SequenceDecision::Duplicate;
        }
        if (delta4 >= 8u) {
            ++stats_.out_of_order_drops;
            return SequenceDecision::OutOfOrder;
        }
        if (delta4 > 1u) {
            ++stats_.gap_events;
        }
        last_bt_tag_seq_ = seq4;
        ++stats_.accepted_count;
        return SequenceDecision::Accept;
    }

    // Neither counter increments on this controller's BT 0x31 stream:
    // L2CAP + CRC-32 already guarantee frame integrity, so never starve input.
    if (static_frames_ < 255u) {
        ++static_frames_;
    }
    ++stats_.accepted_count;
    return SequenceDecision::Accept;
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
