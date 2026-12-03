#pragma once

#include <cstdint>

namespace ds5::bt {

// Tracks stale Bluetooth link-key purges (AUTHENTICATION_PIN_OR_KEY_MISSING)
// so the Companion can surface an explicit notification and guide assisted
// re-pairing until a fresh link key is persisted or pairings are cleared.
class BtLinkKeyPurgeState {
public:
    void on_stale_key_purged() noexcept;
    void on_pairing_completed() noexcept;
    void on_pairings_forgotten() noexcept;

    bool stale_key_purged() const noexcept { return stale_key_purged_; }
    bool assisted_repairing_active() const noexcept { return assisted_repairing_active_; }
    uint32_t purge_count() const noexcept { return purge_count_; }

private:
    bool stale_key_purged_ = false;
    bool assisted_repairing_active_ = false;
    uint32_t purge_count_ = 0;
};

} // namespace ds5::bt
