#include "output_redundancy_filter.h"

#include <cstring>

namespace ds5::output {

namespace {

const uint8_t *extract_common_payload(const uint8_t *report, uint16_t len, uint16_t &out_len) noexcept {
    if (report == nullptr) {
        out_len = 0u;
        return nullptr;
    }
    if (len >= 4u + OutputRedundancyFilter::kCommonSize && report[0] == 0xA2u && report[1] == 0x31u) {
        out_len = static_cast<uint16_t>(len - 4u);
        return report + 4u;
    }
    if (len >= 3u + OutputRedundancyFilter::kCommonSize && report[0] == 0x31u) {
        out_len = static_cast<uint16_t>(len - 3u);
        return report + 3u;
    }
    out_len = 0u;
    return nullptr;
}

} // namespace

void OutputRedundancyFilter::reset() noexcept {
    std::memset(last_acked_common_, 0, sizeof(last_acked_common_));
    has_acked_ = false;
    suppressed_count_ = 0u;
}

void OutputRedundancyFilter::record_acked_report(const uint8_t *report, uint16_t len) noexcept {
    uint16_t common_len = 0u;
    const uint8_t *common = extract_common_payload(report, len, common_len);
    if (common == nullptr || common_len < kCommonSize) {
        return;
    }
    std::memcpy(last_acked_common_, common, kCommonSize);
    has_acked_ = true;
}

bool OutputRedundancyFilter::is_redundant_common_payload(
    const uint8_t *common_payload,
    uint16_t len
) noexcept {
    if (!has_acked_ || common_payload == nullptr || len < kCommonSize) {
        return false;
    }
    if (std::memcmp(common_payload, last_acked_common_, kCommonSize) == 0) {
        ++suppressed_count_;
        return true;
    }
    return false;
}

bool OutputRedundancyFilter::is_redundant_bt_report(const uint8_t *report, uint16_t len) noexcept {
    uint16_t common_len = 0u;
    const uint8_t *common = extract_common_payload(report, len, common_len);
    if (common == nullptr) {
        return false;
    }
    return is_redundant_common_payload(common, common_len);
}

} // namespace ds5::output
