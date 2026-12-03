#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>

#include "nvs_wear_ring.h"
#include "calibration_nvs_store.h"

using ds5::nvs_wear::NvsLoadStatus;
using ds5::nvs_wear::NvsWearPorts;
using ds5::nvs_wear::NvsWearRing;
using ds5::nvs_wear::kPageBytes;
using ds5::nvs_wear::kPagesPerSector;
using ds5::nvs_wear::kSectorBytes;

namespace {

constexpr uint32_t kTestTag = 0x31464143u; // 'CAF1'

struct SimNvs {
    std::array<uint8_t, 2u * kSectorBytes> bytes{};
    uint32_t erase_count = 0;
    uint32_t program_count = 0;

    SimNvs() { bytes.fill(0xffu); }
};

bool sim_read(uint32_t offset, uint8_t *out, size_t len, void *ctx) {
    const auto &nvs = *static_cast<const SimNvs *>(ctx);
    if (offset > nvs.bytes.size() || len > nvs.bytes.size() - offset) {
        return false;
    }
    std::memcpy(out, nvs.bytes.data() + offset, len);
    return true;
}

bool sim_erase(uint32_t sector_index, void *ctx) {
    auto &nvs = *static_cast<SimNvs *>(ctx);
    if (sector_index >= 2u) {
        return false;
    }
    ++nvs.erase_count;
    std::memset(nvs.bytes.data() + sector_index * kSectorBytes, 0xff, kSectorBytes);
    return true;
}

bool sim_program(uint32_t offset, const uint8_t *page, size_t len, void *ctx) {
    auto &nvs = *static_cast<SimNvs *>(ctx);
    if (len != kPageBytes || offset > nvs.bytes.size() - len) {
        return false;
    }
    ++nvs.program_count;
    for (size_t i = 0; i < len; ++i) {
        nvs.bytes[offset + i] &= page[i];
    }
    return true;
}

NvsWearPorts make_ports(SimNvs &nvs) {
    return NvsWearPorts{
        .context = &nvs,
        .sector_count = 2u,
        .read = sim_read,
        .erase_sector = sim_erase,
        .program_page = sim_program,
    };
}

} // namespace

int main() {
    SimNvs nvs;
    NvsWearRing ring(make_ports(nvs));

    const std::array<uint8_t, 8> default_cfg = {1, 2, 3, 4, 5, 6, 7, 8};
    std::array<uint8_t, 8> loaded{};

    // Blank flash falls back to default.
    assert(ring.load(kTestTag, loaded.data(), loaded.size(), default_cfg.data()) ==
           NvsLoadStatus::FallbackDefault);
    assert(loaded == default_cfg);

    // 32 writes fit across 2x16 pages with zero sector erases!
    for (uint32_t i = 1u; i <= 2u * kPagesPerSector; ++i) {
        std::array<uint8_t, 8> cfg = {
            static_cast<uint8_t>(i), 0x10u, 0x20u, 0x30u, 0x40u, 0x50u, 0x60u, 0x70u
        };
        assert(ring.save(kTestTag, cfg.data(), cfg.size()));
        assert(nvs.erase_count == 0u);
    }

    // 33rd write triggers exactly 1 sector erase (rotating to sector 0) while preserving prior data in sector 1.
    const std::array<uint8_t, 8> cfg33 = {33u, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x01, 0x02};
    assert(ring.save(kTestTag, cfg33.data(), cfg33.size()));
    assert(nvs.erase_count == 1u);
    assert(ring.load(kTestTag, loaded.data(), loaded.size(), default_cfg.data()) == NvsLoadStatus::Ok);
    assert(loaded == cfg33);

    // Corrupt CRC of latest record (page 0 of sector 0) -> falls back to previous valid record (seq 32 in sector 1).
    nvs.bytes[20u] ^= 0x01u;
    assert(ring.load(kTestTag, loaded.data(), loaded.size(), default_cfg.data()) == NvsLoadStatus::Ok);
    assert(loaded[0] == 32u);

    // Corrupt all pages -> falls back cleanly to default_cfg.
    nvs.bytes.fill(0xffu);
    assert(ring.load(kTestTag, loaded.data(), loaded.size(), default_cfg.data()) ==
           NvsLoadStatus::FallbackDefault);
    assert(loaded == default_cfg);

    // CRC-32-validated calibration table save/load in isolated NVS partition.
    ds5::calibration_store::CalibrationNvsStore cal_store(make_ports(nvs));
    ds5::calibration_store::CalibrationTable custom{};
    custom.left_stick.inner_deadzone_percent = 12u;
    custom.left_stick.outer_deadzone_percent = 8u;
    custom.left_stick.center_offset_x = -3;
    custom.left_stick.quadrant_gain_milli[0] = 1120u;
    custom.right_stick.quadrant_gain_milli[2] = 940u;
    custom.left_drift.enabled = true;
    custom.left_drift.window_radius = 5u;
    custom.left_drift.settle_samples = 48u;
    custom.triggers.l2_deadzone = 6u;
    custom.triggers.r2_hair_trigger_threshold = 18u;
    custom.imu_bias.enabled = true;
    custom.imu_bias.stillness_samples = 128u;

    assert(cal_store.save(custom));

    ds5::calibration_store::CalibrationTable restored{};
    assert(cal_store.load(restored) == NvsLoadStatus::Ok);
    assert(restored.left_stick.inner_deadzone_percent == 12u);
    assert(restored.left_stick.outer_deadzone_percent == 8u);
    assert(restored.left_stick.center_offset_x == -3);
    assert(restored.left_stick.quadrant_gain_milli[0] == 1120u);
    assert(restored.right_stick.quadrant_gain_milli[2] == 940u);
    assert(restored.left_drift.enabled);
    assert(restored.left_drift.window_radius == 5u);
    assert(restored.left_drift.settle_samples == 48u);
    assert(restored.triggers.l2_deadzone == 6u);
    assert(restored.triggers.r2_hair_trigger_threshold == 18u);
    assert(restored.imu_bias.enabled);
    assert(restored.imu_bias.stillness_samples == 128u);

    // Corrupt a payload byte in NVS -> CRC-32 mismatch forces fallback to safe defaults.
    nvs.bytes[20] ^= 0x5Au;
    assert(cal_store.load(restored) == NvsLoadStatus::FallbackDefault);
    assert(restored.left_stick.inner_deadzone_percent == 0u);
    assert(restored.left_stick.quadrant_gain_milli[0] == 1000u);
    assert(!restored.left_drift.enabled);
    return 0;
}
