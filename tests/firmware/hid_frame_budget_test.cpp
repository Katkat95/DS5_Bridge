#include <cstdint>
#include <cstdio>

#include "hid_frame_budget.h"

#define CHECK(condition)                                                                   \
    do {                                                                                   \
        if (!(condition)) {                                                                \
            std::fprintf(stderr, "hid_frame_budget check failed at %d: %s\n",              \
                         __LINE__, #condition);                                            \
            return 1;                                                                      \
        }                                                                                  \
    } while (false)

int main() {
    using namespace ds5::hid_budget;

    HidFrameBudgetMonitor monitor;
    CHECK(!monitor.snapshot().overrun_alert);
    CHECK(monitor.snapshot().frame_count == 0u);

    // Within standard 250 us budget (including 32-bit wraparound).
    CHECK(!monitor.record_frame_timestamps(0xFFFFFFE0u, 0x00000040u, false)); // 96 us
    auto snap = monitor.snapshot();
    CHECK(snap.frame_count == 1u);
    CHECK(snap.last_duration_us == 96u);
    CHECK(snap.max_duration_us == 96u);
    CHECK(snap.overrun_count == 0u);
    CHECK(!snap.overrun_alert);

    // Exceeds standard 250 us budget -> telemetry alert raised.
    CHECK(monitor.record_frame_duration(260u, false));
    snap = monitor.snapshot();
    CHECK(snap.overrun_count == 1u);
    CHECK(snap.overrun_alert);
    CHECK(snap.max_duration_us == 260u);

    // Competitive fast-path has tighter 80 us budget.
    monitor.reset();
    CHECK(!monitor.record_frame_duration(75u, true));
    CHECK(!monitor.snapshot().overrun_alert);
    CHECK(monitor.record_frame_duration(95u, true));
    snap = monitor.snapshot();
    CHECK(snap.budget_us == kCompetitiveFastPathBudgetUs);
    CHECK(snap.overrun_count == 1u);
    CHECK(snap.overrun_alert);

    std::printf("hid_frame_budget_test passed\n");
    return 0;
}
