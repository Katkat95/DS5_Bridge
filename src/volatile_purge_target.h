#pragma once

#include "volatile_purge.h"

namespace ds5::volatile_purge {

PurgeReport run_target_volatile_purge(PurgeReason reason);

} // namespace ds5::volatile_purge
