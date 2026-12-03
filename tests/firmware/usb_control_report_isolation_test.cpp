#include <array>
#include <cassert>
#include <cstdint>

#include "usb_control_report_isolation.h"

using ds5::usb_control::ControlReportIsolation;
using ds5::usb_control::kControlReportMaxSize;

int main() {
    ControlReportIsolation isolation;

    // 1. GET_REPORT staging isolates the staging buffer from the USB destination.
    const uint16_t cap = isolation.clamped_get_capacity(128u);
    assert(cap == kControlReportMaxSize);
    uint8_t *get_buf = isolation.get_buffer();
    get_buf[0] = 0x20u;
    get_buf[1] = 0xABu;
    get_buf[63] = 0xCDu;

    std::array<uint8_t, 64> host_rx{};
    const uint16_t copied = isolation.commit_get_response(host_rx.data(), 64u, 64u);
    assert(copied == 64u);
    assert(host_rx[0] == 0x20u && host_rx[1] == 0xABu && host_rx[63] == 0xCDu);
    assert(isolation.stats().get_isolated_count == 1u);
    assert(isolation.stats().truncated_count == 0u);

    // 2. Truncation on undersized destination is bounded and counted.
    std::array<uint8_t, 16> small_rx{};
    const uint16_t small_copied = isolation.commit_get_response(small_rx.data(), 16u, 32u);
    assert(small_copied == 16u);
    assert(isolation.stats().truncated_count == 1u);

    // 3. SET_REPORT staging copies out of caller's buffer and supports report_id prefixing.
    std::array<uint8_t, 10> ep_out_buf{0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xAA};
    uint16_t staged_len = 0u;
    uint8_t const *staged = isolation.stage_set_request(
        0x02u,
        true,
        ep_out_buf.data(),
        static_cast<uint16_t>(ep_out_buf.size()),
        staged_len
    );
    assert(staged != nullptr);
    assert(staged != ep_out_buf.data());
    assert(staged_len == 11u);
    assert(staged[0] == 0x02u);
    assert(staged[1] == 0x11u && staged[10] == 0xAAu);

    // Mutating the source buffer afterward does not affect the isolated staging buffer.
    ep_out_buf.fill(0xFFu);
    assert(staged[1] == 0x11u && staged[10] == 0xAAu);
    assert(isolation.stats().set_isolated_count == 1u);

    // 4. Null/empty SET_REPORT is rejected cleanly.
    uint16_t bad_len = 99u;
    assert(isolation.stage_set_request(0x02u, false, nullptr, 10u, bad_len) == nullptr);
    assert(bad_len == 0u);
    assert(isolation.stats().invalid_count == 1u);

    isolation.reset();
    assert(isolation.stats().get_isolated_count == 0u);
    assert(isolation.stats().set_isolated_count == 0u);
    return 0;
}
