#pragma once

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <type_traits>

#include "hardware/sync.h"
#include "pico/critical_section.h"
#include "pico/platform.h"

// The Pico SDK queue reserves element_count + 1 heap elements to distinguish
// full from empty. Audio elements are large enough that those hidden slots cost
// more than 5 KiB. This ring tracks its count explicitly, so Capacity is both
// the usable and physical element count.
//
// Producers also remove the oldest element when full. A shared striped Pico
// spinlock preserves that cross-core behavior without consuming one of the
// scarce dynamically claimable spinlocks. All mutations and reads of storage_
// and indices stay serialized under critical_section_; level()/empty()/full()
// perform a lock-free atomic acquire read of count_ for advisory checks only.
template <typename T, std::size_t Capacity>
class ExactAudioQueue {
    static_assert(Capacity > 0);
    static_assert(Capacity <= UINT16_MAX);
    static_assert(std::is_trivially_copyable_v<T>);
    static_assert(std::atomic<uint16_t>::is_always_lock_free);

public:
    void init() {
        critical_section_init_with_lock_num(
            &critical_section_,
            next_striped_spin_lock_num()
        );
        read_index_ = 0;
        write_index_ = 0;
        count_.store(0, std::memory_order_relaxed);
    }

    __force_inline bool try_add(T const *element) {
        if (element == nullptr) {
            return false;
        }

        critical_section_enter_blocking(&critical_section_);
        const uint16_t count = count_.load(std::memory_order_relaxed);
        if (count == Capacity) {
            critical_section_exit(&critical_section_);
            return false;
        }
        std::memcpy(&storage_[write_index_], element, sizeof(T));
        write_index_ = next_index(write_index_);
        count_.store(static_cast<uint16_t>(count + 1u), std::memory_order_release);
        critical_section_exit(&critical_section_);
        return true;
    }

    __force_inline bool push_overwrite(T const *element, bool *dropped_oldest = nullptr) {
        if (dropped_oldest != nullptr) {
            *dropped_oldest = false;
        }
        if (element == nullptr) {
            return false;
        }

        critical_section_enter_blocking(&critical_section_);
        uint16_t count = count_.load(std::memory_order_relaxed);
        if (count == Capacity) {
            read_index_ = next_index(read_index_);
            count--;
            if (dropped_oldest != nullptr) {
                *dropped_oldest = true;
            }
        }
        std::memcpy(&storage_[write_index_], element, sizeof(T));
        write_index_ = next_index(write_index_);
        count_.store(static_cast<uint16_t>(count + 1u), std::memory_order_release);
        critical_section_exit(&critical_section_);
        return true;
    }

    template <typename Predicate>
    __force_inline bool push_overwrite_if(
        T const *element,
        Predicate &&should_push,
        bool *dropped_oldest = nullptr
    ) {
        if (dropped_oldest != nullptr) {
            *dropped_oldest = false;
        }
        if (element == nullptr) {
            return false;
        }

        critical_section_enter_blocking(&critical_section_);
        if (!should_push()) {
            critical_section_exit(&critical_section_);
            return false;
        }
        uint16_t count = count_.load(std::memory_order_relaxed);
        if (count == Capacity) {
            read_index_ = next_index(read_index_);
            count--;
            if (dropped_oldest != nullptr) {
                *dropped_oldest = true;
            }
        }
        std::memcpy(&storage_[write_index_], element, sizeof(T));
        write_index_ = next_index(write_index_);
        count_.store(static_cast<uint16_t>(count + 1u), std::memory_order_release);
        critical_section_exit(&critical_section_);
        return true;
    }

    __force_inline bool try_remove(T *element) {
        critical_section_enter_blocking(&critical_section_);
        const uint16_t count = count_.load(std::memory_order_relaxed);
        if (count == 0) {
            critical_section_exit(&critical_section_);
            return false;
        }
        if (element != nullptr) {
            std::memcpy(element, &storage_[read_index_], sizeof(T));
        }
        read_index_ = next_index(read_index_);
        count_.store(static_cast<uint16_t>(count - 1u), std::memory_order_release);
        critical_section_exit(&critical_section_);
        return true;
    }

    __force_inline uint16_t level() const {
        return count_.load(std::memory_order_acquire);
    }

    __force_inline bool empty() const {
        return level() == 0;
    }

    __force_inline bool full() const {
        return level() == Capacity;
    }

    __force_inline void clear() {
        critical_section_enter_blocking(&critical_section_);
        read_index_ = 0;
        write_index_ = 0;
        count_.store(0, std::memory_order_release);
        critical_section_exit(&critical_section_);
    }

private:
    static constexpr uint16_t next_index(uint16_t index) {
        index++;
        return index == Capacity ? 0 : index;
    }

    T storage_[Capacity]{};
    critical_section_t critical_section_{};
    uint16_t read_index_ = 0;
    uint16_t write_index_ = 0;
    std::atomic<uint16_t> count_{0};
};

template <typename T, std::size_t Capacity>
__force_inline bool queue_try_add(
    ExactAudioQueue<T, Capacity> *queue,
    T const *element
) {
    return queue->try_add(element);
}

template <typename T, std::size_t Capacity>
__force_inline bool queue_push_overwrite(
    ExactAudioQueue<T, Capacity> *queue,
    T const *element,
    bool *dropped_oldest = nullptr
) {
    return queue->push_overwrite(element, dropped_oldest);
}

template <typename T, std::size_t Capacity, typename Predicate>
__force_inline bool queue_push_overwrite_if(
    ExactAudioQueue<T, Capacity> *queue,
    T const *element,
    Predicate &&should_push,
    bool *dropped_oldest = nullptr
) {
    return queue->push_overwrite_if(element, should_push, dropped_oldest);
}

template <typename T, std::size_t Capacity>
__force_inline bool queue_try_remove(
    ExactAudioQueue<T, Capacity> *queue,
    T *element
) {
    return queue->try_remove(element);
}

template <typename T, std::size_t Capacity>
__force_inline uint16_t queue_get_level(ExactAudioQueue<T, Capacity> *queue) {
    return queue->level();
}

template <typename T, std::size_t Capacity>
__force_inline bool queue_is_empty(ExactAudioQueue<T, Capacity> *queue) {
    return queue->empty();
}

template <typename T, std::size_t Capacity>
__force_inline bool queue_is_full(ExactAudioQueue<T, Capacity> *queue) {
    return queue->full();
}
