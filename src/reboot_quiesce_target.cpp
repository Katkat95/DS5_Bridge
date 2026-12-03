#include "reboot_quiesce_target.h"

#include "boot/picoboot_constants.h"
#include "debug_config.h"
#include "firmware_log.h"
#include "hardware/regs/dma.h"
#include "hardware/structs/dma.h"
#include "pico/bootrom.h"
#include "pico/cyw43_arch.h"
#include "pico/multicore.h"
#include "pico/platform.h"
#include "reboot_quiesce.h"
#include "tusb.h"
#include "volatile_purge_target.h"

namespace ds5::quiesce {
namespace {

constexpr uint64_t kCore1PauseTimeoutUs = 50000u;

bool target_flush_buffers(void *) {
    if (tud_inited()) {
        tud_task();
    }
#if DS5_DEBUG_LOGS_ENABLED
    firmware_log_flush_live();
#endif
    return true;
}

bool target_shutdown_radio(void *) {
    cyw43_arch_deinit();
    return true;
}

bool target_stop_dma(void *) {
    dma_hw->abort = 0xFFFFu;
    while (dma_hw->abort != 0u) {
        tight_loop_contents();
    }
    return true;
}

bool target_pause_core1(void *) {
    if (!multicore_lockout_victim_is_initialized(1u)) {
        return true;
    }
    return multicore_lockout_start_timeout_us(kCore1PauseTimeoutUs);
}

} // namespace

void run_target_quiesce() {
    const QuiescePorts ports{
        .context = nullptr,
        .flush_buffers = target_flush_buffers,
        .shutdown_radio = target_shutdown_radio,
        .stop_dma = target_stop_dma,
        .pause_core1 = target_pause_core1,
    };
    (void)execute_quiesce_sequence(ports);
    (void)ds5::volatile_purge::run_target_volatile_purge(ds5::volatile_purge::PurgeReason::SoftwareReset);
}

[[noreturn]] void quiesce_and_reboot_to_slot(uint32_t slot_xip_address) {
    run_target_quiesce();
    (void)rom_reboot(
        REBOOT2_FLAG_REBOOT_TYPE_FLASH_UPDATE | REBOOT2_FLAG_NO_RETURN_ON_SUCCESS,
        10u,
        slot_xip_address,
        0u);
    while (true) {
        tight_loop_contents();
    }
}

} // namespace ds5::quiesce
