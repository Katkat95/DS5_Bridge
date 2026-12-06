#pragma once

#include <cstdint>

namespace ds5::bt {

enum class SequenceDecision : uint8_t {
    Accept = 0,
    Duplicate = 1,
    OutOfOrder = 2,
};

struct InputSequenceStats {
    bool initialized = false;
    uint8_t last_seq = 0u;
    uint32_t accepted_count = 0u;
    uint32_t duplicate_drops = 0u;
    uint32_t out_of_order_drops = 0u;
    uint32_t gap_events = 0u;
};

// Detects and drops duplicate or out-of-order DualSense input frames using the
// 8-bit wrapping sequence counter at byte 6 of the 63-byte input payload.
class BtInputSequenceFilter {
public:
    void reset() noexcept;
    SequenceDecision evaluate(uint8_t seq) noexcept;
    SequenceDecision evaluate_bt_31(uint8_t bt_tag_byte, uint8_t payload_seq_byte) noexcept;
    InputSequenceStats stats() const noexcept { return stats_; }

private:
    InputSequenceStats stats_{};
    uint8_t last_bt_tag_seq_ = 0u;
    bool bt_tag_active_ = false;
    bool payload_seq_active_ = false;
    uint8_t static_frames_ = 0u;
};

} // namespace ds5::bt
