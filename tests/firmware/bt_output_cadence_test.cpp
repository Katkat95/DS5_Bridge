#include <cassert>
#include <cstdint>

#include "bt_output_cadence.h"

using ds5::bt::BtOutputCadenceAdapter;
using ds5::bt::CadenceAlertLevel;
using ds5::bt::kL2capFailureAlertThreshold;
using ds5::bt::kL2capSevereFailureThreshold;
using ds5::bt::kNonCriticalThrottleLevel1Us;
using ds5::bt::kNonCriticalThrottleLevel2Us;

int main() {
    BtOutputCadenceAdapter adapter;
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Normal);
    assert(adapter.snapshot().min_non_critical_interval_us == 0u);
    assert(adapter.allow_non_critical_send(1000u));
    adapter.note_non_critical_sent(1000u);
    assert(adapter.allow_non_critical_send(1500u));

    // 1. Consecutive l2cap_send failures trigger Elevated then Severe throttling.
    for (uint8_t i = 0u; i < kL2capFailureAlertThreshold; ++i) {
        adapter.record_l2cap_send_result(false, 2000u + i);
    }
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Elevated);
    assert(adapter.snapshot().min_non_critical_interval_us == kNonCriticalThrottleLevel1Us);
    assert(!adapter.allow_non_critical_send(1000u + kNonCriticalThrottleLevel1Us - 1u));
    assert(adapter.snapshot().throttled_deferrals == 1u);
    assert(adapter.allow_non_critical_send(1000u + kNonCriticalThrottleLevel1Us));

    for (uint8_t i = kL2capFailureAlertThreshold; i < kL2capSevereFailureThreshold; ++i) {
        adapter.record_l2cap_send_result(false, 3000u + i);
    }
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Severe);
    assert(adapter.snapshot().min_non_critical_interval_us == kNonCriticalThrottleLevel2Us);

    // 2. Sustained successes recover back to Normal.
    for (int i = 0; i < 32; ++i) {
        adapter.record_l2cap_send_result(true, 40000u + static_cast<uint32_t>(i) * 1000u);
    }
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Normal);
    assert(adapter.snapshot().min_non_critical_interval_us == 0u);

    // 3. Low HCI Link Quality also engages throttling.
    adapter.record_link_quality(150u);
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Elevated);
    adapter.record_link_quality(100u);
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Severe);
    adapter.record_link_quality(240u);
    assert(adapter.snapshot().alert_level == CadenceAlertLevel::Normal);

    adapter.reset();
    assert(adapter.snapshot().total_send_failures == 0u);
    return 0;
}
