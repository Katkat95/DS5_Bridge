#pragma once

#include <atomic>
#include <cstddef>
#include <cstdint>

namespace ds5::heap_lock {

struct HeapLockStats {
    bool locked = false;
    uint32_t startup_allocations = 0;
    uint32_t blocked_allocations = 0;
};

void lock_runtime_heap();
bool is_runtime_heap_locked();
bool record_allocation_attempt(size_t bytes);
HeapLockStats runtime_heap_lock_stats();
void reset_runtime_heap_lock_for_test();

} // namespace ds5::heap_lock
