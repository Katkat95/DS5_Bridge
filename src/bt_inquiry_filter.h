#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::bt {

inline constexpr int8_t kMinPairingRssiDbm = -75;

struct EirSignature {
    bool has_hid_uuid = false;
    bool has_local_name = false;
    bool name_matches_dualsense = false;
    bool has_sony_vid = false;
};

bool is_sony_oui(uint8_t const addr[6]) noexcept;
bool is_gamepad_cod(uint32_t cod) noexcept;
bool has_sufficient_pairing_rssi(
    bool rssi_available,
    int8_t rssi_dbm,
    int8_t min_rssi_dbm = kMinPairingRssiDbm
) noexcept;
EirSignature parse_eir_signature(uint8_t const *eir, size_t eir_len) noexcept;

// Filters Bluetooth inquiry candidates during pairing by Class of Device,
// Sony hardware OUI prefix, DualSense EIR/HID signature, and minimum RSSI.
bool should_accept_inquiry_candidate(
    uint8_t const addr[6],
    uint32_t cod,
    uint8_t const *eir,
    size_t eir_len,
    bool rssi_available = false,
    int8_t rssi_dbm = 0,
    int8_t min_rssi_dbm = kMinPairingRssiDbm
) noexcept;

} // namespace ds5::bt
