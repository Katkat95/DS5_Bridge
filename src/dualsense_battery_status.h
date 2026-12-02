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
constexpr uint8_t kLowBatteryAlertClearPercent = 25;
constexpr uint8_t kBatteryConfirmSamples = 4;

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

// Filters DualSense battery percentage and power-state transitions using
// consecutive-sample confirmation plus Schmitt-trigger hysteresis on the
// low-battery alert state to eliminate oscillation near threshold boundaries.
class BatteryHysteresisFilter {
public:
    void reset() noexcept {
        filtered_ = Reading{};
        initialized_ = false;
        low_battery_alert_ = false;
        pending_percent_ = kUnknownPercent;
        pending_percent_count_ = 0u;
        pending_power_state_ = kPowerDischarging;
        pending_power_state_count_ = 0u;
    }

    Reading update(const Reading &raw) noexcept {
        if (!initialized_) {
            if (raw.percent == kUnknownPercent) {
                return filtered_;
            }
            filtered_ = raw;
            initialized_ = true;
            low_battery_alert_ = is_low_battery_led_alert(filtered_);
            return filtered_;
        }

        // Filter power state (e.g. Discharging <-> Charging flicker on loose USB).
        if (raw.raw_power_state == filtered_.raw_power_state) {
            pending_power_state_ = raw.raw_power_state;
            pending_power_state_count_ = 0u;
        } else {
            if (raw.raw_power_state == pending_power_state_) {
                if (pending_power_state_count_ < kBatteryConfirmSamples) {
                    ++pending_power_state_count_;
                }
            } else {
                pending_power_state_ = raw.raw_power_state;
                pending_power_state_count_ = 1u;
            }
            if (pending_power_state_count_ >= kBatteryConfirmSamples) {
                filtered_.raw_power_state = pending_power_state_;
                pending_power_state_count_ = 0u;
            }
        }

        // Filter percentage transitions (especially 10% step boundary jitter).
        if (raw.percent == filtered_.percent) {
            pending_percent_ = raw.percent;
            pending_percent_count_ = 0u;
        } else {
            if (raw.percent == pending_percent_) {
                if (pending_percent_count_ < kBatteryConfirmSamples) {
                    ++pending_percent_count_;
                }
            } else {
                pending_percent_ = raw.percent;
                pending_percent_count_ = 1u;
            }
            if (pending_percent_count_ >= kBatteryConfirmSamples) {
                filtered_.percent = pending_percent_;
                pending_percent_count_ = 0u;
            }
        }

        // Schmitt-trigger hysteresis for low-battery alert state.
        if (is_charging_or_full(filtered_)) {
            low_battery_alert_ = false;
        } else if (filtered_.percent != kUnknownPercent) {
            if (!low_battery_alert_ && filtered_.percent < kLowBatteryAlertThresholdPercent) {
                low_battery_alert_ = true;
            } else if (low_battery_alert_ && filtered_.percent >= kLowBatteryAlertClearPercent) {
                low_battery_alert_ = false;
            }
        }

        return filtered_;
    }

    Reading current() const noexcept { return filtered_; }
    bool low_battery_alert_active() const noexcept { return low_battery_alert_; }

private:
    Reading filtered_{};
    bool initialized_ = false;
    bool low_battery_alert_ = false;
    uint8_t pending_percent_ = kUnknownPercent;
    uint8_t pending_percent_count_ = 0u;
    uint8_t pending_power_state_ = kPowerDischarging;
    uint8_t pending_power_state_count_ = 0u;
};

} // namespace ds5::dualsense_battery

#endif // DS5_BRIDGE_DUALSENSE_BATTERY_STATUS_H
