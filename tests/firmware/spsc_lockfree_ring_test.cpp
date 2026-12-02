#include <cassert>
#include <cstdint>

#include "spsc_lockfree_ring.h"

using ds5::intercore::BoundedWaitGuard;
using ds5::intercore::LockFreeSpscRing;

int main() {
    LockFreeSpscRing<uint32_t, 4> ring;
    // Usable capacity in 4-slot ring is 3 elements.
    assert(ring.try_push(10u));
    assert(ring.try_push(20u));
    assert(ring.try_push(30u));
    assert(!ring.try_push(40u));
    assert(ring.push_drops() == 1u);
    assert(ring.size() == 3u);

    uint32_t val = 0u;
    assert(ring.try_pop(val) && val == 10u);
    assert(ring.try_pop(val) && val == 20u);
    assert(ring.try_pop(val) && val == 30u);
    assert(!ring.try_pop(val));
    assert(ring.size() == 0u);

    BoundedWaitGuard guard;
    uint32_t polls = 0u;
    assert(guard.wait_until([&]() { return ++polls >= 3u; }, 10u));
    assert(guard.timeouts() == 0u);

    assert(!guard.wait_until([]() { return false; }, 5u));
    assert(guard.timeouts() == 1u);
    return 0;
}
