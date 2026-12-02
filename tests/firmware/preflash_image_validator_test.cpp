#include <array>
#include <cassert>
#include <cstdint>

#include "preflash_image_validator.h"

using ds5::preflash::HardwareTarget;
using ds5::preflash::PreflashPolicy;
using ds5::preflash::PreflashStatus;
using ds5::preflash::kRp2350ArmSFamilyId;
using ds5::preflash::kUf2BlockSizeBytes;
using ds5::preflash::kUf2FlagFamilyIdPresent;
using ds5::preflash::kUf2MagicEnd;
using ds5::preflash::kUf2MagicStart0;
using ds5::preflash::kUf2MagicStart1;
using ds5::preflash::validate_rp2350_binary_header;
using ds5::preflash::validate_uf2_block;

namespace {

void write_u32_le(uint8_t *p, uint32_t v) {
    p[0] = static_cast<uint8_t>(v & 0xffu);
    p[1] = static_cast<uint8_t>((v >> 8) & 0xffu);
    p[2] = static_cast<uint8_t>((v >> 16) & 0xffu);
    p[3] = static_cast<uint8_t>((v >> 24) & 0xffu);
}

std::array<uint8_t, kUf2BlockSizeBytes> make_valid_uf2_block(uint32_t addr, uint32_t family_id) {
    std::array<uint8_t, kUf2BlockSizeBytes> blk{};
    write_u32_le(blk.data() + 0u, kUf2MagicStart0);
    write_u32_le(blk.data() + 4u, kUf2MagicStart1);
    write_u32_le(blk.data() + 8u, kUf2FlagFamilyIdPresent);
    write_u32_le(blk.data() + 12u, addr);
    write_u32_le(blk.data() + 16u, 256u);
    write_u32_le(blk.data() + 20u, 0u);
    write_u32_le(blk.data() + 24u, 10u);
    write_u32_le(blk.data() + 28u, family_id);
    write_u32_le(blk.data() + 508u, kUf2MagicEnd);
    return blk;
}

void test_uf2_validation() {
    PreflashPolicy policy{};
    policy.expected_target = HardwareTarget::Pico2W_4MB;
    policy.slot_physical_base = 0x00200000u;
    policy.slot_size_bytes = 2031616u;
    policy.in_app_flash = true;
    policy.hmac_authorized = false;

    const auto blk = make_valid_uf2_block(0x10000000u, kRp2350ArmSFamilyId);
    // In-app flash without HMAC-SHA256 authorization must fail.
    assert(validate_uf2_block(blk.data(), blk.size(), policy, HardwareTarget::Pico2W_4MB) ==
           PreflashStatus::Unauthorized);

    policy.hmac_authorized = true;
    assert(validate_uf2_block(blk.data(), blk.size(), policy, HardwareTarget::Pico2W_4MB) ==
           PreflashStatus::Ok);

    // Target mismatch (16MB image on 4MB target).
    assert(validate_uf2_block(blk.data(), blk.size(), policy, HardwareTarget::WaveshareRp2350BPlusW_16MB) ==
           PreflashStatus::TargetMismatch);

    // Wrong Family ID (e.g. RP2040 0xE48BFF56).
    const auto rp2040_blk = make_valid_uf2_block(0x10000000u, 0xE48BFF56u);
    assert(validate_uf2_block(rp2040_blk.data(), rp2040_blk.size(), policy, HardwareTarget::Pico2W_4MB) ==
           PreflashStatus::InvalidFamilyId);

    // Address outside slot.
    const auto oob_blk = make_valid_uf2_block(0x103F0000u, kRp2350ArmSFamilyId);
    assert(validate_uf2_block(oob_blk.data(), oob_blk.size(), policy, HardwareTarget::Pico2W_4MB) ==
           PreflashStatus::AddressOutOfSlot);
}

void test_binary_header_validation() {
    PreflashPolicy policy{};
    policy.expected_target = HardwareTarget::WaveshareRp2350BPlusW_16MB;
    policy.slot_physical_base = 0x00800000u;
    policy.slot_size_bytes = 8323072u;
    policy.in_app_flash = true;
    policy.hmac_authorized = true;

    std::array<uint8_t, 256> hdr{};
    write_u32_le(hdr.data() + 0u, 0x20082000u); // Core 0 SP top
    write_u32_le(hdr.data() + 4u, 0x10000201u); // Thumb reset handler in XIP
    assert(validate_rp2350_binary_header(
               hdr.data(),
               hdr.size(),
               620000u,
               policy,
               HardwareTarget::WaveshareRp2350BPlusW_16MB) == PreflashStatus::Ok);

    // Missing Thumb bit on reset vector.
    write_u32_le(hdr.data() + 4u, 0x10000200u);
    assert(validate_rp2350_binary_header(
               hdr.data(),
               hdr.size(),
               620000u,
               policy,
               HardwareTarget::WaveshareRp2350BPlusW_16MB) == PreflashStatus::InvalidVectorTable);
}

} // namespace

int main() {
    test_uf2_validation();
    test_binary_header_validation();
    return 0;
}
