#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::preflash {

constexpr uint32_t kUf2MagicStart0 = 0x0A324655u;
constexpr uint32_t kUf2MagicStart1 = 0x9E5D5157u;
constexpr uint32_t kUf2MagicEnd = 0x0AB16F30u;
constexpr uint32_t kUf2FlagFamilyIdPresent = 0x00002000u;
constexpr uint32_t kRp2350ArmSFamilyId = 0xE48BFF59u;
constexpr uint32_t kUf2BlockSizeBytes = 512u;

enum class HardwareTarget : uint8_t {
    Pico2W_4MB = 1,
    WaveshareRp2350BPlusW_16MB = 2,
};

enum class PreflashStatus : uint8_t {
    Ok = 0,
    Unauthorized = 1,
    TargetMismatch = 2,
    InvalidHeader = 3,
    InvalidFamilyId = 4,
    AddressOutOfSlot = 5,
    InvalidVectorTable = 6,
};

struct PreflashPolicy {
    HardwareTarget expected_target = HardwareTarget::Pico2W_4MB;
    uint32_t slot_physical_base = 0x00010000u;
    uint32_t slot_size_bytes = 2031616u;
    bool in_app_flash = true;
    bool hmac_authorized = false;
};

PreflashStatus validate_uf2_block(
    const uint8_t *block_512,
    size_t block_len,
    const PreflashPolicy &policy,
    HardwareTarget block_target
);

PreflashStatus validate_rp2350_binary_header(
    const uint8_t *image_prefix,
    size_t prefix_len,
    uint32_t total_image_bytes,
    const PreflashPolicy &policy,
    HardwareTarget image_target
);

} // namespace ds5::preflash
