#ifndef DS5_BRIDGE_MICRO_DRIFT_GUARD_H
#define DS5_BRIDGE_MICRO_DRIFT_GUARD_H

#include <algorithm>
#include <cstdint>

namespace ds5::micro_drift_guard {

inline constexpr uint8_t kNeutral = 128;
inline constexpr uint8_t kDefaultWindowRadius = 6;
inline constexpr uint8_t kMaxWindowRadius = 16;
inline constexpr uint16_t kDefaultSettleSamples = 64;
inline constexpr uint16_t kMinSettleSamples = 8;
inline constexpr uint16_t kMaxSettleSamples = 512;

struct StickSample {
    uint8_t x;
    uint8_t y;
};

struct MicroDriftGuardConfig {
    bool enabled = false;
    uint8_t window_radius = kDefaultWindowRadius;
    uint16_t settle_samples = kDefaultSettleSamples;
};

// Lightweight dynamic micro-drift guard (integer-only, zero-allocation).
// When disabled, process() is an instantaneous raw-signal passthrough.
class MicroDriftGuard {
public:
    void reset() noexcept {
        learned_bias_x_ = 0;
        learned_bias_y_ = 0;
        stable_count_ = 0;
        last_x_ = kNeutral;
        last_y_ = kNeutral;
        has_last_ = false;
    }

    void configure(const MicroDriftGuardConfig &config) noexcept {
        const bool was_enabled = config_.enabled;
        config_.enabled = config.enabled;
        config_.window_radius = std::clamp<uint8_t>(config.window_radius, 1u, kMaxWindowRadius);
        config_.settle_samples = std::clamp<uint16_t>(config.settle_samples, kMinSettleSamples, kMaxSettleSamples);
        if (!config_.enabled && was_enabled) {
            reset();
        }
    }

    void set_enabled(bool enabled) noexcept {
        if (config_.enabled == enabled) {
            return;
        }
        config_.enabled = enabled;
        if (!enabled) {
            reset();
        }
    }

    [[nodiscard]] bool enabled() const noexcept { return config_.enabled; }
    [[nodiscard]] int8_t learned_bias_x() const noexcept { return learned_bias_x_; }
    [[nodiscard]] int8_t learned_bias_y() const noexcept { return learned_bias_y_; }

    [[nodiscard]] StickSample process(uint8_t raw_x, uint8_t raw_y) noexcept {
        if (!config_.enabled) {
            return {raw_x, raw_y};
        }

        const int16_t dx = static_cast<int16_t>(raw_x) - kNeutral;
        const int16_t dy = static_cast<int16_t>(raw_y) - kNeutral;
        const int16_t radius = static_cast<int16_t>(config_.window_radius);

        if (abs_i16(dx) <= radius && abs_i16(dy) <= radius) {
            if (has_last_ &&
                abs_i16(static_cast<int16_t>(raw_x) - last_x_) <= 1 &&
                abs_i16(static_cast<int16_t>(raw_y) - last_y_) <= 1) {
                if (stable_count_ < config_.settle_samples) {
                    ++stable_count_;
                } else {
                    if (learned_bias_x_ < dx) {
                        ++learned_bias_x_;
                    } else if (learned_bias_x_ > dx) {
                        --learned_bias_x_;
                    }
                    if (learned_bias_y_ < dy) {
                        ++learned_bias_y_;
                    } else if (learned_bias_y_ > dy) {
                        --learned_bias_y_;
                    }
                    stable_count_ = 0;
                }
            } else {
                stable_count_ = 0;
            }
        } else {
            stable_count_ = 0;
        }

        last_x_ = raw_x;
        last_y_ = raw_y;
        has_last_ = true;

        const int16_t corr_x = static_cast<int16_t>(raw_x) - learned_bias_x_;
        const int16_t corr_y = static_cast<int16_t>(raw_y) - learned_bias_y_;
        if (abs_i16(corr_x - kNeutral) <= 1 && abs_i16(corr_y - kNeutral) <= 1 &&
            abs_i16(dx) <= radius && abs_i16(dy) <= radius) {
            return {kNeutral, kNeutral};
        }

        return {
            static_cast<uint8_t>(std::clamp<int16_t>(corr_x, 0, 255)),
            static_cast<uint8_t>(std::clamp<int16_t>(corr_y, 0, 255))
        };
    }

private:
    static int16_t abs_i16(int16_t v) noexcept {
        return v < 0 ? static_cast<int16_t>(-v) : v;
    }

    MicroDriftGuardConfig config_{};
    int8_t learned_bias_x_ = 0;
    int8_t learned_bias_y_ = 0;
    uint16_t stable_count_ = 0;
    uint8_t last_x_ = kNeutral;
    uint8_t last_y_ = kNeutral;
    bool has_last_ = false;
};

} // namespace ds5::micro_drift_guard

#endif // DS5_BRIDGE_MICRO_DRIFT_GUARD_H
