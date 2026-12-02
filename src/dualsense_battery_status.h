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
constexpr uint8_t kLedMediumBatteryThresholdPercent = 30;
constexpr uint16_t kLedMaxRgbSumUsbOrCharging = 765;
constexpr uint16_t kLedMaxRgbSumBatteryNormal = 480;
constexpr uint16_t kLedMaxRgbSumBatteryMedium = 360;
constexpr uint16_t kLedMaxRgbSumBatteryLow = 210;
constexpr uint16_t kLedMaxRgbSumBatteryCritical = 90;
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

inline uint8_t led_global_intensity_limit_percent(const Reading &reading) noexcept {
    if (is_charging_or_full(reading) || reading.percent == kUnknownPercent) {
        return 100u;
    }
    if (reading.percent < kCriticalSafetyThresholdPercent) {
        return 15u;
    }
    if (reading.percent < kLowBatteryAlertThresholdPercent) {
        return 35u;
    }
    if (reading.percent < kLedMediumBatteryThresholdPercent) {
        return 60u;
    }
    return 100u;
}

inline uint16_t led_max_rgb_sum_for_battery(const Reading &reading) noexcept {
    if (is_charging_or_full(reading) || reading.percent == kUnknownPercent) {
        return kLedMaxRgbSumUsbOrCharging;
    }
    if (reading.percent < kCriticalSafetyThresholdPercent) {
        return kLedMaxRgbSumBatteryCritical;
    }
    if (reading.percent < kLowBatteryAlertThresholdPercent) {
        return kLedMaxRgbSumBatteryLow;
    }
    if (reading.percent < kLedMediumBatteryThresholdPercent) {
        return kLedMaxRgbSumBatteryMedium;
    }
    return kLedMaxRgbSumBatteryNormal;
}

// DualSense led_brightness encoding: 0 = High, 1 = Medium, 2 = Low.
inline uint8_t min_player_led_dim_level(const Reading &reading) noexcept {
    if (is_charging_or_full(reading) || reading.percent == kUnknownPercent) {
        return 0u;
    }
    if (reading.percent < kLowBatteryAlertThresholdPercent) {
        return 2u;
    }
    if (reading.percent < kLedMediumBatteryThresholdPercent) {
        return 1u;
    }
    return 0u;
}

inline void apply_led_current_and_intensity_limit(
    uint8_t &r,
    uint8_t &g,
    uint8_t &b,
    uint8_t &led_brightness,
    uint8_t &player_leds,
    const Reading &reading
) noexcept {
    const uint8_t intensity_pct = led_global_intensity_limit_percent(reading);
    if (intensity_pct < 100u) {
        r = static_cast<uint8_t>((static_cast<uint16_t>(r) * intensity_pct + 50u) / 100u);
        g = static_cast<uint8_t>((static_cast<uint16_t>(g) * intensity_pct + 50u) / 100u);
        b = static_cast<uint8_t>((static_cast<uint16_t>(b) * intensity_pct + 50u) / 100u);
    }

    const uint16_t max_sum = led_max_rgb_sum_for_battery(reading);
    const uint16_t rgb_sum = static_cast<uint16_t>(r) + static_cast<uint16_t>(g) + static_cast<uint16_t>(b);
    if (rgb_sum > max_sum && rgb_sum > 0u) {
        r = static_cast<uint8_t>((static_cast<uint32_t>(r) * max_sum) / rgb_sum);
        g = static_cast<uint8_t>((static_cast<uint32_t>(g) * max_sum) / rgb_sum);
        b = static_cast<uint8_t>((static_cast<uint32_t>(b) * max_sum) / rgb_sum);
    }

    const uint8_t min_dim = min_player_led_dim_level(reading);
    if (led_brightness < min_dim) {
        led_brightness = min_dim;
    }

    if (is_critical_safety_active(reading)) {
        const uint8_t mask = static_cast<uint8_t>(player_leds & 0x1Fu);
        if (mask != 0u) {
            // Keep at most a single indicator LED active in critical battery mode.
            const uint8_t single_bit = static_cast<uint8_t>(mask & static_cast<uint8_t>(-static_cast<int8_t>(mask)));
            player_leds = static_cast<uint8_t>((player_leds & static_cast<uint8_t>(~0x1Fu)) | single_bit);
        }
    }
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
