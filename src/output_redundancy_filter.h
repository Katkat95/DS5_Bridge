#ifndef DS5_BRIDGE_OUTPUT_REDUNDANCY_FILTER_H
#define DS5_BRIDGE_OUTPUT_REDUNDANCY_FILTER_H

#include <cstdint>

namespace ds5::output {

class OutputRedundancyFilter {
public:
    static constexpr uint16_t kCommonSize = 47u;

    void reset() noexcept;

    // Records an acknowledged 0x31 BT report (either 0xA2+0x31+seq+tag+common
    // or 0x31+seq+tag+common).
    void record_acked_report(const uint8_t *report, uint16_t len) noexcept;

    // Returns true if the 47-byte common payload has identical LED, trigger,
    // haptic, and audio output parameters to the last acknowledged frame.
    [[nodiscard]] bool is_redundant_common_payload(const uint8_t *common_payload, uint16_t len) noexcept;

    // Convenience wrapper for a 0x31 BT report buffer (0x31+seq+tag+common).
    [[nodiscard]] bool is_redundant_bt_report(const uint8_t *report, uint16_t len) noexcept;

    [[nodiscard]] uint32_t suppressed_count() const noexcept {
        return suppressed_count_;
    }

private:
    uint8_t last_acked_common_[kCommonSize]{};
    bool has_acked_ = false;
    uint32_t suppressed_count_ = 0u;
};

} // namespace ds5::output

#endif // DS5_BRIDGE_OUTPUT_REDUNDANCY_FILTER_H
