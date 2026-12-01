#ifndef DS5_BRIDGE_HAPTICS_WATCHDOG_H
#define DS5_BRIDGE_HAPTICS_WATCHDOG_H

#include <cstdint>

namespace ds5::haptics_watchdog {

/**
 * Hardware safety watchdog (150-200 ms, default 175 ms) for haptic/rumble actuators.
 * Unlike the 250 ms Audio Haptics Replace producer lease, this watchdog guarantees
 * actuators are zeroed promptly if the USB host stalls, crashes, or disconnects abruptly.
 */
class HapticsWatchdog {
public:
    static constexpr uint32_t kDefaultTimeoutUs = 175'000;

    explicit constexpr HapticsWatchdog(uint32_t timeout_us = kDefaultTimeoutUs) noexcept
        : timeout_us_(timeout_us < 150'000 ? 150'000 : (timeout_us > 200'000 ? 200'000 : timeout_us)) {}

    void feed(uint32_t now_us) noexcept {
        active_ = true;
        tripped_ = false;
        last_feed_us_ = now_us;
    }

    // Returns true on the rising edge when the watchdog trips and actuators must be zeroed.
    bool poll(uint32_t now_us) noexcept {
        if (!active_ || tripped_) {
            return false;
        }
        if (static_cast<uint32_t>(now_us - last_feed_us_) >= timeout_us_) {
            tripped_ = true;
            active_ = false;
            return true;
        }
        return false;
    }

    void reset() noexcept {
        active_ = false;
        tripped_ = false;
        last_feed_us_ = 0;
    }

    bool is_active() const noexcept { return active_; }
    bool is_tripped() const noexcept { return tripped_; }
    uint32_t timeout_us() const noexcept { return timeout_us_; }

private:
    uint32_t timeout_us_;
    uint32_t last_feed_us_ = 0;
    bool active_ = false;
    bool tripped_ = false;
};

} // namespace ds5::haptics_watchdog

#endif // DS5_BRIDGE_HAPTICS_WATCHDOG_H
