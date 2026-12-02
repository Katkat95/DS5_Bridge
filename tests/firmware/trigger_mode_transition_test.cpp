#include <cstdint>
#include <cstdio>
#include <cstring>

#include "trigger_mode_transition.h"

#define CHECK(condition)                                                                   \
    do {                                                                                   \
        if (!(condition)) {                                                                \
            std::fprintf(stderr, "trigger_mode_transition check failed at %d: %s\n",       \
                         __LINE__, #condition);                                            \
            return 1;                                                                      \
        }                                                                                  \
    } while (false)

int main() {
    using namespace ds5::trigger_transition;

    TriggerChannelSmoother smoother(15000u);
    uint8_t continuous[kTriggerEffectBlockSize]{0x01u, 30u, 200u, 0};
    uint8_t weapon[kTriggerEffectBlockSize]{0x02u, 40u, 140u, 6u, 0};
    uint8_t off[kTriggerEffectBlockSize]{0x00u};
    uint8_t out[kTriggerEffectBlockSize]{};

    CHECK(smoother.submit_target(continuous, 1000u, out));
    CHECK(std::memcmp(out, continuous, kTriggerEffectBlockSize) == 0);
    CHECK(!smoother.in_transition());

    uint8_t continuous2[kTriggerEffectBlockSize]{0x01u, 30u, 180u, 0};
    CHECK(smoother.submit_target(continuous2, 2000u, out));
    CHECK(std::memcmp(out, continuous2, kTriggerEffectBlockSize) == 0);
    CHECK(!smoother.in_transition());

    CHECK(!smoother.submit_target(weapon, 5000u, out));
    CHECK(smoother.in_transition());

    CHECK(!smoother.tick(16999u, out));
    CHECK(smoother.tick(17000u, out));
    CHECK(out[0] == 0x01u);
    CHECK(out[2] == 90u);
    CHECK(smoother.in_transition());

    CHECK(!smoother.tick(31999u, out));
    CHECK(smoother.tick(32000u, out));
    CHECK(out[0] == 0x02u);
    CHECK(out[3] == 3u);
    CHECK(smoother.in_transition());

    CHECK(smoother.tick(47000u, out));
    CHECK(std::memcmp(out, weapon, kTriggerEffectBlockSize) == 0);
    CHECK(!smoother.in_transition());

    CHECK(smoother.submit_target(off, 70000u, out));
    CHECK(out[0] == 0x02u);
    CHECK(out[3] == 3u);
    CHECK(smoother.in_transition());
    CHECK(smoother.tick(85000u, out));
    CHECK(out[0] == 0x00u);
    CHECK(!smoother.in_transition());

    DualTriggerTransitionSmoother dual(15000u);
    uint8_t payload[47]{};
    payload[kValidFlag0Offset] = kFlag0RightTriggerEffect | kFlag0LeftTriggerEffect;
    std::memcpy(payload + kRightTriggerOffset, continuous, kTriggerEffectBlockSize);
    std::memcpy(payload + kLeftTriggerOffset, weapon, kTriggerEffectBlockSize);
    dual.apply_to_common_payload(payload, sizeof(payload), 1000u);
    CHECK((payload[kValidFlag0Offset] & kFlag0RightTriggerEffect) != 0);
    CHECK((payload[kValidFlag0Offset] & kFlag0LeftTriggerEffect) != 0);

    std::memcpy(payload + kRightTriggerOffset, weapon, kTriggerEffectBlockSize);
    dual.apply_to_common_payload(payload, sizeof(payload), 2000u);
    CHECK((payload[kValidFlag0Offset] & kFlag0RightTriggerEffect) == 0);
    CHECK(dual.in_transition());

    uint8_t tick_payload[47]{};
    CHECK(dual.tick_common_payload(tick_payload, sizeof(tick_payload), 17000u));
    CHECK((tick_payload[kValidFlag0Offset] & kFlag0RightTriggerEffect) != 0);
    CHECK(tick_payload[kRightTriggerOffset] == 0x01u);

    // Task 094: noisy telemetry hysteresis & mode-chatter dwell protection.
    TriggerChannelSmoother noisy_guard(15000u);
    uint8_t base_force[kTriggerEffectBlockSize]{0x01u, 30u, 150u, 0};
    uint8_t jitter_plus2[kTriggerEffectBlockSize]{0x01u, 30u, 152u, 0};
    uint8_t jitter_minus1[kTriggerEffectBlockSize]{0x01u, 30u, 149u, 0};
    CHECK(noisy_guard.submit_target(base_force, 1000u, out));
    CHECK(!noisy_guard.submit_target(jitter_plus2, 2000u, out));
    CHECK(!noisy_guard.submit_target(jitter_minus1, 3000u, out));
    CHECK(noisy_guard.suppressed_oscillations() == 2u);

    // Rapid mode flip-flop within kModeChatterDwellUs (45 ms) is suppressed.
    CHECK(!noisy_guard.submit_target(weapon, 5000u, out));
    CHECK(noisy_guard.in_transition());
    CHECK(!noisy_guard.submit_target(base_force, 10000u, out));
    CHECK(noisy_guard.suppressed_oscillations() == 3u);

    std::printf("trigger_mode_transition_test passed\n");
    return 0;
}
