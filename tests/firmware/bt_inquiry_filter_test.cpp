#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

#include "bt_inquiry_filter.h"

using ds5::bt::has_sufficient_pairing_rssi;
using ds5::bt::is_gamepad_cod;
using ds5::bt::is_sony_oui;
using ds5::bt::kMinPairingRssiDbm;
using ds5::bt::parse_eir_signature;
using ds5::bt::should_accept_inquiry_candidate;

int main() {
    const uint8_t sony_addr[6] = {0xBC, 0x60, 0xA7, 0x11, 0x22, 0x33};
    const uint8_t non_sony_addr[6] = {0x00, 0x11, 0x22, 0x33, 0x44, 0x55};
    constexpr uint32_t kDualSenseCod = 0x002508u;
    constexpr uint32_t kKeyboardCod = 0x002540u;

    assert(is_sony_oui(sony_addr));
    assert(!is_sony_oui(non_sony_addr));
    assert(is_gamepad_cod(kDualSenseCod));
    assert(!is_gamepad_cod(kKeyboardCod));

    // 1. Legacy inquiry without EIR: Sony OUI + Gamepad CoD accepted, non-Sony or keyboard rejected.
    assert(should_accept_inquiry_candidate(sony_addr, kDualSenseCod, nullptr, 0u));
    assert(!should_accept_inquiry_candidate(non_sony_addr, kDualSenseCod, nullptr, 0u));
    assert(!should_accept_inquiry_candidate(sony_addr, kKeyboardCod, nullptr, 0u));

    // 2. EIR with Complete Local Name "DualSense Edge Wireless Controller" + HID UUID 0x1124.
    std::array<uint8_t, 64> ds_eir{};
    ds_eir[0] = 3u;
    ds_eir[1] = 0x03u; // Complete 16-bit UUIDs
    ds_eir[2] = 0x24u;
    ds_eir[3] = 0x11u; // 0x1124 HID
    const char ds_name[] = "DualSense Edge Wireless Controller";
    ds_eir[4] = static_cast<uint8_t>(1u + sizeof(ds_name) - 1u);
    ds_eir[5] = 0x09u; // Complete Local Name
    std::memcpy(ds_eir.data() + 6, ds_name, sizeof(ds_name) - 1u);

    const auto sig = parse_eir_signature(ds_eir.data(), ds_eir.size());
    assert(sig.has_hid_uuid);
    assert(sig.has_local_name);
    assert(sig.name_matches_dualsense);
    assert(should_accept_inquiry_candidate(sony_addr, kDualSenseCod, ds_eir.data(), ds_eir.size()));
    assert(should_accept_inquiry_candidate(non_sony_addr, kDualSenseCod, ds_eir.data(), ds_eir.size()));

    // 3. EIR with Sony OUI but non-DualSense name (e.g. DualShock 4 "Wireless Controller") is rejected.
    std::array<uint8_t, 32> ds4_eir{};
    const char ds4_name[] = "Wireless Controller";
    ds4_eir[0] = static_cast<uint8_t>(1u + sizeof(ds4_name) - 1u);
    ds4_eir[1] = 0x09u;
    std::memcpy(ds4_eir.data() + 2, ds4_name, sizeof(ds4_name) - 1u);
    assert(!should_accept_inquiry_candidate(sony_addr, kDualSenseCod, ds4_eir.data(), ds4_eir.size()));

    // 4. Malformed/truncated EIR length cannot overrun and falls back safely.
    const uint8_t bad_eir[4] = {0xFFu, 0x09u, 'A', 'B'};
    const auto bad_sig = parse_eir_signature(bad_eir, sizeof(bad_eir));
    assert(!bad_sig.has_local_name);
    assert(should_accept_inquiry_candidate(sony_addr, kDualSenseCod, bad_eir, sizeof(bad_eir)));

    // 5. Minimum RSSI threshold at pairing rejects distant neighbor controllers.
    assert(has_sufficient_pairing_rssi(false, -120));
    assert(has_sufficient_pairing_rssi(true, kMinPairingRssiDbm));
    assert(has_sufficient_pairing_rssi(true, -52));
    assert(!has_sufficient_pairing_rssi(true, static_cast<int8_t>(kMinPairingRssiDbm - 1)));
    assert(should_accept_inquiry_candidate(sony_addr, kDualSenseCod, ds_eir.data(), ds_eir.size(), true, -60));
    assert(!should_accept_inquiry_candidate(sony_addr, kDualSenseCod, ds_eir.data(), ds_eir.size(), true, -88));

    return 0;
}
