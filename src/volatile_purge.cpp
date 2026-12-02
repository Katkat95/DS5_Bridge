#include "volatile_purge.h"

#include <atomic>

namespace ds5::volatile_purge {

void secure_zero(void *data, size_t length) {
    if (data == nullptr || length == 0u) {
        return;
    }
    auto *ptr = static_cast<volatile uint8_t *>(data);
    while (length-- > 0u) {
        *ptr++ = 0u;
    }
    std::atomic_signal_fence(std::memory_order_seq_cst);
}

bool is_full_reset_reason(PurgeReason reason) {
    return reason != PurgeReason::UsbSuspend;
}

PurgeReport execute_volatile_purge(PurgeReason reason, const PurgePorts &ports) {
    PurgeReport report{};
    report.reason = reason;
    const bool full_reset = is_full_reset_reason(reason);
    uint8_t expected_steps = 0u;

    if (ports.purge_bt_volatile_keys != nullptr) {
        ++expected_steps;
        report.bt_volatile_keys_purged = ports.purge_bt_volatile_keys(ports.context, full_reset);
        if (report.bt_volatile_keys_purged) {
            ++report.completed_steps;
        }
    }
    if (ports.purge_auth_secrets != nullptr) {
        ++expected_steps;
        report.auth_secrets_purged = ports.purge_auth_secrets(ports.context, full_reset);
        if (report.auth_secrets_purged) {
            ++report.completed_steps;
        }
    }
    if (ports.purge_wol_secrets != nullptr) {
        ++expected_steps;
        report.wol_secrets_purged = ports.purge_wol_secrets(ports.context, full_reset);
        if (report.wol_secrets_purged) {
            ++report.completed_steps;
        }
    }

    report.all_succeeded = (expected_steps > 0u) && (report.completed_steps == expected_steps);
    return report;
}

} // namespace ds5::volatile_purge
