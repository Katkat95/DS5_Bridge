#include "thermal_guard_target.h"

#include "hardware/adc.h"
#include "pico/platform.h"

namespace ds5::thermal {
namespace {

ThermalGuard g_thermal_guard{};
bool g_adc_initialized = false;

} // namespace

void thermal_guard_init() {
    g_thermal_guard.reset();
    adc_init();
    adc_set_temp_sensor_enabled(true);
    g_adc_initialized = true;
}

void thermal_guard_poll(uint32_t now_us) {
    if (!g_adc_initialized || !g_thermal_guard.poll_due(now_us)) {
        return;
    }
    adc_select_input(ADC_TEMPERATURE_CHANNEL_NUM);
    const uint16_t raw = adc_read();
    (void)g_thermal_guard.update_from_adc(raw, now_us);
}

const ThermalGuardSnapshot &thermal_guard_snapshot() {
    return g_thermal_guard.snapshot();
}

} // namespace ds5::thermal
