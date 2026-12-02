#pragma once

#include <array>
#include <cstdint>

namespace ds5::usb_control {

inline constexpr uint16_t kControlReportMaxSize = 64u;

struct ControlReportIsolationStats {
    uint32_t get_isolated_count = 0;
    uint32_t set_isolated_count = 0;
    uint32_t truncated_count = 0;
    uint32_t invalid_count = 0;
};

// Isolates USB control GET_REPORT and SET_REPORT payloads in dedicated,
// 4-byte-aligned staging buffers so high-frequency interrupt IN/OUT traffic
// never aliases or overwrites control transfer data.
class ControlReportIsolation {
public:
    uint8_t *get_buffer() noexcept { return get_staging_.data(); }
    uint16_t clamped_get_capacity(uint16_t reqlen) const noexcept;

    uint16_t commit_get_response(uint8_t *dst, uint16_t dst_capacity, uint16_t produced_len) noexcept;

    uint8_t const *stage_set_request(
        uint8_t report_id,
        bool prepend_report_id,
        uint8_t const *src,
        uint16_t src_len,
        uint16_t &out_len
    ) noexcept;

    const ControlReportIsolationStats &stats() const noexcept { return stats_; }
    void reset() noexcept;

private:
    alignas(4) std::array<uint8_t, kControlReportMaxSize> get_staging_{};
    alignas(4) std::array<uint8_t, kControlReportMaxSize> set_staging_{};
    ControlReportIsolationStats stats_{};
};

} // namespace ds5::usb_control
