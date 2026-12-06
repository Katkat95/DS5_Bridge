#include "hid_report_validator.h"

#include "wake_on_lan_crc32.h"

namespace ds5::hid_validation {
namespace {

HidReportValidationStats g_stats{};

bool is_dualsense_family(HostPersonaMode persona) {
    return persona == HostPersonaModeDualSense || persona == HostPersonaModeDualSenseEdge;
}

bool is_known_dualsense_feature_id(uint8_t report_id) {
    switch (report_id) {
        case 0x05:
        case 0x08:
        case 0x09:
        case 0x20:
        case 0x60:
        case 0x61:
        case 0x62:
        case 0x80:
        case 0x81:
        case 0x82:
        case 0x83:
        case 0xf0:
        case 0xf1:
        case 0xf2:
            return true;
        default:
            return false;
    }
}

bool is_known_ds4_feature_id(uint8_t report_id) {
    switch (report_id) {
        case 0x02:
        case 0x04:
        case 0x05:
        case 0x08:
        case 0x12:
        case 0x13:
        case 0xa0:
        case 0xa3:
            return true;
        default:
            return false;
    }
}

} // namespace

HidReportValidationResult validate_hid_get_report(
    HostPersonaMode persona,
    uint8_t report_id,
    HidReportType report_type,
    const uint8_t *buffer,
    uint16_t reqlen
) {
    if (buffer == nullptr) {
        return HidReportValidationResult::NullBuffer;
    }
    if (reqlen == 0u) {
        return HidReportValidationResult::EmptyBuffer;
    }

    if (persona == HostPersonaModeDs4) {
        if (report_type == HidReportType::Input) {
            if (report_id != 0x01u) {
                return HidReportValidationResult::InvalidReportId;
            }
            return reqlen >= 64u ? HidReportValidationResult::Valid : HidReportValidationResult::InvalidLength;
        }
        if (report_type == HidReportType::Feature) {
            if (!is_known_ds4_feature_id(report_id)) {
                return HidReportValidationResult::InvalidReportId;
            }
            return HidReportValidationResult::Valid;
        }
        return HidReportValidationResult::UnsupportedType;
    }

    if (!is_dualsense_family(persona)) {
        return HidReportValidationResult::UnsupportedType;
    }

    if (report_type != HidReportType::Feature) {
        return HidReportValidationResult::UnsupportedType;
    }
    if (!is_known_dualsense_feature_id(report_id)) {
        return HidReportValidationResult::InvalidReportId;
    }
    return HidReportValidationResult::Valid;
}

HidReportValidationResult validate_hid_set_report(
    HostPersonaMode persona,
    uint8_t report_id,
    HidReportType report_type,
    const uint8_t *buffer,
    uint16_t bufsize
) {
    if (buffer == nullptr) {
        return HidReportValidationResult::NullBuffer;
    }
    if (bufsize == 0u) {
        return HidReportValidationResult::EmptyBuffer;
    }

    if (persona == HostPersonaModeDs4) {
        if (report_type == HidReportType::Feature) {
            if (!is_known_ds4_feature_id(report_id)) {
                return HidReportValidationResult::InvalidReportId;
            }
            if (report_id == 0x08u && bufsize < 3u) {
                return HidReportValidationResult::InvalidLength;
            }
            return HidReportValidationResult::Valid;
        }
        if (report_type == HidReportType::Output || report_type == HidReportType::Invalid) {
            if (report_id == 0u) {
                if (buffer[0] != 0x05u) {
                    return HidReportValidationResult::InvalidReportId;
                }
                return (bufsize >= 11u && bufsize <= 64u)
                    ? HidReportValidationResult::Valid
                    : HidReportValidationResult::InvalidLength;
            }
            if (report_id == 0x05u) {
                return (bufsize >= 10u && bufsize <= 63u)
                    ? HidReportValidationResult::Valid
                    : HidReportValidationResult::InvalidLength;
            }
            return HidReportValidationResult::InvalidReportId;
        }
        return HidReportValidationResult::UnsupportedType;
    }

    if (!is_dualsense_family(persona)) {
        return HidReportValidationResult::UnsupportedType;
    }

    if (report_type == HidReportType::Feature) {
        if (!is_known_dualsense_feature_id(report_id)) {
            return HidReportValidationResult::InvalidReportId;
        }
        return bufsize <= 64u
            ? HidReportValidationResult::Valid
            : HidReportValidationResult::InvalidLength;
    }

    if (report_type == HidReportType::Output || report_type == HidReportType::Invalid) {
        if (report_id == 0u) {
            if (buffer[0] != 0x02u) {
                return HidReportValidationResult::InvalidReportId;
            }
            return (bufsize >= 48u && bufsize <= 64u)
                ? HidReportValidationResult::Valid
                : HidReportValidationResult::InvalidLength;
        }
        if (report_id == 0x02u && report_type == HidReportType::Output) {
            return (bufsize >= 47u && bufsize <= 63u)
                ? HidReportValidationResult::Valid
                : HidReportValidationResult::InvalidLength;
        }
        return HidReportValidationResult::InvalidReportId;
    }

    return HidReportValidationResult::UnsupportedType;
}

HidReportValidationResult validate_bt_input_report(
    const uint8_t *buffer,
    uint16_t len
) {
    if (buffer == nullptr) {
        return HidReportValidationResult::NullBuffer;
    }
    if (len == 0u) {
        return HidReportValidationResult::EmptyBuffer;
    }

    const uint8_t report_id = buffer[0];
    switch (report_id) {
        case 0x01u:
            return len >= 10u
                ? HidReportValidationResult::Valid
                : HidReportValidationResult::InvalidLength;
        case 0x11u:
        case 0x31u:
            return len == 78u
                ? HidReportValidationResult::Valid
                : HidReportValidationResult::InvalidLength;
        default:
            return HidReportValidationResult::InvalidReportId;
    }
}

HidReportValidationResult validate_bt_input_report_crc32(
    uint8_t hid_header,
    const uint8_t *buffer,
    uint16_t len
) {
    const HidReportValidationResult base = validate_bt_input_report(buffer, len);
    if (base != HidReportValidationResult::Valid) {
        return base;
    }

    if (buffer[0] != 0x31u) {
        return HidReportValidationResult::Valid;
    }

    if (hid_header != 0xA1u || len != 78u) {
        return HidReportValidationResult::InvalidCrc32;
    }

    const uint32_t seed = ds5::wake_on_lan::crc32_seeded(&hid_header, 1u, 0u);
    const uint32_t computed = ds5::wake_on_lan::crc32_seeded(buffer, 74u, seed);
    const uint32_t expected =
        static_cast<uint32_t>(buffer[74]) |
        (static_cast<uint32_t>(buffer[75]) << 8) |
        (static_cast<uint32_t>(buffer[76]) << 16) |
        (static_cast<uint32_t>(buffer[77]) << 24);
    return computed == expected
        ? HidReportValidationResult::Valid
        : HidReportValidationResult::InvalidCrc32;
}

void note_rejected_incoming(HidReportValidationResult result, uint8_t report_id, uint16_t len) {
    if (result == HidReportValidationResult::Valid) {
        return;
    }
    ++g_stats.rejected_incoming;
    g_stats.last_result = result;
    g_stats.last_rejected_report_id = report_id;
    g_stats.last_rejected_length = len;
}

void note_rejected_outgoing(HidReportValidationResult result, uint8_t report_id, uint16_t len) {
    if (result == HidReportValidationResult::Valid) {
        return;
    }
    ++g_stats.rejected_outgoing;
    g_stats.last_result = result;
    g_stats.last_rejected_report_id = report_id;
    g_stats.last_rejected_length = len;
}

HidReportValidationStats get_validation_stats() {
    return g_stats;
}

void reset_validation_stats() {
    g_stats = HidReportValidationStats{};
}

} // namespace ds5::hid_validation
