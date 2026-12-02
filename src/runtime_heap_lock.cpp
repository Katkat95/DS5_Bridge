#include "runtime_heap_lock.h"

#if defined(LIB_PICO_PLATFORM)
#include "pico/platform/panic.h"
#endif

namespace ds5::heap_lock {
namespace {

std::atomic<bool> g_heap_locked{false};
std::atomic<uint32_t> g_startup_allocs{0};
std::atomic<uint32_t> g_blocked_allocs{0};

} // namespace

void lock_runtime_heap() {
    g_heap_locked.store(true, std::memory_order_release);
}

bool is_runtime_heap_locked() {
    return g_heap_locked.load(std::memory_order_acquire);
}

bool record_allocation_attempt(size_t bytes) {
    (void)bytes;
    if (g_heap_locked.load(std::memory_order_acquire)) {
        g_blocked_allocs.fetch_add(1u, std::memory_order_relaxed);
        return false;
    }
    g_startup_allocs.fetch_add(1u, std::memory_order_relaxed);
    return true;
}

HeapLockStats runtime_heap_lock_stats() {
    HeapLockStats s{};
    s.locked = g_heap_locked.load(std::memory_order_acquire);
    s.startup_allocations = g_startup_allocs.load(std::memory_order_relaxed);
    s.blocked_allocations = g_blocked_allocs.load(std::memory_order_relaxed);
    return s;
}

void reset_runtime_heap_lock_for_test() {
    g_heap_locked.store(false, std::memory_order_release);
    g_startup_allocs.store(0u, std::memory_order_relaxed);
    g_blocked_allocs.store(0u, std::memory_order_relaxed);
}

} // namespace ds5::heap_lock

#if defined(LIB_PICO_PLATFORM)
extern "C" {
void *__real__sbrk(ptrdiff_t incr);

void *__wrap__sbrk(ptrdiff_t incr) {
    if (incr > 0 && !ds5::heap_lock::record_allocation_attempt(static_cast<size_t>(incr))) {
        panic("Dynamic heap growth forbidden after system init");
    }
    return __real__sbrk(incr);
}
}
#endif
