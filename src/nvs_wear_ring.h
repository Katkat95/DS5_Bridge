#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::nvs_wear {

constexpr uint32_t kSectorBytes = 4096u;
constexpr uint32_t kPageBytes = 256u;
constexpr uint32_t kPagesPerSector = kSectorBytes / kPageBytes; // 16
constexpr size_t kMaxPayloadBytes = 236u;                       // 252 - 16 header bytes

enum class NvsLoadStatus : uint8_t {
    Ok = 0,
    FallbackDefault = 1,
    IoError = 2,
};

struct NvsWearPorts {
    void *context = nullptr;
    uint32_t sector_count = 2u; // e.g. 2 sectors = 32 x 256 B wear-leveled slots
    bool (*read)(uint32_t offset, uint8_t *out, size_t len, void *context) = nullptr;
    bool (*erase_sector)(uint32_t sector_index, void *context) = nullptr;
    bool (*program_page)(uint32_t offset, const uint8_t *page, size_t len, void *context) = nullptr;
};

class NvsWearRing {
public:
    explicit NvsWearRing(NvsWearPorts ports) : ports_(ports) {}

    NvsLoadStatus load(
        uint32_t record_tag,
        uint8_t *out_payload,
        size_t payload_len,
        const uint8_t *default_payload
    ) const;

    bool save(
        uint32_t record_tag,
        const uint8_t *payload,
        size_t payload_len
    );

private:
    NvsWearPorts ports_;
};

} // namespace ds5::nvs_wear
