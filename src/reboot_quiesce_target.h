#pragma once

#include <cstdint>

namespace ds5::quiesce {

void run_target_quiesce();
[[noreturn]] void quiesce_and_reboot_to_slot(uint32_t slot_xip_address);

} // namespace ds5::quiesce
