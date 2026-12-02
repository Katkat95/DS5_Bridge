#pragma once

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>

namespace ds5::intercore {

template <typename T, std::size_t CapacityPow2>
class LockFreeSpscRing {
    static_assert(CapacityPow2 >= 2u, "Capacity must be at least 2");
    static_assert((CapacityPow2 & (CapacityPow2 - 1u)) == 0u, "Capacity must be a power of 2");

public:
    bool try_push(const T &item) noexcept {
        const uint32_t w = write_idx_.load(std::memory_order_relaxed);
        const uint32_t next = (w + 1u) & kMask;
        if (next == read_idx_.load(std::memory_order_acquire)) {
            push_drops_.fetch_add(1u, std::memory_order_relaxed);
            return false;
        }
        buffer_[w] = item;
        write_idx_.store(next, std::memory_order_release);
        return true;
    }

    bool try_pop(T &out) noexcept {
        const uint32_t r = read_idx_.load(std::memory_order_relaxed);
        if (r == write_idx_.load(std::memory_order_acquire)) {
            return false;
        }
        out = buffer_[r];
        read_idx_.store((r + 1u) & kMask, std::memory_order_release);
        return true;
    }

    uint32_t size() const noexcept {
        const uint32_t w = write_idx_.load(std::memory_order_acquire);
        const uint32_t r = read_idx_.load(std::memory_order_acquire);
        return (w - r) & kMask;
    }

    uint32_t push_drops() const noexcept {
        return push_drops_.load(std::memory_order_relaxed);
    }

    void reset() noexcept {
        read_idx_.store(0u, std::memory_order_release);
        write_idx_.store(0u, std::memory_order_release);
        push_drops_.store(0u, std::memory_order_release);
    }

private:
    static constexpr uint32_t kMask = static_cast<uint32_t>(CapacityPow2 - 1u);

    alignas(4) std::array<T, CapacityPow2> buffer_{};
    std::atomic<uint32_t> write_idx_{0};
    std::atomic<uint32_t> read_idx_{0};
    std::atomic<uint32_t> push_drops_{0};
};

class BoundedWaitGuard {
public:
    template <typename Predicate>
    bool wait_until(Predicate &&ready_fn, uint32_t max_spins) noexcept {
        for (uint32_t i = 0u; i < max_spins; ++i) {
            if (ready_fn()) {
                return true;
            }
        }
        timeouts_.fetch_add(1u, std::memory_order_relaxed);
        return false;
    }

    uint32_t timeouts() const noexcept {
        return timeouts_.load(std::memory_order_relaxed);
    }

private:
    std::atomic<uint32_t> timeouts_{0};
};

} // namespace ds5::intercore
