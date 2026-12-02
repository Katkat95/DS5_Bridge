#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::bt {

struct EirSignature {
    bool has_hid_uuid = false;
    bool has_local_name = false;
    bool name_matches_dualsense = false;
    bool has_sony_vid = false;
};

bool is_sony_oui(uint8_t const addr[6]) noexcept;
bool is_gamepad_cod(uint32_t cod) noexcept;
EirSignature parse_eir_signature(uint8_t const *eir, size_t eir_len) noexcept;

// Filters Bluetooth inquiry candidates during pairing by Class of Device,
// Sony hardware OUI prefix, and DualSense EIR/HID signature.
bool should_accept_inquiry_candidate(
    uint8_t const addr[6],
    uint32_t cod,
    uint8_t const *eir,
    size_t eir_len
) noexcept;

} // namespace ds5::bt
