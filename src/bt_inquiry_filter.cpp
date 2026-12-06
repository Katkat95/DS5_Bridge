#include "bt_inquiry_filter.h"

#include <array>
#include <cstring>

namespace ds5::bt {
namespace {

struct OuiPrefix {
    uint8_t b0;
    uint8_t b1;
    uint8_t b2;
};

// Sony Interactive Entertainment / Sony Corp OUIs observed on DualSense & Edge hardware.
constexpr std::array<OuiPrefix, 58> kSonyOuis{{
    {0x00, 0x1B, 0xFB}, {0x00, 0x1D, 0x0D}, {0x00, 0x1E, 0x3D}, {0x00, 0x1F, 0xA7},
    {0x00, 0x24, 0x8D}, {0x00, 0xD9, 0xD1}, {0x04, 0x76, 0x6E}, {0x0C, 0xFE, 0x45},
    {0x10, 0x18, 0x49}, {0x14, 0x3F, 0xA6}, {0x1C, 0xA0, 0xB8}, {0x20, 0x54, 0xFA},
    {0x24, 0xA6, 0xFA}, {0x28, 0x0D, 0xFC}, {0x2C, 0xCC, 0x44}, {0x30, 0x0E, 0xD5},
    {0x3C, 0x07, 0x71}, {0x40, 0x1B, 0x5F}, {0x40, 0x49, 0x0F}, {0x44, 0xD8, 0x32},
    {0x48, 0x18, 0x8D}, {0x4C, 0xB9, 0x9B}, {0x58, 0x2A, 0xF7}, {0x5C, 0x96, 0x56},
    {0x60, 0x5B, 0xB4}, {0x64, 0xD4, 0xBD}, {0x6C, 0x5D, 0x3A}, {0x70, 0x20, 0x84},
    {0x70, 0x9E, 0x29}, {0x78, 0xC8, 0x81}, {0x7C, 0x66, 0xEF}, {0x80, 0xB2, 0x34},
    {0x84, 0x17, 0x66}, {0x88, 0x03, 0x42}, {0x8C, 0x41, 0xF2}, {0x90, 0x89, 0x5F},
    {0x98, 0x93, 0xCC}, {0xA0, 0xAB, 0x51}, {0xA0, 0xFA, 0x9C}, {0xA4, 0x53, 0x85}, {0xAC, 0x89, 0x95},
    {0xB0, 0x05, 0x94}, {0xBC, 0x60, 0xA7}, {0xC0, 0xDC, 0xDA}, {0xC8, 0x63, 0xF1},
    {0xD0, 0x27, 0x88}, {0xD4, 0x4B, 0x5E}, {0xD8, 0x9E, 0x61}, {0xDC, 0x0C, 0x2D},
    {0xDC, 0x7F, 0xA4}, {0xE0, 0xAE, 0x5E}, {0xE4, 0x46, 0xDA}, {0xE8, 0x4F, 0x25},
    {0xE8, 0x9E, 0xB4}, {0xEC, 0x0E, 0xC4}, {0xF0, 0xBF, 0x97}, {0xF4, 0x93, 0x9F},
    {0xF8, 0x46, 0x1C},
}};

bool contains_dualsense_token(uint8_t const *name, size_t len) noexcept {
    constexpr char kNeedle[] = "DualSense";
    constexpr size_t kNeedleLen = sizeof(kNeedle) - 1u;
    if (name == nullptr || len < kNeedleLen) {
        return false;
    }
    for (size_t i = 0; i + kNeedleLen <= len; ++i) {
        if (std::memcmp(name + i, kNeedle, kNeedleLen) == 0) {
            return true;
        }
    }
    return false;
}

} // namespace

bool is_sony_oui(uint8_t const addr[6]) noexcept {
    if (addr == nullptr) {
        return false;
    }
    for (OuiPrefix const &oui : kSonyOuis) {
        if (addr[0] == oui.b0 && addr[1] == oui.b1 && addr[2] == oui.b2) {
            return true;
        }
    }
    return false;
}

bool is_gamepad_cod(uint32_t cod) noexcept {
    // Major Device Class: Peripheral (0x0500), Minor Device Class: Gamepad (0x0008).
    return (cod & 0x001F0Cu) == 0x000508u;
}

bool has_sufficient_pairing_rssi(
    bool rssi_available,
    int8_t rssi_dbm,
    int8_t min_rssi_dbm
) noexcept {
    if (!rssi_available) {
        return true;
    }
    return rssi_dbm >= min_rssi_dbm;
}

EirSignature parse_eir_signature(uint8_t const *eir, size_t eir_len) noexcept {
    EirSignature sig{};
    if (eir == nullptr || eir_len == 0u) {
        return sig;
    }

    size_t pos = 0u;
    while (pos < eir_len) {
        const uint8_t field_len = eir[pos];
        if (field_len == 0u || pos + 1u + field_len > eir_len) {
            break;
        }
        const uint8_t type = eir[pos + 1u];
        uint8_t const *payload = eir + pos + 2u;
        const size_t payload_len = static_cast<size_t>(field_len - 1u);

        if (type == 0x02u || type == 0x03u) {
            // Incomplete / Complete list of 16-bit Service Class UUIDs (HID = 0x1124).
            for (size_t i = 0; i + 1u < payload_len; i += 2u) {
                const uint16_t uuid = static_cast<uint16_t>(payload[i])
                    | (static_cast<uint16_t>(payload[i + 1u]) << 8u);
                if (uuid == 0x1124u) {
                    sig.has_hid_uuid = true;
                }
            }
        } else if (type == 0x08u || type == 0x09u) {
            // Shortened / Complete Local Name.
            if (payload_len > 0u) {
                sig.has_local_name = true;
                if (contains_dualsense_token(payload, payload_len)) {
                    sig.name_matches_dualsense = true;
                }
            }
        } else if (type == 0x10u && payload_len >= 6u) {
            // Device ID profile: [spec_id(2), vendor_id(2), product_id(2), ...].
            const uint16_t vid = static_cast<uint16_t>(payload[2])
                | (static_cast<uint16_t>(payload[3]) << 8u);
            if (vid == 0x054Cu) {
                sig.has_sony_vid = true;
            }
        } else if (type == 0xFFu && payload_len >= 2u) {
            // Manufacturer Specific Data: [company_id(2), ...].
            const uint16_t vid = static_cast<uint16_t>(payload[0])
                | (static_cast<uint16_t>(payload[1]) << 8u);
            if (vid == 0x054Cu) {
                sig.has_sony_vid = true;
            }
        }

        pos += 1u + field_len;
    }

    return sig;
}

bool should_accept_inquiry_candidate(
    uint8_t const addr[6],
    uint32_t cod,
    uint8_t const *eir,
    size_t eir_len,
    bool rssi_available,
    int8_t rssi_dbm,
    int8_t min_rssi_dbm
) noexcept {
    if (
        addr == nullptr
        || !is_gamepad_cod(cod)
        || !has_sufficient_pairing_rssi(rssi_available, rssi_dbm, min_rssi_dbm)
    ) {
        return false;
    }

    const bool sony_oui = is_sony_oui(addr);
    if (eir == nullptr || eir_len == 0u) {
        return sony_oui;
    }

    const EirSignature sig = parse_eir_signature(eir, eir_len);
    if (sig.has_local_name && !sig.name_matches_dualsense) {
        return false;
    }
    if (sig.name_matches_dualsense) {
        return true;
    }
    return sony_oui && (sig.has_hid_uuid || sig.has_sony_vid || !sig.has_local_name);
}

} // namespace ds5::bt
