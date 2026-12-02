#include "bt_output_cadence.h"

namespace ds5::bt {

void BtOutputCadenceAdapter::reset() noexcept {
    snapshot_ = OutputCadenceSnapshot{};
    last_non_critical_send_us_ = 0u;
    has_sent_non_critical_ = false;
    consecutive_successes_ = 0u;
}

void BtOutputCadenceAdapter::record_l2cap_send_result(bool success, uint32_t) noexcept {
    if (success) {
        if (consecutive_successes_ < 255u) {
            ++consecutive_successes_;
        }
        if (snapshot_.consecutive_send_failures > 0u && consecutive_successes_ >= 4u) {
            --snapshot_.consecutive_send_failures;
            consecutive_successes_ = 0u;
        }
    } else {
        consecutive_successes_ = 0u;
        if (snapshot_.consecutive_send_failures < 255u) {
            ++snapshot_.consecutive_send_failures;
        }
        if (snapshot_.total_send_failures != 0xFFFFFFFFu) {
            ++snapshot_.total_send_failures;
        }
    }
    recompute_policy();
}

void BtOutputCadenceAdapter::record_link_quality(uint8_t link_quality) noexcept {
    snapshot_.link_quality = link_quality;
    snapshot_.link_quality_valid = true;
    recompute_policy();
}

void BtOutputCadenceAdapter::recompute_policy() noexcept {
    const bool severe_failures = snapshot_.consecutive_send_failures >= kL2capSevereFailureThreshold;
    const bool elevated_failures = snapshot_.consecutive_send_failures >= kL2capFailureAlertThreshold;
    const bool low_lq = snapshot_.link_quality_valid && snapshot_.link_quality < kLowLinkQualityThreshold;
    const bool very_low_lq = snapshot_.link_quality_valid && snapshot_.link_quality < 128u;

    if (severe_failures || very_low_lq) {
        snapshot_.alert_level = CadenceAlertLevel::Severe;
        snapshot_.min_non_critical_interval_us = kNonCriticalThrottleLevel2Us;
    } else if (elevated_failures || low_lq) {
        snapshot_.alert_level = CadenceAlertLevel::Elevated;
        snapshot_.min_non_critical_interval_us = kNonCriticalThrottleLevel1Us;
    } else {
        snapshot_.alert_level = CadenceAlertLevel::Normal;
        snapshot_.min_non_critical_interval_us = 0u;
    }
}

bool BtOutputCadenceAdapter::allow_non_critical_send(uint32_t now_us) noexcept {
    if (snapshot_.min_non_critical_interval_us == 0u || !has_sent_non_critical_) {
        return true;
    }
    const uint32_t elapsed_us = static_cast<uint32_t>(now_us - last_non_critical_send_us_);
    if (elapsed_us >= snapshot_.min_non_critical_interval_us) {
        return true;
    }
    if (snapshot_.throttled_deferrals != 0xFFFFFFFFu) {
        ++snapshot_.throttled_deferrals;
    }
    return false;
}

void BtOutputCadenceAdapter::note_non_critical_sent(uint32_t now_us) noexcept {
    last_non_critical_send_us_ = now_us;
    has_sent_non_critical_ = true;
}

} // namespace ds5::bt
