#include <cassert>

#include "runtime_heap_lock.h"

using ds5::heap_lock::HeapLockStats;
using ds5::heap_lock::is_runtime_heap_locked;
using ds5::heap_lock::lock_runtime_heap;
using ds5::heap_lock::record_allocation_attempt;
using ds5::heap_lock::reset_runtime_heap_lock_for_test;
using ds5::heap_lock::runtime_heap_lock_stats;

int main() {
    reset_runtime_heap_lock_for_test();
    assert(!is_runtime_heap_locked());

    assert(record_allocation_attempt(1024u));
    assert(record_allocation_attempt(512u));

    lock_runtime_heap();
    assert(is_runtime_heap_locked());
    assert(!record_allocation_attempt(64u));
    assert(!record_allocation_attempt(128u));

    const HeapLockStats stats = runtime_heap_lock_stats();
    assert(stats.locked);
    assert(stats.startup_allocations == 2u);
    assert(stats.blocked_allocations == 2u);
    return 0;
}
