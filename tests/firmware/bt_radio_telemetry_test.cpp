#include <array>
#include <cassert>
#include <cstdint>

#include "bt_radio_telemetry.h"

namespace {

uint32_t read_le_u32(const uint8_t *src) {
    return static_cast<uint32_t>(src[0])
        | (static_cast<uint32_t>(src[1]) << 8)
        | (static_cast<uint32_t>(src[2]) << 16)
        | (static_cast<uint32_t>(src[3]) << 24);
}

void test_rssi_smoothing_and_reset() {
    ds5::bt::BtRadioTelemetry telemetry;
    assert(!telemetry.has_rssi());

    // First sample initializes smoothed RSSI without zero-bias ramp-up.
    telemetry.record_rssi(-60);
    assert(telemetry.has_rssi());
    assert(telemetry.smoothed_rssi_dbm() == -60);

    // Step change from -60 to -40: EMA (alpha=1/4) -> -55 -> -51 -> -48 -> ...
    telemetry.record_rssi(-40);
    assert(telemetry.smoothed_rssi_dbm() == -55);

    telemetry.record_rssi(-40);
    assert(telemetry.smoothed_rssi_dbm() == -51);

    telemetry.reset();
    assert(!telemetry.has_rssi());
    assert(telemetry.smoothed_rssi_dbm() == 0);
}

void test_counters_and_snapshot_integration() {
    ds5::bt::BtRadioTelemetry telemetry;
    telemetry.record_rssi(-48);
    telemetry.record_tx_loss(2u);
    telemetry.record_tx_retransmission(3u);
    telemetry.record_rx_loss(1u);

    ds5::bt::AfhHealthSnapshot afh{};
    afh.supported = true;
    afh.map_valid = true;
    afh.afh_enabled = true;
    afh.band_degraded = true;
    afh.active_channels = 22u;
    afh.degraded_events = 4u;

    ds5::bt::OutputCadenceSnapshot cadence{};
    cadence.alert_level = ds5::bt::CadenceAlertLevel::Elevated;
    cadence.link_quality = 180u;
    cadence.link_quality_valid = true;
    cadence.total_send_failures = 5u;
    cadence.throttled_deferrals = 9u;

    const auto snap = telemetry.snapshot(afh, cadence);
    assert(snap.rssi_valid);
    assert(snap.raw_rssi_dbm == -48);
    assert(snap.smoothed_rssi_dbm == -48);
    assert(snap.link_quality_valid);
    assert(snap.link_quality == 180u);
    assert(snap.afh_supported);
    assert(snap.afh_map_valid);
    assert(snap.afh_enabled);
    assert(snap.afh_band_degraded);
    assert(snap.afh_active_channels == 22u);
    assert(snap.afh_degraded_events == 4u);
    assert(snap.cadence_alert_level == 1u);
    assert(snap.tx_packet_loss_count == 7u);
    assert(snap.tx_retransmission_count == 3u);
    assert(snap.rx_packet_loss_count == 1u);
    assert(snap.throttled_deferrals == 9u);

    std::array<uint8_t, 63> payload{};
    ds5::bt::encode_radio_telemetry_fields(snap, true, payload.data());
    assert(payload[6] == 1u);
    assert(payload[7] == (0x01u | 0x02u | 0x04u | 0x08u | 0x10u | 0x20u));
    assert(static_cast<int8_t>(payload[8]) == -48);
    assert(static_cast<int8_t>(payload[9]) == -48);
    assert(payload[10] == 180u);
    assert(payload[11] == 22u);
    assert(payload[12] == 1u);
    assert(read_le_u32(payload.data() + 14) == 7u);
    assert(read_le_u32(payload.data() + 18) == 3u);
    assert(read_le_u32(payload.data() + 22) == 1u);
    assert(read_le_u32(payload.data() + 26) == 4u);
    assert(read_le_u32(payload.data() + 30) == 9u);
}

void test_counter_saturation() {
    ds5::bt::BtRadioTelemetry telemetry;
    telemetry.record_tx_loss(0xffffffffu);
    telemetry.record_tx_loss(10u);
    const auto snap = telemetry.snapshot({}, {});
    assert(snap.tx_packet_loss_count == 0xffffffffu);
}

} // namespace

int main() {
    test_rssi_smoothing_and_reset();
    test_counters_and_snapshot_integration();
    test_counter_saturation();
    return 0;
}
