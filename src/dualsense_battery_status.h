#ifndef DS5_BRIDGE_DUALSENSE_BATTERY_STATUS_H
#define DS5_BRIDGE_DUALSENSE_BATTERY_STATUS_H

#include <cstdint>

namespace ds5::dualsense_battery {

constexpr uint8_t kUnknownPercent = 0xff;
constexpr uint8_t kPowerDischarging = 0x00;
constexpr uint8_t kPowerCharging = 0x01;
constexpr uint8_t kPowerFull = 0x02;
constexpr uint8_t kCriticalSafetyThresholdPercent = 5;
constexpr uint8_t kLowBatteryAlertThresholdPercent = 15;

struct Reading {
    uint8_t percent = kUnknownPercent;
    uint8_t raw_power_state = kPowerDischarging;
};

inline bool is_charging_or_full(const Reading &reading) noexcept {
    return reading.raw_power_state == kPowerCharging || reading.raw_power_state == kPowerFull;
}

inline bool is_low_battery_led_alert(const Reading &reading) noexcept {
    return !is_charging_or_full(reading)
        && reading.percent != kUnknownPercent
        && reading.percent < kLowBatteryAlertThresholdPercent;
}

inline bool is_critical_safety_active(const Reading &reading) noexcept {
    return !is_charging_or_full(reading)
        && reading.percent != kUnknownPercent
        && reading.percent < kCriticalSafetyThresholdPercent;
}

inline uint8_t scale_actuator_for_critical_battery(uint8_t raw_value, const Reading &reading) noexcept {
    if (!is_critical_safety_active(reading)) {
        return raw_value;
    }
    return static_cast<uint8_t>((static_cast<uint16_t>(raw_value) * 25u + 50u) / 100u);
}

inline Reading decode_status(uint8_t status) {
    Reading reading{};
    const uint8_t capacity = status & 0x0f;
    reading.raw_power_state = static_cast<uint8_t>((status >> 4) & 0x0f);

    switch (reading.raw_power_state) {
    case kPowerDischarging:
    case kPowerCharging:
    // State 2 means external power, not necessarily a full charge; its
    // capacity bits stay valid, so it is decoded like the others.
    case kPowerFull:
        if (capacity <= 10) {
            reading.percent = static_cast<uint8_t>(
                capacity == 10 ? 100 : capacity * 10 + 5);
        }
        break;
    default:
        // Fault and unknown power states do not carry a reliable capacity.
        break;
    }

    return reading;
}

} // namespace ds5::dualsense_battery

#endif // DS5_BRIDGE_DUALSENSE_BATTERY_STATUS_H
