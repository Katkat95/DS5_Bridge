#pragma once

#include <array>
#include <cstdint>

namespace ds5::bt {

inline constexpr uint8_t kAfhChannelCount = 79u;
inline constexpr uint8_t kAfhMapBytes = 10u;
inline constexpr uint8_t kMinHealthyAfhChannels = 30u;
inline constexpr uint64_t kAfhPollIntervalUs = 5000000u; // 5 s low-frequency poll

struct AfhHealthSnapshot {
    bool supported = false;
    bool map_valid = false;
    bool afh_enabled = false;
    bool band_degraded = false;
    uint8_t active_channels = kAfhChannelCount;
    uint32_t sample_count = 0;
    uint32_t degraded_events = 0;
};

// Monitors the 79-channel Bluetooth Classic AFH map at low frequency outside
// critical audio/HID windows and detects 2.4 GHz band degradation.
class BtAfhMonitor {
public:
    void reset() noexcept;

    bool should_poll(
        uint64_t now_us,
        bool connected,
        bool critical_traffic_active
    ) const noexcept;

    void note_poll_issued(uint64_t now_us) noexcept;
    void note_unsupported() noexcept;
    void update_channel_map(
        bool afh_enabled,
        std::array<uint8_t, kAfhMapBytes> const &channel_map
    ) noexcept;

    AfhHealthSnapshot snapshot() const noexcept { return snapshot_; }

private:
    AfhHealthSnapshot snapshot_{};
    uint64_t last_poll_us_ = 0;
    bool poll_disabled_unsupported_ = false;
};

uint8_t count_afh_active_channels(std::array<uint8_t, kAfhMapBytes> const &channel_map) noexcept;

} // namespace ds5::bt
