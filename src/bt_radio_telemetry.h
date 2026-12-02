#pragma once

#include "bt_afh_monitor.h"
#include "bt_output_cadence.h"

#include <cstdint>

namespace ds5::bt {

struct BtRadioTelemetrySnapshot {
    int8_t raw_rssi_dbm = 0;
    int8_t smoothed_rssi_dbm = 0;
    bool rssi_valid = false;
    uint8_t link_quality = 255u;
    bool link_quality_valid = false;
    uint8_t afh_active_channels = kAfhChannelCount;
    bool afh_supported = false;
    bool afh_map_valid = false;
    bool afh_enabled = false;
    bool afh_band_degraded = false;
    uint8_t cadence_alert_level = 0u;
    uint32_t tx_packet_loss_count = 0u;
    uint32_t tx_retransmission_count = 0u;
    uint32_t rx_packet_loss_count = 0u;
    uint32_t afh_degraded_events = 0u;
    uint32_t throttled_deferrals = 0u;
};

// Tracks smoothed RSSI (integer Q8 EMA, zero-allocation, no floating point)
// and radio TX/RX loss and retransmission counters for passive telemetry.
class BtRadioTelemetry {
public:
    void reset() noexcept;

    void record_rssi(int8_t rssi_dbm) noexcept;
    void record_tx_loss(uint32_t count = 1u) noexcept;
    void record_tx_retransmission(uint32_t count = 1u) noexcept;
    void record_rx_loss(uint32_t count = 1u) noexcept;

    int8_t smoothed_rssi_dbm() const noexcept { return smoothed_rssi_dbm_; }
    bool has_rssi() const noexcept { return rssi_valid_; }

    BtRadioTelemetrySnapshot snapshot(
        const AfhHealthSnapshot &afh,
        const OutputCadenceSnapshot &cadence
    ) const noexcept;

private:
    int8_t raw_rssi_dbm_ = 0;
    int8_t smoothed_rssi_dbm_ = 0;
    int16_t rssi_ema_q8_ = 0;
    bool rssi_valid_ = false;
    uint32_t tx_packet_loss_count_ = 0u;
    uint32_t tx_retransmission_count_ = 0u;
    uint32_t rx_packet_loss_count_ = 0u;
};

// Encodes radio telemetry fields starting at payload byte offset 6 (caller writes magic/version).
// Expects buffer of at least 63 bytes.
void encode_radio_telemetry_fields(
    const BtRadioTelemetrySnapshot &snap,
    bool controller_connected,
    uint8_t *payload_63
) noexcept;

} // namespace ds5::bt
