#pragma once

#include <cstdint>

namespace ds5::fault_crumb {

constexpr uint32_t kFaultCrumbMagic = 0x46435242u; // 'FCRB'
constexpr uint16_t kFaultCrumbVersion = 1u;

enum class FaultKind : uint8_t {
    None = 0,
    HardFault = 1,
    MemManage = 2,
    Watchdog = 3,
    UsageFault = 4,
};

enum class NoInitIntegrityStatus : uint8_t {
    Empty = 0,
    Valid = 1,
    Corrupt = 2,
    SynthesizedWatchdog = 3,
};

struct alignas(32) FaultCrumbRecord {
    uint32_t magic = 0;
    uint16_t version = 0;
    uint8_t fault_kind = 0;
    uint8_t core_id = 0;
    uint32_t cfsr = 0;
    uint32_t hfsr = 0;
    uint32_t mmfar = 0;
    uint32_t bfar = 0;
    uint32_t pc = 0;
    uint32_t lr = 0;
    uint32_t sp = 0;
    uint32_t psr = 0;
    uint32_t watchdog_reason = 0;
    uint32_t reserved[3]{};
    uint32_t crc32 = 0;
};

static_assert(sizeof(FaultCrumbRecord) == 64u);

void fault_crumb_seal(FaultCrumbRecord &record);
bool fault_crumb_verify(const FaultCrumbRecord &record);

void fault_crumb_boot_capture(bool watchdog_caused_reboot);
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
);
bool fault_crumb_prior_valid();
bool fault_crumb_prior_sram_corrupt();
NoInitIntegrityStatus fault_crumb_prior_integrity();
const FaultCrumbRecord &fault_crumb_prior_record();
const char *fault_kind_name(FaultKind kind);

// Writes no-init SRAM integrity flags into buffer[7] (bits 0x04/0x08) and the
// structured fault crumb into buffer[23..60] of the 64-byte RESET_EVIDENCE payload.
void fault_crumb_write_reset_evidence_tail(uint8_t *buffer, uint16_t buffer_len);

} // namespace ds5::fault_crumb
