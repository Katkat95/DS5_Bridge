#include <array>
#include <cassert>
#include <cstdint>

#include "bt_l2cap_watchdog.h"

using ds5::bt::BtL2capWatchdog;
using ds5::bt::FragmentAppendResult;
using ds5::bt::kL2capFragmentTimeoutUs;
using ds5::bt::kL2capStallTimeoutUs;

int main() {
    BtL2capWatchdog watchdog;

    // 1. Stalled interrupt and control L2CAP channels are detected and recovered.
    watchdog.note_interrupt_send_requested(1000u);
    assert(!watchdog.check_interrupt_stall(1000u + kL2capStallTimeoutUs - 1u));
    assert(watchdog.check_interrupt_stall(1000u + kL2capStallTimeoutUs));
    assert(watchdog.stats().interrupt_stall_recoveries == 1u);

    watchdog.note_control_send_requested(2000u);
    watchdog.note_control_can_send_now();
    assert(!watchdog.check_control_stall(2000u + kL2capStallTimeoutUs + 1000u));
    watchdog.note_control_send_requested(3000u);
    assert(watchdog.check_control_stall(3000u + kL2capStallTimeoutUs));
    assert(watchdog.stats().control_stall_recoveries == 1u);

    // 2. Fragmented frame reassembly completes cleanly when all fragments arrive in time.
    const std::array<uint8_t, 4> frag1{0xA1u, 0x31u, 0x11u, 0x22u};
    const std::array<uint8_t, 4> frag2{0x33u, 0x44u, 0x55u, 0x66u};
    assert(watchdog.append_fragment(frag1.data(), 4u, 8u, 10000u) == FragmentAppendResult::Incomplete);
    assert(watchdog.reassembly_active());
    assert(!watchdog.purge_incomplete_if_expired(10000u + kL2capFragmentTimeoutUs - 1u));
    assert(watchdog.append_fragment(frag2.data(), 4u, 8u, 20000u) == FragmentAppendResult::Complete);
    assert(!watchdog.reassembly_active());
    assert(watchdog.reassembly_len() == 8u);
    assert(watchdog.reassembly_data()[0] == 0xA1u && watchdog.reassembly_data()[7] == 0x66u);

    // 3. Incomplete fragmented frame is purged after timeout.
    assert(watchdog.append_fragment(frag1.data(), 4u, 16u, 50000u) == FragmentAppendResult::Incomplete);
    assert(watchdog.purge_incomplete_if_expired(50000u + kL2capFragmentTimeoutUs));
    assert(!watchdog.reassembly_active());
    assert(watchdog.reassembly_len() == 0u);
    assert(watchdog.reassembly_data()[0] == 0u);
    assert(watchdog.stats().incomplete_fragment_purges == 1u);

    // 4. Oversized/mismatched fragment triggers overflow purge.
    assert(watchdog.append_fragment(frag1.data(), 4u, 8u, 70000u) == FragmentAppendResult::Incomplete);
    assert(watchdog.append_fragment(frag2.data(), 4u, 12u, 71000u) == FragmentAppendResult::OverflowPurged);
    assert(!watchdog.reassembly_active());
    assert(watchdog.stats().overflow_fragment_purges == 1u);

    watchdog.reset();
    assert(watchdog.stats().interrupt_stall_recoveries == 0u);
    return 0;
}
