#include "usb_disconnect_purge.h"

namespace ds5::usb_purge {

void UsbDisconnectPurgeTracker::reset() noexcept {
    stats_ = UsbDisconnectPurgeStats{};
}

void UsbDisconnectPurgeTracker::execute(PurgeReason reason, const PurgeCallbacks &callbacks) noexcept {
    ++stats_.total_purges;
    stats_.last_reason = reason;

    if (callbacks.clear_input_queues != nullptr) {
        callbacks.clear_input_queues();
        ++stats_.input_queue_purges;
    }
    if (callbacks.clear_audio_queues != nullptr) {
        callbacks.clear_audio_queues();
        ++stats_.audio_queue_purges;
    }
    if (callbacks.close_pending_endpoints != nullptr) {
        callbacks.close_pending_endpoints();
        ++stats_.endpoint_closes;
    }
    if (callbacks.reset_endpoint_recovery != nullptr) {
        callbacks.reset_endpoint_recovery();
        ++stats_.recovery_resets;
    }
    if (callbacks.sync_host_state != nullptr) {
        callbacks.sync_host_state();
        ++stats_.host_state_syncs;
    }
}

} // namespace ds5::usb_purge
