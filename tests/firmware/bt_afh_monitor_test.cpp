#include <array>
#include <cassert>
#include <cstdint>

#include "bt_afh_monitor.h"

using ds5::bt::BtAfhMonitor;
using ds5::bt::count_afh_active_channels;
using ds5::bt::kAfhChannelCount;
using ds5::bt::kAfhMapBytes;
using ds5::bt::kAfhPollIntervalUs;

int main() {
    // 1. Channel counting across 79 BT Classic channels (bit 79 in byte 9 is reserved).
    std::array<uint8_t, kAfhMapBytes> all_good{};
    all_good.fill(0xFFu);
    assert(count_afh_active_channels(all_good) == kAfhChannelCount);

    std::array<uint8_t, kAfhMapBytes> degraded_map{};
    degraded_map[0] = 0xFFu; // 8 channels
    degraded_map[1] = 0xFFu; // 16 channels
    degraded_map[2] = 0x0Fu; // 20 channels (< 30 threshold)
    assert(count_afh_active_channels(degraded_map) == 20u);

    // 2. Low-frequency polling gated by connection, critical traffic, and 5s interval.
    BtAfhMonitor monitor;
    assert(!monitor.should_poll(1000u, false, false));
    assert(!monitor.should_poll(1000u, true, true));
    assert(monitor.should_poll(1000u, true, false));
    monitor.note_poll_issued(1000u);
    assert(!monitor.should_poll(1000u + kAfhPollIntervalUs - 1u, true, false));
    assert(monitor.should_poll(1000u + kAfhPollIntervalUs, true, false));

    // 3. Healthy vs degraded 2.4 GHz band transitions.
    monitor.update_channel_map(true, all_good);
    auto snap = monitor.snapshot();
    assert(snap.supported && snap.map_valid && snap.afh_enabled);
    assert(!snap.band_degraded);
    assert(snap.active_channels == 79u);
    assert(snap.degraded_events == 0u);

    monitor.update_channel_map(true, degraded_map);
    snap = monitor.snapshot();
    assert(snap.band_degraded);
    assert(snap.active_channels == 20u);
    assert(snap.degraded_events == 1u);

    // 4. Unsupported controller disables further polling cleanly.
    monitor.note_unsupported();
    snap = monitor.snapshot();
    assert(!snap.supported && !snap.map_valid && !snap.band_degraded);
    assert(!monitor.should_poll(1000u + 10u * kAfhPollIntervalUs, true, false));

    monitor.reset();
    assert(monitor.snapshot().sample_count == 0u);
    return 0;
}
