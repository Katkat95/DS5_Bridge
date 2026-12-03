#include "bt_l2cap_watchdog.h"

#include <cstring>

namespace ds5::bt {

void BtL2capWatchdog::reset() noexcept {
    interrupt_pending_ = false;
    interrupt_requested_at_us_ = 0u;
    control_pending_ = false;
    control_requested_at_us_ = 0u;
    purge_reassembly();
    stats_ = L2capWatchdogStats{};
}

void BtL2capWatchdog::note_interrupt_send_requested(uint32_t now_us) noexcept {
    if (!interrupt_pending_) {
        interrupt_pending_ = true;
        interrupt_requested_at_us_ = now_us;
    }
}

void BtL2capWatchdog::note_interrupt_can_send_now() noexcept {
    interrupt_pending_ = false;
}

bool BtL2capWatchdog::check_interrupt_stall(uint32_t now_us, uint32_t timeout_us) noexcept {
    if (!interrupt_pending_) {
        return false;
    }
    if (static_cast<uint32_t>(now_us - interrupt_requested_at_us_) >= timeout_us) {
        interrupt_pending_ = false;
        ++stats_.interrupt_stall_recoveries;
        return true;
    }
    return false;
}

void BtL2capWatchdog::note_control_send_requested(uint32_t now_us) noexcept {
    if (!control_pending_) {
        control_pending_ = true;
        control_requested_at_us_ = now_us;
    }
}

void BtL2capWatchdog::note_control_can_send_now() noexcept {
    control_pending_ = false;
}

bool BtL2capWatchdog::check_control_stall(uint32_t now_us, uint32_t timeout_us) noexcept {
    if (!control_pending_) {
        return false;
    }
    if (static_cast<uint32_t>(now_us - control_requested_at_us_) >= timeout_us) {
        control_pending_ = false;
        ++stats_.control_stall_recoveries;
        return true;
    }
    return false;
}

FragmentAppendResult BtL2capWatchdog::append_fragment(
    uint8_t const *data,
    uint16_t len,
    uint16_t expected_total_len,
    uint32_t now_us
) noexcept {
    if (
        data == nullptr
        || len == 0u
        || expected_total_len == 0u
        || expected_total_len > kL2capReassemblyCapacity
    ) {
        purge_reassembly();
        return FragmentAppendResult::Invalid;
    }

    if (!reassembly_active_) {
        reassembly_active_ = true;
        reassembly_len_ = 0u;
        reassembly_expected_len_ = expected_total_len;
        reassembly_started_at_us_ = now_us;
    } else if (expected_total_len != reassembly_expected_len_) {
        purge_reassembly();
        ++stats_.overflow_fragment_purges;
        return FragmentAppendResult::OverflowPurged;
    }

    if (static_cast<uint32_t>(reassembly_len_) + len > reassembly_expected_len_) {
        purge_reassembly();
        ++stats_.overflow_fragment_purges;
        return FragmentAppendResult::OverflowPurged;
    }

    std::memcpy(reassembly_buf_.data() + reassembly_len_, data, len);
    reassembly_len_ = static_cast<uint16_t>(reassembly_len_ + len);
    if (reassembly_len_ == reassembly_expected_len_) {
        reassembly_active_ = false;
        return FragmentAppendResult::Complete;
    }
    return FragmentAppendResult::Incomplete;
}

bool BtL2capWatchdog::purge_incomplete_if_expired(uint32_t now_us, uint32_t timeout_us) noexcept {
    if (!reassembly_active_) {
        return false;
    }
    if (static_cast<uint32_t>(now_us - reassembly_started_at_us_) >= timeout_us) {
        purge_reassembly();
        ++stats_.incomplete_fragment_purges;
        return true;
    }
    return false;
}

void BtL2capWatchdog::purge_reassembly() noexcept {
    reassembly_buf_.fill(0u);
    reassembly_len_ = 0u;
    reassembly_expected_len_ = 0u;
    reassembly_started_at_us_ = 0u;
    reassembly_active_ = false;
}

} // namespace ds5::bt
