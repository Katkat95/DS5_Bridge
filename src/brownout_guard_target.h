#pragma once

#include <cstdint>

#include "brownout_guard.h"

namespace ds5::brownout {

void brownout_guard_init();
void brownout_guard_poll(uint32_t now_us);
const BrownoutSnapshot &brownout_guard_snapshot();

} // namespace ds5::brownout
