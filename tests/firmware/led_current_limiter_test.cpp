#include <cstdint>
#include <cstdio>

#include "controller_output_policy.h"
#include "dualsense_battery_status.h"
#include "dualsense_output.h"

#define CHECK(condition)                                                                   \
    do {                                                                                   \
        if (!(condition)) {                                                                \
            std::fprintf(stderr, "led_current_limiter check failed at %d: %s\n",           \
                         __LINE__, #condition);                                            \
            return 1;                                                                      \
        }                                                                                  \
    } while (false)

int main() {
    using namespace ds5::output;
    using namespace ds5::dualsense_battery;

    // 1. Charging / USB power allows full RGB brightness and high player LEDs.
    controller_output_policy_set_battery_status(10u, kPowerCharging);
    uint8_t payload[kCommonPayloadSize]{};
    payload[kValidFlag1Offset] = kFlag1LightbarControlEnable | kFlag1PlayerIndicatorControlEnable;
    payload[kLedBrightnessOffset] = 0u; // High
    payload[kPlayerLedsOffset] = 0x2Fu; // instant + 4 LEDs
    payload[kLightbarRedOffset] = 255u;
    payload[kLightbarGreenOffset] = 255u;
    payload[kLightbarBlueOffset] = 255u;
    controller_output_policy_apply_led_current_limit_payload(payload, sizeof(payload));
    CHECK(payload[kLightbarRedOffset] == 255u);
    CHECK(payload[kLightbarGreenOffset] == 255u);
    CHECK(payload[kLightbarBlueOffset] == 255u);
    CHECK(payload[kLedBrightnessOffset] == 0u);
    CHECK(payload[kPlayerLedsOffset] == 0x2Fu);

    // 2. Normal discharging battery (80%) caps total RGB current sum to <= 480.
    controller_output_policy_set_battery_status(80u, kPowerDischarging);
    payload[kLightbarRedOffset] = 255u;
    payload[kLightbarGreenOffset] = 255u;
    payload[kLightbarBlueOffset] = 255u;
    controller_output_policy_apply_led_current_limit_payload(payload, sizeof(payload));
    const uint16_t normal_sum =
        static_cast<uint16_t>(payload[kLightbarRedOffset])
        + static_cast<uint16_t>(payload[kLightbarGreenOffset])
        + static_cast<uint16_t>(payload[kLightbarBlueOffset]);
    CHECK(normal_sum <= kLedMaxRgbSumBatteryNormal);
    CHECK(payload[kLedBrightnessOffset] == 0u);

    // 3. Low battery (10% discharging) scales intensity to 35%, caps sum <= 210, dims player LEDs to Low (2).
    controller_output_policy_set_battery_status(10u, kPowerDischarging);
    payload[kLedBrightnessOffset] = 0u;
    payload[kPlayerLedsOffset] = 0x2Fu;
    payload[kLightbarRedOffset] = 200u;
    payload[kLightbarGreenOffset] = 100u;
    payload[kLightbarBlueOffset] = 200u;
    controller_output_policy_apply_led_current_limit_payload(payload, sizeof(payload));
    const uint16_t low_sum =
        static_cast<uint16_t>(payload[kLightbarRedOffset])
        + static_cast<uint16_t>(payload[kLightbarGreenOffset])
        + static_cast<uint16_t>(payload[kLightbarBlueOffset]);
    CHECK(low_sum <= kLedMaxRgbSumBatteryLow);
    CHECK(payload[kLedBrightnessOffset] == 2u);
    CHECK(payload[kPlayerLedsOffset] == 0x2Fu);

    // 4. Critical battery (3% discharging) scales intensity to 15%, caps sum <= 90, reduces player LEDs to 1 LED.
    controller_output_policy_set_battery_status(3u, kPowerDischarging);
    payload[kLedBrightnessOffset] = 0u;
    payload[kPlayerLedsOffset] = 0x2Fu;
    payload[kLightbarRedOffset] = 255u;
    payload[kLightbarGreenOffset] = 255u;
    payload[kLightbarBlueOffset] = 255u;
    controller_output_policy_apply_led_current_limit_payload(payload, sizeof(payload));
    const uint16_t crit_sum =
        static_cast<uint16_t>(payload[kLightbarRedOffset])
        + static_cast<uint16_t>(payload[kLightbarGreenOffset])
        + static_cast<uint16_t>(payload[kLightbarBlueOffset]);
    CHECK(crit_sum <= kLedMaxRgbSumBatteryCritical);
    CHECK(payload[kLedBrightnessOffset] == 2u);
    CHECK((payload[kPlayerLedsOffset] & 0x20u) != 0);
    const uint8_t led_mask = static_cast<uint8_t>(payload[kPlayerLedsOffset] & 0x1Fu);
    CHECK(led_mask != 0u && (led_mask & (led_mask - 1u)) == 0u); // At most 1 LED bit set

    std::printf("led_current_limiter_test passed\n");
    return 0;
}
