#pragma once

#include <array>
#include <cstdint>

namespace ds5::bt {

inline constexpr uint32_t kL2capStallTimeoutUs = 250000u;    // 250 ms
inline constexpr uint32_t kL2capFragmentTimeoutUs = 50000u;  // 50 ms
inline constexpr uint16_t kL2capReassemblyCapacity = 128u;

enum class FragmentAppendResult : uint8_t {
    Incomplete = 0,
    Complete = 1,
    OverflowPurged = 2,
    Invalid = 3,
};

struct L2capWatchdogStats {
    uint32_t interrupt_stall_recoveries = 0;
    uint32_t control_stall_recoveries = 0;
    uint32_t incomplete_fragment_purges = 0;
    uint32_t overflow_fragment_purges = 0;
};

// Monitors L2CAP channels for stalled CAN_SEND_NOW requests and purges
// incomplete fragmented reassembly buffers after a bounded timeout.
class BtL2capWatchdog {
public:
    void reset() noexcept;

    void note_interrupt_send_requested(uint32_t now_us) noexcept;
    void note_interrupt_can_send_now() noexcept;
    bool check_interrupt_stall(uint32_t now_us, uint32_t timeout_us = kL2capStallTimeoutUs) noexcept;

    void note_control_send_requested(uint32_t now_us) noexcept;
    void note_control_can_send_now() noexcept;
    bool check_control_stall(uint32_t now_us, uint32_t timeout_us = kL2capStallTimeoutUs) noexcept;

    FragmentAppendResult append_fragment(
        uint8_t const *data,
        uint16_t len,
        uint16_t expected_total_len,
        uint32_t now_us
    ) noexcept;

    bool purge_incomplete_if_expired(
        uint32_t now_us,
        uint32_t timeout_us = kL2capFragmentTimeoutUs
    ) noexcept;

    void purge_reassembly() noexcept;

    uint8_t const *reassembly_data() const noexcept { return reassembly_buf_.data(); }
    uint16_t reassembly_len() const noexcept { return reassembly_len_; }
    bool reassembly_active() const noexcept { return reassembly_active_; }
    L2capWatchdogStats stats() const noexcept { return stats_; }

private:
    bool interrupt_pending_ = false;
    uint32_t interrupt_requested_at_us_ = 0u;
    bool control_pending_ = false;
    uint32_t control_requested_at_us_ = 0u;

    std::array<uint8_t, kL2capReassemblyCapacity> reassembly_buf_{};
    uint16_t reassembly_len_ = 0u;
    uint16_t reassembly_expected_len_ = 0u;
    uint32_t reassembly_started_at_us_ = 0u;
    bool reassembly_active_ = false;

    L2capWatchdogStats stats_{};
};

} // namespace ds5::bt
