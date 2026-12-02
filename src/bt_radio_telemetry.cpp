#include "bt_radio_telemetry.h"

namespace ds5::bt {

namespace {

uint32_t saturating_add_u32(uint32_t current, uint32_t delta) noexcept {
    const uint32_t remaining = 0xffffffffu - current;
    return (delta > remaining) ? 0xffffffffu : (current + delta);
}

void write_le_u32(uint8_t *dst, uint32_t value) noexcept {
    dst[0] = static_cast<uint8_t>(value & 0xffu);
    dst[1] = static_cast<uint8_t>((value >> 8) & 0xffu);
    dst[2] = static_cast<uint8_t>((value >> 16) & 0xffu);
    dst[3] = static_cast<uint8_t>((value >> 24) & 0xffu);
}

} // namespace

void BtRadioTelemetry::reset() noexcept {
    raw_rssi_dbm_ = 0;
    smoothed_rssi_dbm_ = 0;
    rssi_ema_q8_ = 0;
    rssi_valid_ = false;
    tx_packet_loss_count_ = 0u;
    tx_retransmission_count_ = 0u;
    rx_packet_loss_count_ = 0u;
}

void BtRadioTelemetry::record_rssi(int8_t rssi_dbm) noexcept {
    raw_rssi_dbm_ = rssi_dbm;
    const int16_t sample_q8 = static_cast<int16_t>(static_cast<int16_t>(rssi_dbm) * 256);
    if (!rssi_valid_) {
        rssi_ema_q8_ = sample_q8;
        smoothed_rssi_dbm_ = rssi_dbm;
        rssi_valid_ = true;
        return;
    }

    // Integer EMA with alpha = 1/4: ema = (3 * ema + sample) / 4
    const int32_t weighted = static_cast<int32_t>(rssi_ema_q8_) * 3 + static_cast<int32_t>(sample_q8);
    rssi_ema_q8_ = static_cast<int16_t>(weighted / 4);

    // Round to nearest integer dBm without floating point.
    const int16_t rounded = (rssi_ema_q8_ >= 0)
        ? static_cast<int16_t>((rssi_ema_q8_ + 128) / 256)
        : static_cast<int16_t>((rssi_ema_q8_ - 128) / 256);
    if (rounded > 127) {
        smoothed_rssi_dbm_ = 127;
    } else if (rounded < -128) {
        smoothed_rssi_dbm_ = -128;
    } else {
        smoothed_rssi_dbm_ = static_cast<int8_t>(rounded);
    }
}

void BtRadioTelemetry::record_tx_loss(uint32_t count) noexcept {
    tx_packet_loss_count_ = saturating_add_u32(tx_packet_loss_count_, count);
}

void BtRadioTelemetry::record_tx_retransmission(uint32_t count) noexcept {
    tx_retransmission_count_ = saturating_add_u32(tx_retransmission_count_, count);
}

void BtRadioTelemetry::record_rx_loss(uint32_t count) noexcept {
    rx_packet_loss_count_ = saturating_add_u32(rx_packet_loss_count_, count);
}

BtRadioTelemetrySnapshot BtRadioTelemetry::snapshot(
    const AfhHealthSnapshot &afh,
    const OutputCadenceSnapshot &cadence
) const noexcept {
    BtRadioTelemetrySnapshot snap{};
    snap.raw_rssi_dbm = raw_rssi_dbm_;
    snap.smoothed_rssi_dbm = smoothed_rssi_dbm_;
    snap.rssi_valid = rssi_valid_;
    snap.link_quality = cadence.link_quality;
    snap.link_quality_valid = cadence.link_quality_valid;
    snap.afh_active_channels = afh.active_channels;
    snap.afh_supported = afh.supported;
    snap.afh_map_valid = afh.map_valid;
    snap.afh_enabled = afh.afh_enabled;
    snap.afh_band_degraded = afh.band_degraded;
    snap.cadence_alert_level = static_cast<uint8_t>(cadence.alert_level);
    snap.tx_packet_loss_count = saturating_add_u32(tx_packet_loss_count_, cadence.total_send_failures);
    snap.tx_retransmission_count = tx_retransmission_count_;
    snap.rx_packet_loss_count = rx_packet_loss_count_;
    snap.afh_degraded_events = afh.degraded_events;
    snap.throttled_deferrals = cadence.throttled_deferrals;
    return snap;
}

void encode_radio_telemetry_fields(
    const BtRadioTelemetrySnapshot &snap,
    bool controller_connected,
    uint8_t *payload_63
) noexcept {
    if (payload_63 == nullptr) {
        return;
    }

    payload_63[6] = controller_connected ? 1u : 0u;
    payload_63[7] =
        (snap.rssi_valid ? 0x01u : 0u) |
        (snap.link_quality_valid ? 0x02u : 0u) |
        (snap.afh_supported ? 0x04u : 0u) |
        (snap.afh_map_valid ? 0x08u : 0u) |
        (snap.afh_enabled ? 0x10u : 0u) |
        (snap.afh_band_degraded ? 0x20u : 0u);
    payload_63[8] = static_cast<uint8_t>(snap.raw_rssi_dbm);
    payload_63[9] = static_cast<uint8_t>(snap.smoothed_rssi_dbm);
    payload_63[10] = snap.link_quality;
    payload_63[11] = snap.afh_active_channels;
    payload_63[12] = snap.cadence_alert_level;
    payload_63[13] = 0u;
    write_le_u32(payload_63 + 14, snap.tx_packet_loss_count);
    write_le_u32(payload_63 + 18, snap.tx_retransmission_count);
    write_le_u32(payload_63 + 22, snap.rx_packet_loss_count);
    write_le_u32(payload_63 + 26, snap.afh_degraded_events);
    write_le_u32(payload_63 + 30, snap.throttled_deferrals);
}

} // namespace ds5::bt
