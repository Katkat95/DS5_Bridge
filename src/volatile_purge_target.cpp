#include "volatile_purge_target.h"

#include "bt.h"
#if ENABLE_COMPANION
#include "companion.h"
#endif

namespace ds5::volatile_purge {
namespace {

bool target_purge_bt_volatile_keys(void *, bool full_reset) {
    bt_purge_volatile_link_keys(full_reset);
    return true;
}

bool target_purge_auth_secrets(void *, bool full_reset) {
#if ENABLE_COMPANION
    companion_purge_volatile_secrets(full_reset);
#else
    (void)full_reset;
#endif
    return true;
}

} // namespace

PurgeReport run_target_volatile_purge(PurgeReason reason) {
    const PurgePorts ports{
        .context = nullptr,
        .purge_bt_volatile_keys = target_purge_bt_volatile_keys,
        .purge_auth_secrets = target_purge_auth_secrets,
        .purge_wol_secrets = nullptr,
    };
    return execute_volatile_purge(reason, ports);
}

} // namespace ds5::volatile_purge
