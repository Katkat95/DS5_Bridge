#include <array>
#include <cassert>
#include <cstdint>

#include "firmware_identity_abi.h"

int main() {
    std::array<uint8_t, 64> payload{};
    ds5::firmware_abi::FirmwareIdentityAbi abi{};
    abi.fw_major = 1u;
    abi.fw_minor = 1u;
    abi.fw_patch = 0u;
    abi.protocol_major = 1u;
    abi.protocol_minor = 24u;
    abi.active_slot = ds5::firmware_abi::kSlotA;
    abi.rollback_flags = ds5::firmware_abi::kRollbackFlagPriorRollback |
                         ds5::firmware_abi::kRollbackFlagConfirmedThisBoot;
    abi.boot_attempts = 2u;

    ds5::firmware_abi::encode_status_identity_fields(abi, payload.data());

    assert(payload[4] == 1u);
    assert(payload[5] == 24u);
    assert(payload[24] == 1u);
    assert(payload[25] == 1u);
    assert(payload[26] == 0u);
    assert(payload[ds5::firmware_abi::kStatusActiveSlotOffset] == ds5::firmware_abi::kSlotA);
    assert(payload[ds5::firmware_abi::kStatusRollbackFlagsOffset] ==
           (ds5::firmware_abi::kRollbackFlagPriorRollback | ds5::firmware_abi::kRollbackFlagConfirmedThisBoot));
    assert(payload[ds5::firmware_abi::kStatusBootAttemptsOffset] == 2u);
    return 0;
}
