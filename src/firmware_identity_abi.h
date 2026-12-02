#pragma once

#include <cstdint>

namespace ds5::firmware_abi {

constexpr uint8_t kStatusActiveSlotOffset = 53u;
constexpr uint8_t kStatusRollbackFlagsOffset = 54u;
constexpr uint8_t kStatusBootAttemptsOffset = 55u;

constexpr uint8_t kSlotUnpartitioned = 0u;
constexpr uint8_t kSlotA = 1u;
constexpr uint8_t kSlotB = 2u;

constexpr uint8_t kRollbackFlagPriorRollback = 0x01u;
constexpr uint8_t kRollbackFlagTrialActive = 0x02u;
constexpr uint8_t kRollbackFlagConfirmedThisBoot = 0x04u;

struct FirmwareIdentityAbi {
    uint8_t fw_major = 0;
    uint8_t fw_minor = 0;
    uint8_t fw_patch = 0;
    uint8_t protocol_major = 0;
    uint8_t protocol_minor = 0;
    uint8_t active_slot = kSlotUnpartitioned;
    uint8_t rollback_flags = 0;
    uint8_t boot_attempts = 0;
};

inline void encode_status_identity_fields(const FirmwareIdentityAbi &id, uint8_t *status_payload_64) {
    if (status_payload_64 == nullptr) {
        return;
    }
    status_payload_64[4] = id.protocol_major;
    status_payload_64[5] = id.protocol_minor;
    status_payload_64[24] = id.fw_major;
    status_payload_64[25] = id.fw_minor;
    status_payload_64[26] = id.fw_patch;
    status_payload_64[kStatusActiveSlotOffset] = id.active_slot;
    status_payload_64[kStatusRollbackFlagsOffset] = id.rollback_flags;
    status_payload_64[kStatusBootAttemptsOffset] = id.boot_attempts;
}

} // namespace ds5::firmware_abi
