#pragma once

#include <cstdint>

namespace ds5::bt {

inline constexpr uint32_t kReconnectBackoffBaseUs = 250000u; // 250 ms
inline constexpr uint32_t kReconnectBackoffMaxUs = 8000000u; // 8 s

struct ReconnectBackoffStats {
    bool backoff_active = false;
    uint8_t consecutive_rejections = 0u;
    uint32_t current_delay_us = 0u;
    uint32_t suppressed_attempts = 0u;
    uint32_t total_rejections = 0u;
};

// Prevents Bluetooth reconnection storms by enforcing a bounded exponential
// backoff between connection attempts after repeated rejections.
class BtReconnectBackoff {
public:
    void reset() noexcept;

    uint32_t record_rejection(uint32_t now_us) noexcept;
    void record_success() noexcept;
    bool allow_attempt(uint32_t now_us) noexcept;

    ReconnectBackoffStats stats() const noexcept { return stats_; }

private:
    ReconnectBackoffStats stats_{};
    uint32_t blocked_until_us_ = 0u;
};

} // namespace ds5::bt
