#include <cassert>

#include "bt_link_key_purge.h"

using ds5::bt::BtLinkKeyPurgeState;

int main() {
    BtLinkKeyPurgeState state;
    assert(!state.stale_key_purged());
    assert(!state.assisted_repairing_active());
    assert(state.purge_count() == 0u);

    // Purging an obsolete key sets both notification and assisted re-pairing flags.
    state.on_stale_key_purged();
    assert(state.stale_key_purged());
    assert(state.assisted_repairing_active());
    assert(state.purge_count() == 1u);

    // Completing pairing clears the flags while retaining cumulative purge count.
    state.on_pairing_completed();
    assert(!state.stale_key_purged());
    assert(!state.assisted_repairing_active());
    assert(state.purge_count() == 1u);

    // Explicit forget-pairings also clears active notification/assisted state.
    state.on_stale_key_purged();
    assert(state.stale_key_purged());
    assert(state.assisted_repairing_active());
    assert(state.purge_count() == 2u);

    state.on_pairings_forgotten();
    assert(!state.stale_key_purged());
    assert(!state.assisted_repairing_active());
    assert(state.purge_count() == 2u);
    return 0;
}
