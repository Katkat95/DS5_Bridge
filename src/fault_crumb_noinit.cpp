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
    if (g_prior_valid) {
        g_prior_crumb = g_noinit_crumb;
    } else {
        g_prior_crumb = FaultCrumbRecord{};
    }

    std::memset(&g_noinit_crumb, 0, sizeof(g_noinit_crumb));
    if (!g_prior_valid && watchdog_caused_reboot) {
        g_prior_crumb.magic = kFaultCrumbMagic;
        g_prior_crumb.version = kFaultCrumbVersion;
        g_prior_crumb.fault_kind = static_cast<uint8_t>(FaultKind::Watchdog);
        g_prior_crumb.watchdog_reason = 1u;
        fault_crumb_seal(g_prior_crumb);
        g_prior_valid = true;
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

const FaultCrumbRecord &fault_crumb_prior_record() {
    return g_prior_crumb;
}

} // namespace ds5::fault_crumb
