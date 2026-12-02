#include <cassert>
#include <cstdint>

#include "usb_disconnect_purge.h"

using ds5::usb_purge::PurgeCallbacks;
using ds5::usb_purge::PurgeReason;
using ds5::usb_purge::UsbDisconnectPurgeTracker;

namespace {

int g_input_clears = 0;
int g_audio_clears = 0;
int g_ep_closes = 0;
int g_recovery_resets = 0;
int g_sequence[4]{};
int g_seq_idx = 0;

void reset_mock() {
    g_input_clears = 0;
    g_audio_clears = 0;
    g_ep_closes = 0;
    g_recovery_resets = 0;
    g_seq_idx = 0;
}

void mock_clear_input() {
    ++g_input_clears;
    g_sequence[g_seq_idx++] = 1;
}

void mock_clear_audio() {
    ++g_audio_clears;
    g_sequence[g_seq_idx++] = 2;
}

void mock_close_endpoints() {
    ++g_ep_closes;
    g_sequence[g_seq_idx++] = 3;
}

void mock_reset_recovery() {
    ++g_recovery_resets;
    g_sequence[g_seq_idx++] = 4;
}

} // namespace

int main() {
    UsbDisconnectPurgeTracker tracker;

    const PurgeCallbacks full_cb{
        mock_clear_input,
        mock_clear_audio,
        mock_close_endpoints,
        mock_reset_recovery,
    };

    reset_mock();
    tracker.execute(PurgeReason::PhysicalDisconnect, full_cb);
    assert(g_input_clears == 1);
    assert(g_audio_clears == 1);
    assert(g_ep_closes == 1);
    assert(g_recovery_resets == 1);
    assert(g_sequence[0] == 1 && g_sequence[1] == 2 && g_sequence[2] == 3 && g_sequence[3] == 4);
    assert(tracker.stats().total_purges == 1u);
    assert(tracker.stats().last_reason == PurgeReason::PhysicalDisconnect);

    reset_mock();
    tracker.execute(PurgeReason::HostReenumeration, full_cb);
    assert(tracker.stats().total_purges == 2u);
    assert(tracker.stats().input_queue_purges == 2u);
    assert(tracker.stats().audio_queue_purges == 2u);
    assert(tracker.stats().endpoint_closes == 2u);
    assert(tracker.stats().recovery_resets == 2u);
    assert(tracker.stats().last_reason == PurgeReason::HostReenumeration);

    const PurgeCallbacks partial_cb{mock_clear_input, nullptr, nullptr, nullptr};
    reset_mock();
    tracker.execute(PurgeReason::DescriptorReconnect, partial_cb);
    assert(g_input_clears == 1);
    assert(g_audio_clears == 0);
    assert(tracker.stats().total_purges == 3u);
    assert(tracker.stats().input_queue_purges == 3u);
    assert(tracker.stats().audio_queue_purges == 2u);

    tracker.reset();
    assert(tracker.stats().total_purges == 0u);

    return 0;
}
