#pragma once

#include <cstdint>

namespace ds5::thermal {

constexpr uint32_t kThermalPollIntervalUs = 500000u; // 2 Hz low-frequency poll
constexpr int32_t kWarmEnterMilliC = 70000;
constexpr int32_t kWarmExitMilliC = 65000;
constexpr int32_t kHotEnterMilliC = 80000;
constexpr int32_t kHotExitMilliC = 75000;
constexpr int32_t kCriticalEnterMilliC = 90000;
constexpr int32_t kCriticalExitMilliC = 85000;

enum class ThermalLevel : uint8_t {
    Nominal = 0,
    Warm = 1,
    Hot = 2,
    Critical = 3,
};

struct ThermalGuardSnapshot {
    ThermalLevel level = ThermalLevel::Nominal;
    int32_t temp_milli_c = 25000;
    uint8_t led_scale_percent = 100u;
    bool shed_secondary_load = false;
    uint32_t sample_count = 0;
};

int32_t adc_raw12_to_milli_c(uint16_t raw12);

class ThermalGuard {
public:
    void reset() noexcept;
    bool poll_due(uint32_t now_us) const noexcept;
    ThermalGuardSnapshot update_from_milli_c(int32_t temp_milli_c, uint32_t now_us) noexcept;
    ThermalGuardSnapshot update_from_adc(uint16_t raw12, uint32_t now_us) noexcept;
    const ThermalGuardSnapshot &snapshot() const noexcept { return snapshot_; }

private:
    ThermalGuardSnapshot snapshot_{};
    uint32_t last_poll_us_ = 0u;
    bool has_polled_ = false;
};

} // namespace ds5::thermal
