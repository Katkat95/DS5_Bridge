#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::volatile_purge {

enum class PurgeReason : uint8_t {
    UsbSuspend = 1,
    SoftwareReset = 2,
    BootloaderReboot = 3,
    RollbackReboot = 4,
};

struct PurgePorts {
    void *context = nullptr;
    bool (*purge_bt_volatile_keys)(void *context, bool full_reset) = nullptr;
    bool (*purge_auth_secrets)(void *context, bool full_reset) = nullptr;
    bool (*purge_wol_secrets)(void *context, bool full_reset) = nullptr;
};

struct PurgeReport {
    PurgeReason reason = PurgeReason::SoftwareReset;
    bool bt_volatile_keys_purged = false;
    bool auth_secrets_purged = false;
    bool wol_secrets_purged = false;
    uint8_t completed_steps = 0;
    bool all_succeeded = false;
};

void secure_zero(void *data, size_t length);
bool is_full_reset_reason(PurgeReason reason);
PurgeReport execute_volatile_purge(PurgeReason reason, const PurgePorts &ports);

} // namespace ds5::volatile_purge
