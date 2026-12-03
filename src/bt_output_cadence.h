#pragma once

#include <cstdint>

namespace ds5::bt {

inline constexpr uint8_t kL2capFailureAlertThreshold = 3u;
inline constexpr uint8_t kL2capSevereFailureThreshold = 6u;
inline constexpr uint8_t kLowLinkQualityThreshold = 192u;
inline constexpr uint32_t kNonCriticalThrottleLevel1Us = 16000u; // ~62 Hz
inline constexpr uint32_t kNonCriticalThrottleLevel2Us = 33000u; // ~30 Hz

enum class CadenceAlertLevel : uint8_t {
    Normal = 0,
    Elevated = 1,
    Severe = 2,
};

struct OutputCadenceSnapshot {
    CadenceAlertLevel alert_level = CadenceAlertLevel::Normal;
    uint8_t consecutive_send_failures = 0;
    uint8_t link_quality = 255u;
    bool link_quality_valid = false;
    uint32_t min_non_critical_interval_us = 0u;
    uint32_t throttled_deferrals = 0u;
    uint32_t total_send_failures = 0u;
};

// Adapts non-critical Bluetooth output report cadence (e.g. coalesced LED/state
// updates) when local l2cap_send failure or HCI Link Quality indicators cross
// an alert threshold, while leaving urgent/audio traffic unthrottled.
class BtOutputCadenceAdapter {
public:
    void reset() noexcept;

    void record_l2cap_send_result(bool success, uint32_t now_us) noexcept;
    void record_link_quality(uint8_t link_quality) noexcept;

    bool allow_non_critical_send(uint32_t now_us) noexcept;
    void note_non_critical_sent(uint32_t now_us) noexcept;

    OutputCadenceSnapshot snapshot() const noexcept { return snapshot_; }

private:
    void recompute_policy() noexcept;

    OutputCadenceSnapshot snapshot_{};
    uint32_t last_non_critical_send_us_ = 0u;
    bool has_sent_non_critical_ = false;
    uint8_t consecutive_successes_ = 0u;
};

} // namespace ds5::bt
