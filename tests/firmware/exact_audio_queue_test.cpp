#include <atomic>
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <iostream>

#include "audio_exact_queue.h"

namespace {

struct TestFrame {
    uint32_t seq;
    uint8_t bytes[4];
};

static_assert(std::atomic<uint16_t>::is_always_lock_free);
static_assert(sizeof(std::atomic<uint16_t>) == sizeof(uint16_t));
static_assert(alignof(std::atomic<uint16_t>) == alignof(uint16_t));

// ExactAudioQueue must store exactly Capacity elements (no hidden +1 slot).
static_assert(
    sizeof(ExactAudioQueue<TestFrame, 4>) ==
    sizeof(ExactAudioQueue<TestFrame, 3>) + sizeof(TestFrame)
);

void test_capacity_and_fifo_order() {
    ExactAudioQueue<TestFrame, 3> q;
    q.init();
    assert(q.empty());
    assert(!q.full());
    assert(q.level() == 0);

    TestFrame a{1, {10, 11, 12, 13}};
    TestFrame b{2, {20, 21, 22, 23}};
    TestFrame c{3, {30, 31, 32, 33}};
    TestFrame d{4, {40, 41, 42, 43}};

    assert(queue_try_add(&q, &a));
    assert(queue_try_add(&q, &b));
    assert(queue_try_add(&q, &c));
    assert(q.full());
    assert(q.level() == 3);
    assert(!queue_try_add(&q, &d));
    assert(q.level() == 3);

    TestFrame out{};
    assert(queue_try_remove(&q, &out));
    assert(out.seq == 1 && out.bytes[0] == 10);
    assert(queue_try_remove(&q, &out));
    assert(out.seq == 2 && out.bytes[0] == 20);
    assert(queue_try_remove(&q, &out));
    assert(out.seq == 3 && out.bytes[0] == 30);
    assert(q.empty());
    assert(!queue_try_remove(&q, &out));
}

void test_push_overwrite_drops_oldest() {
    ExactAudioQueue<TestFrame, 3> q;
    q.init();

    bool dropped = true;
    for (uint32_t i = 1; i <= 3; ++i) {
        TestFrame f{i, {static_cast<uint8_t>(i), 0, 0, 0}};
        assert(queue_push_overwrite(&q, &f, &dropped));
        assert(!dropped);
    }
    assert(q.full());

    TestFrame f4{4, {4, 0, 0, 0}};
    assert(queue_push_overwrite(&q, &f4, &dropped));
    assert(dropped);
    assert(q.level() == 3);

    TestFrame out{};
    assert(queue_try_remove(&q, &out) && out.seq == 2);
    assert(queue_try_remove(&q, &out) && out.seq == 3);
    assert(queue_try_remove(&q, &out) && out.seq == 4);
    assert(q.empty());
}

void test_push_overwrite_if_guards_predicate() {
    ExactAudioQueue<TestFrame, 2> q;
    q.init();

    TestFrame f1{1, {1, 0, 0, 0}};
    TestFrame f2{2, {2, 0, 0, 0}};
    TestFrame f3{3, {3, 0, 0, 0}};
    assert(queue_push_overwrite(&q, &f1));
    assert(queue_push_overwrite(&q, &f2));

    bool dropped = true;
    // Predicate false: must reject without dropping f1 or altering level.
    assert(!queue_push_overwrite_if(&q, &f3, []() { return false; }, &dropped));
    assert(!dropped);
    assert(q.level() == 2);

    // Predicate true: must overwrite f1 with f3.
    assert(queue_push_overwrite_if(&q, &f3, []() { return true; }, &dropped));
    assert(dropped);
    assert(q.level() == 2);

    TestFrame out{};
    assert(queue_try_remove(&q, &out) && out.seq == 2);
    assert(queue_try_remove(&q, &out) && out.seq == 3);
    assert(q.empty());

    q.clear();
    assert(q.empty());
    assert(q.level() == 0);
}

} // namespace

int main() {
    test_capacity_and_fifo_order();
    test_push_overwrite_drops_oldest();
    test_push_overwrite_if_guards_predicate();
    std::cout << "exact_audio_queue_test passed\n";
    return 0;
}
