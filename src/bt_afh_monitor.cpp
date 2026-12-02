#include "bt_afh_monitor.h"

namespace ds5::bt {

uint8_t count_afh_active_channels(std::array<uint8_t, kAfhMapBytes> const &channel_map) noexcept {
    uint8_t count = 0u;
    for (uint8_t byte_idx = 0u; byte_idx < kAfhMapBytes; ++byte_idx) {
        const uint8_t value = channel_map[byte_idx];
        const uint8_t max_bits = (byte_idx == kAfhMapBytes - 1u) ? 7u : 8u; // 79 channels (0..78)
        for (uint8_t bit = 0u; bit < max_bits; ++bit) {
            if ((value & static_cast<uint8_t>(1u << bit)) != 0u) {
                ++count;
            }
        }
    }
    return count;
}

void BtAfhMonitor::reset() noexcept {
    snapshot_ = AfhHealthSnapshot{};
    last_poll_us_ = 0u;
    poll_disabled_unsupported_ = false;
}

bool BtAfhMonitor::should_poll(
    uint64_t now_us,
    bool connected,
    bool critical_traffic_active
) const noexcept {
    if (!connected || critical_traffic_active || poll_disabled_unsupported_) {
        return false;
    }
    if (last_poll_us_ == 0u) {
        return true;
    }
    return (now_us >= last_poll_us_) && ((now_us - last_poll_us_) >= kAfhPollIntervalUs);
}

void BtAfhMonitor::note_poll_issued(uint64_t now_us) noexcept {
    last_poll_us_ = now_us;
}

void BtAfhMonitor::note_unsupported() noexcept {
    snapshot_.supported = false;
    snapshot_.map_valid = false;
    snapshot_.band_degraded = false;
    poll_disabled_unsupported_ = true;
}

void BtAfhMonitor::update_channel_map(
    bool afh_enabled,
    std::array<uint8_t, kAfhMapBytes> const &channel_map
) noexcept {
    const uint8_t active = count_afh_active_channels(channel_map);
    const bool degraded = afh_enabled && (active < kMinHealthyAfhChannels);

    snapshot_.supported = true;
    snapshot_.map_valid = true;
    snapshot_.afh_enabled = afh_enabled;
    snapshot_.active_channels = active;
    ++snapshot_.sample_count;
    if (degraded && !snapshot_.band_degraded) {
        ++snapshot_.degraded_events;
    }
    snapshot_.band_degraded = degraded;
}

} // namespace ds5::bt
