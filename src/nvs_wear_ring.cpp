#include "nvs_wear_ring.h"

#include <array>
#include <cstring>

#include "wake_on_lan_crc32.h"

namespace ds5::nvs_wear {
namespace {

constexpr uint32_t kRecordMagic = 0x52574E44u; // 'DNWR'
constexpr uint16_t kRecordVersion = 1u;

uint32_t read_u32_le(const uint8_t *p) {
    return static_cast<uint32_t>(p[0]) |
           (static_cast<uint32_t>(p[1]) << 8) |
           (static_cast<uint32_t>(p[2]) << 16) |
           (static_cast<uint32_t>(p[3]) << 24);
}

uint16_t read_u16_le(const uint8_t *p) {
    return static_cast<uint16_t>(p[0]) |
           static_cast<uint16_t>(static_cast<uint16_t>(p[1]) << 8);
}

void write_u32_le(uint8_t *p, uint32_t v) {
    p[0] = static_cast<uint8_t>(v & 0xffu);
    p[1] = static_cast<uint8_t>((v >> 8) & 0xffu);
    p[2] = static_cast<uint8_t>((v >> 16) & 0xffu);
    p[3] = static_cast<uint8_t>((v >> 24) & 0xffu);
}

void write_u16_le(uint8_t *p, uint16_t v) {
    p[0] = static_cast<uint8_t>(v & 0xffu);
    p[1] = static_cast<uint8_t>((v >> 8) & 0xffu);
}

bool page_is_erased(const std::array<uint8_t, kPageBytes> &page) {
    for (uint8_t b : page) {
        if (b != 0xffu) {
            return false;
        }
    }
    return true;
}

bool decode_valid_page(
    const std::array<uint8_t, kPageBytes> &page,
    uint32_t expected_tag,
    size_t expected_len,
    uint32_t &out_seq
) {
    if (read_u32_le(page.data() + 0u) != kRecordMagic ||
        read_u16_le(page.data() + 4u) != kRecordVersion ||
        read_u16_le(page.data() + 6u) != static_cast<uint16_t>(expected_len) ||
        read_u32_le(page.data() + 8u) != expected_tag) {
        return false;
    }
    const uint32_t seq = read_u32_le(page.data() + 12u);
    if (seq == 0u) {
        return false;
    }
    const uint32_t crc = ds5::wake_on_lan::crc32_seeded(page.data(), 252u, 0u);
    if (read_u32_le(page.data() + 252u) != crc) {
        return false;
    }
    out_seq = seq;
    return true;
}

} // namespace

NvsLoadStatus NvsWearRing::load(
    uint32_t record_tag,
    uint8_t *out_payload,
    size_t payload_len,
    const uint8_t *default_payload
) const {
    if (out_payload == nullptr || payload_len == 0u || payload_len > kMaxPayloadBytes ||
        ports_.read == nullptr || ports_.sector_count == 0u) {
        if (out_payload != nullptr && default_payload != nullptr && payload_len <= kMaxPayloadBytes) {
            std::memcpy(out_payload, default_payload, payload_len);
        }
        return NvsLoadStatus::IoError;
    }

    const uint32_t total_pages = ports_.sector_count * kPagesPerSector;
    bool found = false;
    uint32_t best_seq = 0u;
    std::array<uint8_t, kPageBytes> best_page{};
    std::array<uint8_t, kPageBytes> page{};

    for (uint32_t p = 0u; p < total_pages; ++p) {
        if (!ports_.read(p * kPageBytes, page.data(), page.size(), ports_.context)) {
            if (default_payload != nullptr) {
                std::memcpy(out_payload, default_payload, payload_len);
            }
            return NvsLoadStatus::IoError;
        }
        uint32_t seq = 0u;
        if (decode_valid_page(page, record_tag, payload_len, seq) && (!found || seq > best_seq)) {
            found = true;
            best_seq = seq;
            best_page = page;
        }
    }

    if (!found) {
        if (default_payload != nullptr) {
            std::memcpy(out_payload, default_payload, payload_len);
        }
        return NvsLoadStatus::FallbackDefault;
    }

    std::memcpy(out_payload, best_page.data() + 16u, payload_len);
    return NvsLoadStatus::Ok;
}

bool NvsWearRing::save(
    uint32_t record_tag,
    const uint8_t *payload,
    size_t payload_len
) {
    if (payload == nullptr || payload_len == 0u || payload_len > kMaxPayloadBytes ||
        ports_.read == nullptr || ports_.erase_sector == nullptr || ports_.program_page == nullptr ||
        ports_.sector_count == 0u) {
        return false;
    }

    const uint32_t total_pages = ports_.sector_count * kPagesPerSector;
    bool found_valid = false;
    uint32_t best_seq = 0u;
    uint32_t best_page_idx = 0u;
    std::array<uint8_t, kPageBytes> page{};

    for (uint32_t p = 0u; p < total_pages; ++p) {
        if (!ports_.read(p * kPageBytes, page.data(), page.size(), ports_.context)) {
            return false;
        }
        uint32_t seq = 0u;
        if (decode_valid_page(page, record_tag, payload_len, seq) && (!found_valid || seq > best_seq)) {
            found_valid = true;
            best_seq = seq;
            best_page_idx = p;
        }
    }

    const uint32_t next_seq = found_valid ? (best_seq + 1u) : 1u;
    if (next_seq == 0u) {
        return false;
    }

    uint32_t target_page = 0u;
    bool found_erased = false;
    const uint32_t start_search = found_valid ? ((best_page_idx + 1u) % total_pages) : 0u;
    for (uint32_t step = 0u; step < total_pages; ++step) {
        const uint32_t candidate = (start_search + step) % total_pages;
        if (!ports_.read(candidate * kPageBytes, page.data(), page.size(), ports_.context)) {
            return false;
        }
        if (page_is_erased(page)) {
            target_page = candidate;
            found_erased = true;
            break;
        }
    }

    if (!found_erased) {
        const uint32_t current_sector = found_valid ? (best_page_idx / kPagesPerSector) : 0u;
        const uint32_t target_sector = (ports_.sector_count > 1u)
                                           ? ((current_sector + 1u) % ports_.sector_count)
                                           : 0u;
        if (!ports_.erase_sector(target_sector, ports_.context)) {
            return false;
        }
        target_page = target_sector * kPagesPerSector;
    }

    std::array<uint8_t, kPageBytes> out_page{};
    write_u32_le(out_page.data() + 0u, kRecordMagic);
    write_u16_le(out_page.data() + 4u, kRecordVersion);
    write_u16_le(out_page.data() + 6u, static_cast<uint16_t>(payload_len));
    write_u32_le(out_page.data() + 8u, record_tag);
    write_u32_le(out_page.data() + 12u, next_seq);
    std::memcpy(out_page.data() + 16u, payload, payload_len);
    const uint32_t crc = ds5::wake_on_lan::crc32_seeded(out_page.data(), 252u, 0u);
    write_u32_le(out_page.data() + 252u, crc);

    return ports_.program_page(target_page * kPageBytes, out_page.data(), out_page.size(), ports_.context);
}

} // namespace ds5::nvs_wear
