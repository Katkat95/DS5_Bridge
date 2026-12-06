#include <cassert>
#include <cstdint>

#include "hid_report_validator.h"
#include "wake_on_lan_crc32.h"

using ds5::hid_validation::HidReportType;
using ds5::hid_validation::HidReportValidationResult;
using ds5::hid_validation::get_validation_stats;
using ds5::hid_validation::note_rejected_incoming;
using ds5::hid_validation::note_rejected_outgoing;
using ds5::hid_validation::reset_validation_stats;
using ds5::hid_validation::validate_bt_input_report;
using ds5::hid_validation::validate_bt_input_report_crc32;
using ds5::hid_validation::validate_hid_get_report;
using ds5::hid_validation::validate_hid_set_report;

int main() {
    uint8_t buf[80]{};

    // Null & empty buffers
    assert(validate_hid_get_report(HostPersonaModeDualSense, 0x05, HidReportType::Feature, nullptr, 64)
           == HidReportValidationResult::NullBuffer);
    assert(validate_hid_get_report(HostPersonaModeDualSense, 0x05, HidReportType::Feature, buf, 0)
           == HidReportValidationResult::EmptyBuffer);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, nullptr, 63)
           == HidReportValidationResult::NullBuffer);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, buf, 0)
           == HidReportValidationResult::EmptyBuffer);
    assert(validate_bt_input_report(nullptr, 78) == HidReportValidationResult::NullBuffer);
    assert(validate_bt_input_report(buf, 0) == HidReportValidationResult::EmptyBuffer);

    // DualSense / DualSense Edge GET_REPORT
    assert(validate_hid_get_report(HostPersonaModeDualSense, 0x05, HidReportType::Feature, buf, 41)
           == HidReportValidationResult::Valid);
    assert(validate_hid_get_report(HostPersonaModeDualSenseEdge, 0x60, HidReportType::Feature, buf, 64)
           == HidReportValidationResult::Valid);
    assert(validate_hid_get_report(HostPersonaModeDualSense, 0x99, HidReportType::Feature, buf, 64)
           == HidReportValidationResult::InvalidReportId);
    assert(validate_hid_get_report(HostPersonaModeDualSense, 0x01, HidReportType::Input, buf, 64)
           == HidReportValidationResult::UnsupportedType);
    assert(validate_hid_get_report(HostPersonaModeXusb360, 0x05, HidReportType::Feature, buf, 64)
           == HidReportValidationResult::UnsupportedType);

    // DS4 GET_REPORT
    assert(validate_hid_get_report(HostPersonaModeDs4, 0x01, HidReportType::Input, buf, 64)
           == HidReportValidationResult::Valid);
    assert(validate_hid_get_report(HostPersonaModeDs4, 0x01, HidReportType::Input, buf, 63)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_get_report(HostPersonaModeDs4, 0x02, HidReportType::Input, buf, 64)
           == HidReportValidationResult::InvalidReportId);
    assert(validate_hid_get_report(HostPersonaModeDs4, 0x12, HidReportType::Feature, buf, 16)
           == HidReportValidationResult::Valid);
    assert(validate_hid_get_report(HostPersonaModeDs4, 0x77, HidReportType::Feature, buf, 16)
           == HidReportValidationResult::InvalidReportId);

    // DualSense SET_REPORT (Output with report_id == 0 -> buffer[0] == 0x02, 48..64 bytes)
    buf[0] = 0x02;
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x00, HidReportType::Invalid, buf, 48)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x00, HidReportType::Invalid, buf, 64)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x00, HidReportType::Invalid, buf, 47)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x00, HidReportType::Invalid, buf, 65)
           == HidReportValidationResult::InvalidLength);
    buf[0] = 0x03;
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x00, HidReportType::Invalid, buf, 48)
           == HidReportValidationResult::InvalidReportId);

    // DualSense SET_REPORT (Control Output with report_id == 0x02 -> 47..63 bytes)
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, buf, 47)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, buf, 63)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, buf, 46)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x02, HidReportType::Output, buf, 64)
           == HidReportValidationResult::InvalidLength);

    // DualSense SET_REPORT Feature
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x80, HidReportType::Feature, buf, 64)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x80, HidReportType::Feature, buf, 65)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_set_report(HostPersonaModeDualSense, 0x42, HidReportType::Feature, buf, 16)
           == HidReportValidationResult::InvalidReportId);

    // DS4 SET_REPORT
    buf[0] = 0x05;
    assert(validate_hid_set_report(HostPersonaModeDs4, 0x00, HidReportType::Invalid, buf, 11)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDs4, 0x00, HidReportType::Invalid, buf, 10)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_set_report(HostPersonaModeDs4, 0x05, HidReportType::Output, buf, 31)
           == HidReportValidationResult::Valid);
    assert(validate_hid_set_report(HostPersonaModeDs4, 0x08, HidReportType::Feature, buf, 2)
           == HidReportValidationResult::InvalidLength);
    assert(validate_hid_set_report(HostPersonaModeDs4, 0x08, HidReportType::Feature, buf, 3)
           == HidReportValidationResult::Valid);

    // Bluetooth Input reports
    buf[0] = 0x31;
    assert(validate_bt_input_report(buf, 78) == HidReportValidationResult::Valid);
    assert(validate_bt_input_report(buf, 77) == HidReportValidationResult::InvalidLength);
    assert(validate_bt_input_report(buf, 79) == HidReportValidationResult::InvalidLength);
    buf[0] = 0x11;
    assert(validate_bt_input_report(buf, 78) == HidReportValidationResult::Valid);
    buf[0] = 0x01;
    assert(validate_bt_input_report(buf, 10) == HidReportValidationResult::Valid);
    assert(validate_bt_input_report(buf, 9) == HidReportValidationResult::InvalidLength);
    buf[0] = 0x99;
    assert(validate_bt_input_report(buf, 78) == HidReportValidationResult::InvalidReportId);

    // Bluetooth 0x31 CRC-32 validation (0xA1 header + 78-byte report)
    uint8_t bt31[78]{};
    bt31[0] = 0x31;
    bt31[1] = 0x01; // seq
    bt31[2] = 0x80; // LX center
    bt31[3] = 0x80; // LY center
    const uint8_t hdr = 0xA1;
    const uint32_t seed = ds5::wake_on_lan::crc32_seeded(&hdr, 1u, 0u);
    const uint32_t crc = ds5::wake_on_lan::crc32_seeded(bt31, 74u, seed);
    bt31[74] = static_cast<uint8_t>(crc & 0xFFu);
    bt31[75] = static_cast<uint8_t>((crc >> 8) & 0xFFu);
    bt31[76] = static_cast<uint8_t>((crc >> 16) & 0xFFu);
    bt31[77] = static_cast<uint8_t>((crc >> 24) & 0xFFu);
    assert(validate_bt_input_report_crc32(0xA1, bt31, 78) == HidReportValidationResult::Valid);
    assert(validate_bt_input_report_crc32(0xA1, bt31, 77) == HidReportValidationResult::InvalidLength);
    assert(validate_bt_input_report_crc32(0xA1, bt31, 79) == HidReportValidationResult::InvalidLength);
    assert(validate_bt_input_report_crc32(0xA2, bt31, 78) == HidReportValidationResult::InvalidCrc32);
    bt31[10] ^= 0x01;
    assert(validate_bt_input_report_crc32(0xA1, bt31, 78) == HidReportValidationResult::InvalidCrc32);
    bt31[10] ^= 0x01;
    bt31[77] ^= 0x80;
    assert(validate_bt_input_report_crc32(0xA1, bt31, 78) == HidReportValidationResult::InvalidCrc32);

    // Stats tracking & reset
    reset_validation_stats();
    auto stats = get_validation_stats();
    assert(stats.rejected_incoming == 0 && stats.rejected_outgoing == 0);
    note_rejected_incoming(HidReportValidationResult::Valid, 0x02, 48);
    assert(get_validation_stats().rejected_incoming == 0);
    note_rejected_incoming(HidReportValidationResult::InvalidLength, 0x31, 77);
    note_rejected_outgoing(HidReportValidationResult::InvalidReportId, 0x99, 64);
    stats = get_validation_stats();
    assert(stats.rejected_incoming == 1);
    assert(stats.rejected_outgoing == 1);
    assert(stats.last_result == HidReportValidationResult::InvalidReportId);
    assert(stats.last_rejected_report_id == 0x99);
    assert(stats.last_rejected_length == 64);
    reset_validation_stats();
    assert(get_validation_stats().rejected_incoming == 0);

    return 0;
}
