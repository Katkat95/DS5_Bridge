#pragma once

#include <cstddef>
#include <cstdint>

namespace ds5::stack_guard {

bool arm_core0_stack_guard();
bool arm_core1_stack_guard(uintptr_t guard_base, size_t guard_bytes, uintptr_t stack_base);

} // namespace ds5::stack_guard
