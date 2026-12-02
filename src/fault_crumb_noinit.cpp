#include "fault_crumb_noinit.h"

#include <cstddef>
#include <cstring>

#include "wake_on_lan_crc32.h"

namespace ds5::fault_crumb {
namespace {

#if defined(LIB_PICO_PLATFORM)
__attribute__((section(".uninitialized_data.ds5_fault_crumb"))) FaultCrumbRecord g_noinit_crumb;
#else
FaultCrumbRecord g_noinit_crumb{};
#endif

FaultCrumbRecord g_prior_crumb{};
bool g_prior_valid = false;
bool g_prior_sram_corrupt = false;
NoInitIntegrityStatus g_prior_integrity = NoInitIntegrityStatus::Empty;

bool is_all_zero(const FaultCrumbRecord &record) {
    const auto *bytes = reinterpret_cast<const uint8_t *>(&record);
    for (size_t i = 0; i < sizeof(FaultCrumbRecord); ++i) {
        if (bytes[i] != 0u) {
            return false;
        }
    }
    return true;
}

void write_le32(uint8_t *dst, uint32_t value) {
    dst[0] = static_cast<uint8_t>(value & 0xFFu);
    dst[1] = static_cast<uint8_t>((value >> 8) & 0xFFu);
    dst[2] = static_cast<uint8_t>((value >> 16) & 0xFFu);
    dst[3] = static_cast<uint8_t>((value >> 24) & 0xFFu);
}

} // namespace

void fault_crumb_seal(FaultCrumbRecord &record) {
    record.magic = kFaultCrumbMagic;
    record.version = kFaultCrumbVersion;
    record.crc32 = ds5::wake_on_lan::crc32_seeded(
        reinterpret_cast<const uint8_t *>(&record),
        offsetof(FaultCrumbRecord, crc32),
        0u);
}

bool fault_crumb_verify(const FaultCrumbRecord &record) {
    if (record.magic != kFaultCrumbMagic || record.version != kFaultCrumbVersion) {
        return false;
    }
    if (record.fault_kind > static_cast<uint8_t>(FaultKind::UsageFault)) {
        return false;
    }
    const uint32_t expected_crc = ds5::wake_on_lan::crc32_seeded(
        reinterpret_cast<const uint8_t *>(&record),
        offsetof(FaultCrumbRecord, crc32),
        0u);
    return record.crc32 == expected_crc;
}

void fault_crumb_boot_capture(bool watchdog_caused_reboot) {
    g_prior_valid = fault_crumb_verify(g_noinit_crumb);
    g_prior_sram_corrupt = !g_prior_valid && !is_all_zero(g_noinit_crumb);
    if (g_prior_valid) {
        g_prior_crumb = g_noinit_crumb;
        g_prior_integrity = NoInitIntegrityStatus::Valid;
    } else {
        g_prior_crumb = FaultCrumbRecord{};
        g_prior_integrity = g_prior_sram_corrupt
            ? NoInitIntegrityStatus::Corrupt
            : NoInitIntegrityStatus::Empty;
    }

    std::memset(&g_noinit_crumb, 0, sizeof(g_noinit_crumb));
    if (!g_prior_valid && watchdog_caused_reboot) {
        g_prior_crumb.magic = kFaultCrumbMagic;
        g_prior_crumb.version = kFaultCrumbVersion;
        g_prior_crumb.fault_kind = static_cast<uint8_t>(FaultKind::Watchdog);
        g_prior_crumb.watchdog_reason = 1u;
        fault_crumb_seal(g_prior_crumb);
        g_prior_valid = true;
        g_prior_integrity = NoInitIntegrityStatus::SynthesizedWatchdog;
    }
}

void fault_crumb_record_cpu_fault(
    FaultKind kind,
    uint8_t core_id,
    uint32_t cfsr,
    uint32_t hfsr,
    uint32_t mmfar,
    uint32_t bfar,
    uint32_t pc,
    uint32_t lr,
    uint32_t sp,
    uint32_t psr
) {
    g_noinit_crumb = FaultCrumbRecord{};
    g_noinit_crumb.fault_kind = static_cast<uint8_t>(kind);
    g_noinit_crumb.core_id = core_id;
    g_noinit_crumb.cfsr = cfsr;
    g_noinit_crumb.hfsr = hfsr;
    g_noinit_crumb.mmfar = mmfar;
    g_noinit_crumb.bfar = bfar;
    g_noinit_crumb.pc = pc;
    g_noinit_crumb.lr = lr;
    g_noinit_crumb.sp = sp;
    g_noinit_crumb.psr = psr;
    fault_crumb_seal(g_noinit_crumb);
}

bool fault_crumb_prior_valid() {
    return g_prior_valid;
}

bool fault_crumb_prior_sram_corrupt() {
    return g_prior_sram_corrupt;
}

NoInitIntegrityStatus fault_crumb_prior_integrity() {
    return g_prior_integrity;
}

const FaultCrumbRecord &fault_crumb_prior_record() {
    return g_prior_crumb;
}

const char *fault_kind_name(FaultKind kind) {
    switch (kind) {
        case FaultKind::None: return "none";
        case FaultKind::HardFault: return "hardfault";
        case FaultKind::MemManage: return "memmanage";
        case FaultKind::Watchdog: return "watchdog";
        case FaultKind::UsageFault: return "usagefault";
    }
    return "unknown";
}

void fault_crumb_write_reset_evidence_tail(uint8_t *buffer, uint16_t buffer_len) {
    if (!buffer || buffer_len < 61u) {
        return;
    }
    if (g_prior_valid) {
        buffer[7] |= 0x04u;
    }
    if (g_prior_sram_corrupt) {
        buffer[7] |= 0x08u;
    }
    if (!g_prior_valid) {
        return;
    }
    buffer[23] = g_prior_crumb.fault_kind;
    buffer[24] = g_prior_crumb.core_id;
    write_le32(buffer + 25, g_prior_crumb.cfsr);
    write_le32(buffer + 29, g_prior_crumb.hfsr);
    write_le32(buffer + 33, g_prior_crumb.mmfar);
    write_le32(buffer + 37, g_prior_crumb.bfar);
    write_le32(buffer + 41, g_prior_crumb.pc);
    write_le32(buffer + 45, g_prior_crumb.lr);
    write_le32(buffer + 49, g_prior_crumb.sp);
    write_le32(buffer + 53, g_prior_crumb.psr);
    write_le32(buffer + 57, g_prior_crumb.watchdog_reason);
}

} // namespace ds5::fault_crumb
