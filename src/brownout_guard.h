#pragma once

#include <cstdint>

namespace ds5::brownout {

constexpr uint32_t kBrownoutHoldoffUs = 2000000u;

struct BrownoutSnapshot {
    bool bod_enabled = false;
    bool vout_ok = true;
    bool had_bor_at_boot = false;
    bool undervoltage_active = false;
    bool shed_local_leds = false;
    uint8_t actuator_scale_percent = 100u;
    uint32_t event_count = 0;
};

class BrownoutGuard {
public:
    void reset() noexcept;
    void set_had_bor_at_boot(bool had_bor) noexcept;
    BrownoutSnapshot evaluate(bool bod_enabled, bool vout_ok, uint32_t now_us) noexcept;
    const BrownoutSnapshot &snapshot() const noexcept { return snapshot_; }

private:
    BrownoutSnapshot snapshot_{};
    uint32_t last_fault_us_ = 0u;
    bool has_fault_ = false;
};

} // namespace ds5::brownout
