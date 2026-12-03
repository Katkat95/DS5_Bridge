#include "bt_reconnect_backoff.h"

#include <algorithm>

namespace ds5::bt {

void BtReconnectBackoff::reset() noexcept {
    stats_ = ReconnectBackoffStats{};
    blocked_until_us_ = 0u;
}

uint32_t BtReconnectBackoff::record_rejection(uint32_t now_us) noexcept {
    if (stats_.consecutive_rejections < 255u) {
        ++stats_.consecutive_rejections;
    }
    if (stats_.total_rejections != 0xFFFFFFFFu) {
        ++stats_.total_rejections;
    }

    const uint8_t shift = static_cast<uint8_t>(std::min<uint8_t>(stats_.consecutive_rejections - 1u, 5u));
    const uint32_t delay_us = std::min<uint32_t>(kReconnectBackoffBaseUs << shift, kReconnectBackoffMaxUs);
    stats_.current_delay_us = delay_us;
    stats_.backoff_active = true;
    blocked_until_us_ = now_us + delay_us;
    return delay_us;
}

void BtReconnectBackoff::record_success() noexcept {
    stats_.backoff_active = false;
    stats_.consecutive_rejections = 0u;
    stats_.current_delay_us = 0u;
    blocked_until_us_ = 0u;
}

bool BtReconnectBackoff::allow_attempt(uint32_t now_us) noexcept {
    if (!stats_.backoff_active) {
        return true;
    }
    if (static_cast<int32_t>(now_us - blocked_until_us_) >= 0) {
        return true;
    }
    if (stats_.suppressed_attempts != 0xFFFFFFFFu) {
        ++stats_.suppressed_attempts;
    }
    return false;
}

} // namespace ds5::bt
