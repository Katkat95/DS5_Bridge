#pragma once

#include <cstdint>

#include "thermal_guard.h"

namespace ds5::thermal {

void thermal_guard_init();
void thermal_guard_poll(uint32_t now_us);
const ThermalGuardSnapshot &thermal_guard_snapshot();

} // namespace ds5::thermal
