#include "bt_link_key_purge.h"

namespace ds5::bt {

void BtLinkKeyPurgeState::on_stale_key_purged() noexcept {
    stale_key_purged_ = true;
    assisted_repairing_active_ = true;
    ++purge_count_;
}

void BtLinkKeyPurgeState::on_pairing_completed() noexcept {
    stale_key_purged_ = false;
    assisted_repairing_active_ = false;
}

void BtLinkKeyPurgeState::on_pairings_forgotten() noexcept {
    stale_key_purged_ = false;
    assisted_repairing_active_ = false;
}

} // namespace ds5::bt
