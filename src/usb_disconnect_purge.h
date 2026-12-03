#pragma once

#include <cstdint>

namespace ds5::usb_purge {

enum class PurgeReason : uint8_t {
    PhysicalDisconnect = 0,
    HostReenumeration = 1,
    DescriptorReconnect = 2,
    UsbResume = 3,
};

struct PurgeCallbacks {
    void (*clear_input_queues)() = nullptr;
    void (*clear_audio_queues)() = nullptr;
    void (*close_pending_endpoints)() = nullptr;
    void (*reset_endpoint_recovery)() = nullptr;
    void (*sync_host_state)() = nullptr;
};

struct UsbDisconnectPurgeStats {
    uint32_t total_purges = 0;
    uint32_t input_queue_purges = 0;
    uint32_t audio_queue_purges = 0;
    uint32_t endpoint_closes = 0;
    uint32_t recovery_resets = 0;
    uint32_t host_state_syncs = 0;
    PurgeReason last_reason = PurgeReason::PhysicalDisconnect;
};

class UsbDisconnectPurgeTracker {
public:
    void reset() noexcept;
    void execute(PurgeReason reason, const PurgeCallbacks &callbacks) noexcept;

    const UsbDisconnectPurgeStats &stats() const noexcept {
        return stats_;
    }

private:
    UsbDisconnectPurgeStats stats_{};
};

} // namespace ds5::usb_purge
