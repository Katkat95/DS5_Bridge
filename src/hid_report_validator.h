#pragma once

#include <cstdint>

#include "persona/host_persona.h"

namespace ds5::hid_validation {

enum class HidReportType : uint8_t {
    Invalid = 0,
    Input = 1,
    Output = 2,
    Feature = 3,
};

enum class HidReportValidationResult : uint8_t {
    Valid = 0,
    NullBuffer = 1,
    EmptyBuffer = 2,
    UnsupportedType = 3,
    InvalidReportId = 4,
    InvalidLength = 5,
    InvalidCrc32 = 6,
};

struct HidReportValidationStats {
    uint32_t rejected_incoming = 0;
    uint32_t rejected_outgoing = 0;
    HidReportValidationResult last_result = HidReportValidationResult::Valid;
    uint8_t last_rejected_report_id = 0;
    uint16_t last_rejected_length = 0;
};

HidReportValidationResult validate_hid_get_report(
    HostPersonaMode persona,
    uint8_t report_id,
    HidReportType report_type,
    const uint8_t *buffer,
    uint16_t reqlen
);

HidReportValidationResult validate_hid_set_report(
    HostPersonaMode persona,
    uint8_t report_id,
    HidReportType report_type,
    const uint8_t *buffer,
    uint16_t bufsize
);

HidReportValidationResult validate_bt_input_report(
    const uint8_t *buffer,
    uint16_t len
);

HidReportValidationResult validate_bt_input_report_crc32(
    uint8_t hid_header,
    const uint8_t *buffer,
    uint16_t len
);

void note_rejected_incoming(HidReportValidationResult result, uint8_t report_id, uint16_t len);
void note_rejected_outgoing(HidReportValidationResult result, uint8_t report_id, uint16_t len);
HidReportValidationStats get_validation_stats();
void reset_validation_stats();

} // namespace ds5::hid_validation
