#include "usb_control_report_isolation.h"

#include <algorithm>
#include <cstring>

namespace ds5::usb_control {

uint16_t ControlReportIsolation::clamped_get_capacity(uint16_t reqlen) const noexcept {
    return std::min<uint16_t>(reqlen, kControlReportMaxSize);
}

uint16_t ControlReportIsolation::commit_get_response(
    uint8_t *dst,
    uint16_t dst_capacity,
    uint16_t produced_len
) noexcept {
    if (dst == nullptr || dst_capacity == 0u || produced_len == 0u) {
        if (dst == nullptr || dst_capacity == 0u) {
            ++stats_.invalid_count;
        }
        return 0u;
    }

    const uint16_t bounded_produced = std::min<uint16_t>(produced_len, kControlReportMaxSize);
    const uint16_t copy_len = std::min<uint16_t>(bounded_produced, dst_capacity);
    if (copy_len < produced_len) {
        ++stats_.truncated_count;
    }
    std::memcpy(dst, get_staging_.data(), copy_len);
    ++stats_.get_isolated_count;
    return copy_len;
}

uint8_t const *ControlReportIsolation::stage_set_request(
    uint8_t report_id,
    bool prepend_report_id,
    uint8_t const *src,
    uint16_t src_len,
    uint16_t &out_len
) noexcept {
    out_len = 0u;
    if (src == nullptr || src_len == 0u) {
        ++stats_.invalid_count;
        return nullptr;
    }

    set_staging_.fill(0u);
    if (prepend_report_id) {
        set_staging_[0] = report_id;
        const uint16_t max_payload = static_cast<uint16_t>(kControlReportMaxSize - 1u);
        const uint16_t copy_len = std::min<uint16_t>(src_len, max_payload);
        if (copy_len < src_len) {
            ++stats_.truncated_count;
        }
        std::memcpy(set_staging_.data() + 1, src, copy_len);
        out_len = static_cast<uint16_t>(copy_len + 1u);
    } else {
        const uint16_t copy_len = std::min<uint16_t>(src_len, kControlReportMaxSize);
        if (copy_len < src_len) {
            ++stats_.truncated_count;
        }
        std::memcpy(set_staging_.data(), src, copy_len);
        out_len = copy_len;
    }

    ++stats_.set_isolated_count;
    return set_staging_.data();
}

void ControlReportIsolation::reset() noexcept {
    get_staging_.fill(0u);
    set_staging_.fill(0u);
    stats_ = ControlReportIsolationStats{};
}

} // namespace ds5::usb_control
