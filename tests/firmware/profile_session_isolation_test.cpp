#include <cstdint>
#include <cstdio>
#include <cstdlib>

#include "controller_output_state.h"
#include "dualsense_output.h"
#include "profile_session_isolation.h"

#define CHECK(cond)                                                             \
    do {                                                                        \
        if (!(cond)) {                                                          \
            std::fprintf(stderr, "CHECK failed at line %d: %s\n", __LINE__, #cond); \
            std::exit(1);                                                       \
        }                                                                       \
    } while (false)

namespace {

void test_profile_session_generation_and_scrub_triggering() {
    ds5::session::ProfileSessionIsolator isolator;
    const uint32_t initial_gen = isolator.session_generation();

    CHECK(isolator.begin_profile_session(101u));
    const uint32_t gen_101 = isolator.session_generation();
    CHECK(gen_101 != initial_gen);
    CHECK(isolator.active_profile_id() == 101u);
    CHECK(isolator.is_current_generation(gen_101));

    CHECK(!isolator.begin_profile_session(101u, false));
    CHECK(isolator.session_generation() == gen_101);

    CHECK(isolator.begin_profile_session(202u));
    const uint32_t gen_202 = isolator.session_generation();
    CHECK(gen_202 != gen_101);
    CHECK(!isolator.is_current_generation(gen_101));
    CHECK(isolator.is_current_generation(gen_202));

    CHECK(isolator.begin_profile_session(202u, true));
    CHECK(isolator.session_generation() != gen_202);

    isolator.reset();
    CHECK(isolator.active_profile_id() == 0u);
    CHECK(isolator.session_generation() == 1u);
}

void test_controller_output_state_profile_isolation() {
    controller_output_state_reset();

    uint8_t right_trigger[11]{0x21, 0xff, 0x01, 0x02};
    uint8_t left_trigger[11]{0x26, 0x80, 0x03, 0x04};
    controller_output_state_set_adaptive_trigger(
        right_trigger,
        true,
        left_trigger,
        true,
        0x55,
        true
    );
    controller_output_state_set_lightbar(255, 128, 64, 100);

    controller_output_state_isolate_profile_session();

    uint8_t snapshot[ds5::output::kAudioStateSnapshotSize]{};
    controller_output_state_copy_audio_snapshot(snapshot, false);
    CHECK(snapshot[2] == 0);
    CHECK(snapshot[3] == 0);
    CHECK(snapshot[10] == 0);
    CHECK(snapshot[21] == 0);
    CHECK((snapshot[1] & 0x04u) == 0u);
    CHECK(snapshot[44] == 0);
    CHECK(snapshot[45] == 0);
    CHECK(snapshot[46] == 0);
}

} // namespace

int main() {
    test_profile_session_generation_and_scrub_triggering();
    test_controller_output_state_profile_isolation();
    return 0;
}
