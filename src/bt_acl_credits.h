#pragma once

#include <cstdint>

namespace ds5::bt {

inline constexpr uint8_t kDefaultAclCredits = 4u;
inline constexpr uint8_t kControlReservedAclCredits = 1u;

enum class BtAclLane : uint8_t {
    Interrupt = 0,
    Control = 1,
};

struct AclCreditStats {
    uint8_t total_credits = kDefaultAclCredits;
    uint8_t control_reserved_credits = kControlReservedAclCredits;
    uint8_t in_flight = 0u;
    uint8_t peak_in_flight = 0u;
    uint32_t interrupt_throttled = 0u;
    uint32_t control_throttled = 0u;
    uint32_t total_sent = 0u;
    uint32_t total_completed = 0u;
};

// Tracks in-flight HCI ACL packet credits with a reserved margin for the HID
// Control channel so high-rate interrupt traffic cannot exhaust BTstack/CYW43439
// internal buffers.
class BtAclCreditTracker {
public:
    explicit BtAclCreditTracker(
        uint8_t total_credits = kDefaultAclCredits,
        uint8_t control_reserved = kControlReservedAclCredits
    ) noexcept;

    void reset() noexcept;
    void configure(uint8_t total_credits, uint8_t control_reserved) noexcept;

    bool can_send(BtAclLane lane) const noexcept;
    bool try_acquire(BtAclLane lane) noexcept;
    void note_completed(uint16_t completed_packets) noexcept;

    uint8_t available_for(BtAclLane lane) const noexcept;
    AclCreditStats stats() const noexcept { return stats_; }

private:
    AclCreditStats stats_{};
};

} // namespace ds5::bt
