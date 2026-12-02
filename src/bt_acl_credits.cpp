#include "bt_acl_credits.h"

#include <algorithm>

namespace ds5::bt {

BtAclCreditTracker::BtAclCreditTracker(
    uint8_t total_credits,
    uint8_t control_reserved
) noexcept {
    configure(total_credits, control_reserved);
}

void BtAclCreditTracker::reset() noexcept {
    const uint8_t total = stats_.total_credits;
    const uint8_t reserved = stats_.control_reserved_credits;
    stats_ = AclCreditStats{};
    stats_.total_credits = total;
    stats_.control_reserved_credits = reserved;
}

void BtAclCreditTracker::configure(uint8_t total_credits, uint8_t control_reserved) noexcept {
    const uint8_t safe_total = std::max<uint8_t>(1u, total_credits);
    const uint8_t safe_reserved = std::min<uint8_t>(control_reserved, static_cast<uint8_t>(safe_total - 1u));
    stats_.total_credits = safe_total;
    stats_.control_reserved_credits = safe_reserved;
    if (stats_.in_flight > safe_total) {
        stats_.in_flight = safe_total;
    }
}

bool BtAclCreditTracker::can_send(BtAclLane lane) const noexcept {
    if (lane == BtAclLane::Control) {
        return stats_.in_flight < stats_.total_credits;
    }
    return static_cast<uint16_t>(stats_.in_flight) + stats_.control_reserved_credits < stats_.total_credits;
}

bool BtAclCreditTracker::try_acquire(BtAclLane lane) noexcept {
    if (!can_send(lane)) {
        if (lane == BtAclLane::Control) {
            ++stats_.control_throttled;
        } else {
            ++stats_.interrupt_throttled;
        }
        return false;
    }
    ++stats_.in_flight;
    if (stats_.in_flight > stats_.peak_in_flight) {
        stats_.peak_in_flight = stats_.in_flight;
    }
    ++stats_.total_sent;
    return true;
}

void BtAclCreditTracker::note_completed(uint16_t completed_packets) noexcept {
    if (completed_packets == 0u) {
        return;
    }
    const uint8_t dec = static_cast<uint8_t>(
        std::min<uint16_t>(completed_packets, stats_.in_flight)
    );
    stats_.in_flight = static_cast<uint8_t>(stats_.in_flight - dec);
    stats_.total_completed += completed_packets;
}

uint8_t BtAclCreditTracker::available_for(BtAclLane lane) const noexcept {
    if (lane == BtAclLane::Control) {
        return stats_.in_flight < stats_.total_credits
            ? static_cast<uint8_t>(stats_.total_credits - stats_.in_flight)
            : 0u;
    }
    const uint16_t limit = static_cast<uint16_t>(stats_.total_credits - stats_.control_reserved_credits);
    return stats_.in_flight < limit
        ? static_cast<uint8_t>(limit - stats_.in_flight)
        : 0u;
}

} // namespace ds5::bt
