#include <cassert>
#include <cstdint>

#include "bt_reconnect_backoff.h"

using ds5::bt::BtReconnectBackoff;
using ds5::bt::kReconnectBackoffBaseUs;
using ds5::bt::kReconnectBackoffMaxUs;

int main() {
    BtReconnectBackoff backoff;
    assert(backoff.allow_attempt(1000u));

    // 1. Progressive exponential backoff: 250ms, 500ms, 1s, 2s, 4s, 8s (capped).
    assert(backoff.record_rejection(1000u) == kReconnectBackoffBaseUs);
    assert(!backoff.allow_attempt(1000u + kReconnectBackoffBaseUs - 1u));
    assert(backoff.stats().suppressed_attempts == 1u);
    assert(backoff.allow_attempt(1000u + kReconnectBackoffBaseUs));

    assert(backoff.record_rejection(300000u) == kReconnectBackoffBaseUs * 2u);
    assert(backoff.record_rejection(900000u) == kReconnectBackoffBaseUs * 4u);
    assert(backoff.record_rejection(2000000u) == kReconnectBackoffBaseUs * 8u);
    assert(backoff.record_rejection(5000000u) == kReconnectBackoffBaseUs * 16u);
    assert(backoff.record_rejection(10000000u) == kReconnectBackoffMaxUs);
    assert(backoff.record_rejection(20000000u) == kReconnectBackoffMaxUs);
    assert(backoff.stats().consecutive_rejections == 7u);

    // 2. Successful connection clears backoff immediately.
    backoff.record_success();
    assert(!backoff.stats().backoff_active);
    assert(backoff.stats().consecutive_rejections == 0u);
    assert(backoff.allow_attempt(20000001u));

    backoff.reset();
    assert(backoff.stats().total_rejections == 0u);
    assert(backoff.stats().suppressed_attempts == 0u);
    return 0;
}
