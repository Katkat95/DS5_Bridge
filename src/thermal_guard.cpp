#include "thermal_guard.h"

namespace ds5::thermal {
namespace {

uint8_t led_scale_for_level(ThermalLevel level) {
    switch (level) {
        case ThermalLevel::Nominal:
            return 100u;
        case ThermalLevel::Warm:
            return 50u;
        case ThermalLevel::Hot:
            return 20u;
        case ThermalLevel::Critical:
            return 0u;
    }
    return 100u;
}

ThermalLevel next_level_with_hysteresis(ThermalLevel current, int32_t temp_mc) {
    switch (current) {
        case ThermalLevel::Nominal:
            if (temp_mc >= kCriticalEnterMilliC) return ThermalLevel::Critical;
            if (temp_mc >= kHotEnterMilliC) return ThermalLevel::Hot;
            if (temp_mc >= kWarmEnterMilliC) return ThermalLevel::Warm;
            return ThermalLevel::Nominal;
        case ThermalLevel::Warm:
            if (temp_mc >= kCriticalEnterMilliC) return ThermalLevel::Critical;
            if (temp_mc >= kHotEnterMilliC) return ThermalLevel::Hot;
            if (temp_mc < kWarmExitMilliC) return ThermalLevel::Nominal;
            return ThermalLevel::Warm;
        case ThermalLevel::Hot:
            if (temp_mc >= kCriticalEnterMilliC) return ThermalLevel::Critical;
            if (temp_mc < kWarmExitMilliC) return ThermalLevel::Nominal;
            if (temp_mc < kHotExitMilliC) return ThermalLevel::Warm;
            return ThermalLevel::Hot;
        case ThermalLevel::Critical:
            if (temp_mc < kWarmExitMilliC) return ThermalLevel::Nominal;
            if (temp_mc < kHotExitMilliC) return ThermalLevel::Warm;
            if (temp_mc < kCriticalExitMilliC) return ThermalLevel::Hot;
            return ThermalLevel::Critical;
    }
    return ThermalLevel::Nominal;
}

} // namespace

int32_t adc_raw12_to_milli_c(uint16_t raw12) {
    // RP2350 internal temp sensor: V = raw * 3300 / 4096 (mV),
    // T_mC = 27000 - ((V_uV - 706000) * 1000) / 1721.
    const int64_t v_uv = (static_cast<int64_t>(raw12 & 0x0FFFu) * 3300000LL) / 4096LL;
    return static_cast<int32_t>(27000LL - (((v_uv - 706000LL) * 1000LL) / 1721LL));
}

void ThermalGuard::reset() noexcept {
    snapshot_ = ThermalGuardSnapshot{};
    last_poll_us_ = 0u;
    has_polled_ = false;
}

bool ThermalGuard::poll_due(uint32_t now_us) const noexcept {
    if (!has_polled_) {
        return true;
    }
    return static_cast<uint32_t>(now_us - last_poll_us_) >= kThermalPollIntervalUs;
}

ThermalGuardSnapshot ThermalGuard::update_from_milli_c(int32_t temp_milli_c, uint32_t now_us) noexcept {
    has_polled_ = true;
    last_poll_us_ = now_us;
    snapshot_.temp_milli_c = temp_milli_c;
    snapshot_.level = next_level_with_hysteresis(snapshot_.level, temp_milli_c);
    snapshot_.led_scale_percent = led_scale_for_level(snapshot_.level);
    snapshot_.shed_secondary_load = (snapshot_.level >= ThermalLevel::Hot);
    ++snapshot_.sample_count;
    return snapshot_;
}

ThermalGuardSnapshot ThermalGuard::update_from_adc(uint16_t raw12, uint32_t now_us) noexcept {
    return update_from_milli_c(adc_raw12_to_milli_c(raw12), now_us);
}

} // namespace ds5::thermal
