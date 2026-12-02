#pragma once

#include <cstdint>

namespace ds5::bt {

inline constexpr uint8_t kHciReasonConnectionTimeout = 0x08u;
inline constexpr uint8_t kHciReasonLmpResponseTimeout = 0x22u;

enum class DisconnectTransitionAction : uint8_t {
    ExpectedSleepKeepAlive = 0,
    ImmediateBridgeOnlyAndFastReconnect = 1,
    StandardBridgeOnlyAndScan = 2,
};

struct RangeReconnectStats {
    bool fast_reconnect_armed = false;
    uint32_t range_loss_events = 0;
    uint32_t fast_reconnect_completions = 0;
};

bool is_radio_range_loss_reason(uint8_t hci_reason) noexcept;

// Coordinates immediate USB input zeroing, clean bridge-only transition, and
// fast passive reconnect arming after a Bluetooth radio range loss.
class BtRangeReconnectCoordinator {
public:
    void reset() noexcept;

    DisconnectTransitionAction on_disconnect(
        uint8_t hci_reason,
        bool expected_disconnect,
        bool host_suspended
    ) noexcept;

    void on_reconnected() noexcept;
    RangeReconnectStats stats() const noexcept { return stats_; }

private:
    RangeReconnectStats stats_{};
};

} // namespace ds5::bt
