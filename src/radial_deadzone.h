#ifndef DS5_BRIDGE_RADIAL_DEADZONE_H
#define DS5_BRIDGE_RADIAL_DEADZONE_H

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace ds5::radial_deadzone {

inline constexpr uint8_t kMaxPercent = 50;
inline constexpr uint8_t kMaxOuterPercent = 50;
inline constexpr uint8_t kNeutral = 128;
inline constexpr uint16_t kDefaultQuadrantGainMilli = 1000;
inline constexpr uint16_t kMinQuadrantGainMilli = 500;
inline constexpr uint16_t kMaxQuadrantGainMilli = 1500;
inline constexpr int8_t kMaxCenterOffset = 20;

struct StickPosition {
    uint8_t x;
    uint8_t y;
};

struct StickCalibrationConfig {
    uint8_t inner_deadzone_percent = 0;
    uint8_t outer_deadzone_percent = 0;
    int8_t center_offset_x = 0;
    int8_t center_offset_y = 0;
    // Per-quadrant radial gain in permille [500..1500]:
    // 0: (+X, +Y), 1: (-X, +Y), 2: (-X, -Y), 3: (+X, -Y).
    uint16_t quadrant_gain_milli[4] = {
        kDefaultQuadrantGainMilli,
        kDefaultQuadrantGainMilli,
        kDefaultQuadrantGainMilli,
        kDefaultQuadrantGainMilli,
    };
};

inline uint8_t quadrant_index(float x, float y) {
    if (x >= 0.0f) {
        return y >= 0.0f ? 0u : 3u;
    }
    return y >= 0.0f ? 1u : 2u;
}

inline float byte_to_unit(uint8_t value) {
    return value >= kNeutral
        ? static_cast<float>(static_cast<int16_t>(value) - kNeutral) / 127.0f
        : static_cast<float>(static_cast<int16_t>(value) - kNeutral) / 128.0f;
}

inline uint8_t unit_to_byte(float value) {
    const float clamped = std::clamp(value, -1.0f, 1.0f);
    const int32_t scaled = clamped >= 0.0f
        ? static_cast<int32_t>(std::lround(kNeutral + clamped * 127.0f))
        : static_cast<int32_t>(std::lround(kNeutral + clamped * 128.0f));
    return static_cast<uint8_t>(std::clamp<int32_t>(scaled, 0, 255));
}

inline StickPosition apply(uint8_t raw_x, uint8_t raw_y, uint8_t deadzone_percent) {
    const uint8_t percent = std::min(deadzone_percent, kMaxPercent);
    if (percent == 0) {
        return {raw_x, raw_y};
    }

    float x = byte_to_unit(raw_x);
    float y = byte_to_unit(raw_y);
    const float magnitude = std::min(1.0f, std::sqrt(x * x + y * y));
    const float deadzone = static_cast<float>(percent) / 100.0f;
    if (magnitude <= deadzone) {
        return {kNeutral, kNeutral};
    }

    const float output_magnitude = std::clamp(
        (magnitude - deadzone) / std::max(0.0001f, 1.0f - deadzone),
        0.0f,
        1.0f
    );
    const float scale = output_magnitude / magnitude;
    return {
        unit_to_byte(x * scale),
        unit_to_byte(y * scale)
    };
}

inline StickPosition apply_calibrated(
    uint8_t raw_x,
    uint8_t raw_y,
    const StickCalibrationConfig &config
) {
    const uint8_t inner_pct = std::min(config.inner_deadzone_percent, kMaxPercent);
    const uint8_t outer_pct = std::min(config.outer_deadzone_percent, kMaxOuterPercent);
    const int8_t offset_x = std::clamp(config.center_offset_x, static_cast<int8_t>(-kMaxCenterOffset), kMaxCenterOffset);
    const int8_t offset_y = std::clamp(config.center_offset_y, static_cast<int8_t>(-kMaxCenterOffset), kMaxCenterOffset);
    const bool unity_quadrants =
        config.quadrant_gain_milli[0] == kDefaultQuadrantGainMilli &&
        config.quadrant_gain_milli[1] == kDefaultQuadrantGainMilli &&
        config.quadrant_gain_milli[2] == kDefaultQuadrantGainMilli &&
        config.quadrant_gain_milli[3] == kDefaultQuadrantGainMilli;

    if (inner_pct == 0 && outer_pct == 0 && offset_x == 0 && offset_y == 0 && unity_quadrants) {
        return {raw_x, raw_y};
    }

    const float x = byte_to_unit(raw_x) - (static_cast<float>(offset_x) / 127.0f);
    const float y = byte_to_unit(raw_y) - (static_cast<float>(offset_y) / 127.0f);
    const float raw_magnitude = std::sqrt(x * x + y * y);
    if (raw_magnitude <= 0.0001f) {
        return {kNeutral, kNeutral};
    }

    const uint8_t q = quadrant_index(x, y);
    const uint16_t clamped_gain_milli = std::clamp(
        config.quadrant_gain_milli[q],
        kMinQuadrantGainMilli,
        kMaxQuadrantGainMilli
    );
    const float gain = static_cast<float>(clamped_gain_milli) / 1000.0f;
    const float compensated_magnitude = raw_magnitude * gain;

    const float inner = static_cast<float>(inner_pct) / 100.0f;
    const float outer_limit = std::max(inner + 0.05f, 1.0f - (static_cast<float>(outer_pct) / 100.0f));

    if (compensated_magnitude <= inner) {
        return {kNeutral, kNeutral};
    }

    const float output_magnitude = std::clamp(
        (compensated_magnitude - inner) / (outer_limit - inner),
        0.0f,
        1.0f
    );
    const float scale = output_magnitude / raw_magnitude;
    return {
        unit_to_byte(x * scale),
        unit_to_byte(y * scale)
    };
}

} // namespace ds5::radial_deadzone

#endif // DS5_BRIDGE_RADIAL_DEADZONE_H
