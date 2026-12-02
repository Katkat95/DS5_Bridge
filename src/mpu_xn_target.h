#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::mpu_xn {

bool arm_core0_sram_data_xn();
bool arm_core1_sram_data_xn(uintptr_t guard_base, size_t guard_bytes);

} // namespace ds5::mpu_xn
