#include "preflash_image_validator.h"

namespace ds5::preflash {
namespace {

constexpr uint32_t kXipBase = 0x10000000u;
constexpr uint32_t kSramBase = 0x20000000u;
constexpr uint32_t kSramEnd = 0x20082000u;

uint32_t read_u32_le(const uint8_t *p) {
    return static_cast<uint32_t>(p[0]) |
           (static_cast<uint32_t>(p[1]) << 8) |
           (static_cast<uint32_t>(p[2]) << 16) |
           (static_cast<uint32_t>(p[3]) << 24);
}

bool address_in_slot_or_xip(uint32_t addr, uint32_t size, const PreflashPolicy &policy) {
    if (size == 0u || addr > UINT32_MAX - size) {
        return false;
    }
    const uint32_t end = addr + size;
    if (addr >= kXipBase && end <= (kXipBase + policy.slot_size_bytes)) {
        return true;
    }
    if (policy.slot_physical_base <= UINT32_MAX - policy.slot_size_bytes &&
        addr >= policy.slot_physical_base &&
        end <= (policy.slot_physical_base + policy.slot_size_bytes)) {
        return true;
    }
    return false;
}

} // namespace

PreflashStatus validate_uf2_block(
    const uint8_t *block_512,
    size_t block_len,
    const PreflashPolicy &policy,
    HardwareTarget block_target
) {
    if (policy.in_app_flash && !policy.hmac_authorized) {
        return PreflashStatus::Unauthorized;
    }
    if (block_target != policy.expected_target) {
        return PreflashStatus::TargetMismatch;
    }
    if (block_512 == nullptr || block_len != kUf2BlockSizeBytes) {
        return PreflashStatus::InvalidHeader;
    }

    const uint32_t magic0 = read_u32_le(block_512 + 0u);
    const uint32_t magic1 = read_u32_le(block_512 + 4u);
    const uint32_t flags = read_u32_le(block_512 + 8u);
    const uint32_t target_addr = read_u32_le(block_512 + 12u);
    const uint32_t payload_size = read_u32_le(block_512 + 16u);
    const uint32_t block_no = read_u32_le(block_512 + 20u);
    const uint32_t num_blocks = read_u32_le(block_512 + 24u);
    const uint32_t family_id = read_u32_le(block_512 + 28u);
    const uint32_t magic_end = read_u32_le(block_512 + 508u);

    if (magic0 != kUf2MagicStart0 || magic1 != kUf2MagicStart1 || magic_end != kUf2MagicEnd) {
        return PreflashStatus::InvalidHeader;
    }
    if (payload_size == 0u || payload_size > 476u || num_blocks == 0u || block_no >= num_blocks) {
        return PreflashStatus::InvalidHeader;
    }
    if ((flags & kUf2FlagFamilyIdPresent) == 0u || family_id != kRp2350ArmSFamilyId) {
        return PreflashStatus::InvalidFamilyId;
    }
    if (!address_in_slot_or_xip(target_addr, payload_size, policy)) {
        return PreflashStatus::AddressOutOfSlot;
    }
    return PreflashStatus::Ok;
}

PreflashStatus validate_rp2350_binary_header(
    const uint8_t *image_prefix,
    size_t prefix_len,
    uint32_t total_image_bytes,
    const PreflashPolicy &policy,
    HardwareTarget image_target
) {
    if (policy.in_app_flash && !policy.hmac_authorized) {
        return PreflashStatus::Unauthorized;
    }
    if (image_target != policy.expected_target) {
        return PreflashStatus::TargetMismatch;
    }
    if (image_prefix == nullptr || prefix_len < 256u || total_image_bytes < 256u) {
        return PreflashStatus::InvalidHeader;
    }
    if (total_image_bytes > policy.slot_size_bytes) {
        return PreflashStatus::AddressOutOfSlot;
    }

    const uint32_t initial_sp = read_u32_le(image_prefix + 0u);
    const uint32_t reset_pc = read_u32_le(image_prefix + 4u);
    if (initial_sp < kSramBase || initial_sp > kSramEnd || (initial_sp & 0x3u) != 0u) {
        return PreflashStatus::InvalidVectorTable;
    }
    if ((reset_pc & 0x1u) == 0u || reset_pc < kXipBase || reset_pc >= (kXipBase + policy.slot_size_bytes)) {
        return PreflashStatus::InvalidVectorTable;
    }
    return PreflashStatus::Ok;
}

} // namespace ds5::preflash
