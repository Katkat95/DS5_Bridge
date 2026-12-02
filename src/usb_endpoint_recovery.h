#pragma once

#include <cstdint>

namespace ds5::usb_recovery {

constexpr uint32_t kMaxEndpointSlots = 32u;
constexpr uint8_t kRepeatedStallThreshold = 3u;
constexpr uint8_t kRepeatedBabbleThreshold = 2u;
constexpr uint8_t kMaxEndpointClearsBeforeReset = 3u;

enum class RecoveryAction : uint8_t {
    None = 0,
    ClearStall = 1,
    ResetEndpoint = 2,
    SilentBusRecovery = 3,
};

enum class RecoveryReason : uint8_t {
    None = 0,
    RepeatedStall = 1,
    BabbleOrBusError = 2,
};

struct EndpointRecoveryState {
    uint8_t consecutive_stalls = 0;
    uint8_t consecutive_babbles = 0;
    uint8_t clears_since_success = 0;
};

struct UsbEndpointRecoveryStats {
    uint32_t total_stalls = 0;
    uint32_t total_babbles = 0;
    uint32_t total_clear_stalls = 0;
    uint32_t total_endpoint_resets = 0;
    uint32_t total_bus_recoveries = 0;
    uint8_t last_ep_addr = 0;
    RecoveryReason last_reason = RecoveryReason::None;
    RecoveryAction last_action = RecoveryAction::None;
};

class UsbEndpointRecovery {
public:
    void reset() noexcept;

    void record_success(uint8_t ep_addr) noexcept;
    RecoveryAction record_stall(uint8_t ep_addr) noexcept;
    RecoveryAction record_babble(uint8_t ep_addr) noexcept;

    const UsbEndpointRecoveryStats &stats() const noexcept {
        return stats_;
    }

private:
    static uint8_t slot_index(uint8_t ep_addr) noexcept;

    EndpointRecoveryState endpoints_[kMaxEndpointSlots]{};
    uint8_t bus_babble_streak_ = 0;
    UsbEndpointRecoveryStats stats_{};
};

} // namespace ds5::usb_recovery
