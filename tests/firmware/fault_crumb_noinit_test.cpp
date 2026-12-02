#include <cassert>
#include <cstdint>

#include "fault_crumb_noinit.h"

using ds5::fault_crumb::FaultCrumbRecord;
using ds5::fault_crumb::FaultKind;
using ds5::fault_crumb::fault_crumb_boot_capture;
using ds5::fault_crumb::fault_crumb_prior_record;
using ds5::fault_crumb::fault_crumb_prior_valid;
using ds5::fault_crumb::fault_crumb_record_cpu_fault;
using ds5::fault_crumb::fault_crumb_seal;
using ds5::fault_crumb::fault_crumb_verify;

int main() {
    FaultCrumbRecord rec{};
    rec.fault_kind = static_cast<uint8_t>(FaultKind::MemManage);
    rec.core_id = 1u;
    rec.cfsr = 0x00000082u;
    rec.mmfar = 0x20010010u;
    rec.pc = 0x20001234u;
    fault_crumb_seal(rec);
    assert(fault_crumb_verify(rec));

    // Bit-flip invalidates CRC-32.
    rec.mmfar ^= 0x10u;
    assert(!fault_crumb_verify(rec));

    // Record HardFault into no-init storage and capture across simulated warm reboot.
    fault_crumb_record_cpu_fault(
        FaultKind::HardFault,
        0u,
        0x11112222u,
        0x40000000u,
        0x00000000u,
        0x200803f0u,
        0x10001234u,
        0x10001001u,
        0x20080400u,
        0x01000000u);
    fault_crumb_boot_capture(false);
    assert(fault_crumb_prior_valid());
    assert(fault_crumb_prior_record().fault_kind == static_cast<uint8_t>(FaultKind::HardFault));
    assert(fault_crumb_prior_record().bfar == 0x200803f0u);

    // Subsequent clean boot has no retained fault.
    fault_crumb_boot_capture(false);
    assert(!fault_crumb_prior_valid());

    // Watchdog reboot without prior CPU fault synthesizes Watchdog crumb.
    fault_crumb_boot_capture(true);
    assert(fault_crumb_prior_valid());
    assert(fault_crumb_prior_record().fault_kind == static_cast<uint8_t>(FaultKind::Watchdog));
    return 0;
}
