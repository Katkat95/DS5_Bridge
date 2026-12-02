#ifndef DS5_BRIDGE_RX_USB_JITTER_TRACKER_H
#define DS5_BRIDGE_RX_USB_JITTER_TRACKER_H

#include <cstdint>

namespace ds5 {

struct RxUsbJitterSnapshot {
    uint32_t sample_count = 0;
    uint32_t last_latency_us = 0;
    uint32_t min_latency_us = 0;
    uint32_t max_latency_us = 0;
    uint32_t last_jitter_us = 0;
    uint32_t peak_jitter_us = 0;
    uint32_t ema_jitter_us = 0;
};

// Measures RX->USB transport latency and inter-packet jitter using the
// monotonic 32-bit microsecond bridge clock (wrap-safe, zero-allocation,
// integer-only).
class RxUsbJitterTracker {
public:
    void reset() noexcept {
        snapshot_ = RxUsbJitterSnapshot{};
        ema_jitter_q4_ = 0;
        has_prev_latency_ = false;
        prev_latency_us_ = 0;
    }

    void record_transfer(uint32_t rx_timestamp_us, uint32_t usb_tx_timestamp_us) noexcept {
        const int32_t signed_delta = static_cast<int32_t>(usb_tx_timestamp_us - rx_timestamp_us);
        if (signed_delta < 0) {
            return;
        }
        const uint32_t latency_us = static_cast<uint32_t>(signed_delta);

        if (snapshot_.sample_count == 0) {
            snapshot_.min_latency_us = latency_us;
            snapshot_.max_latency_us = latency_us;
        } else {
            if (latency_us < snapshot_.min_latency_us) {
                snapshot_.min_latency_us = latency_us;
            }
            if (latency_us > snapshot_.max_latency_us) {
                snapshot_.max_latency_us = latency_us;
            }
        }

        uint32_t jitter_us = 0;
        if (has_prev_latency_) {
            jitter_us = (latency_us >= prev_latency_us_)
                ? (latency_us - prev_latency_us_)
                : (prev_latency_us_ - latency_us);
            if (jitter_us > snapshot_.peak_jitter_us) {
                snapshot_.peak_jitter_us = jitter_us;
            }
            // Integer EMA with alpha = 1/8 in Q4 fixed-point.
            const uint32_t sample_q4 = jitter_us << 4;
            ema_jitter_q4_ = (ema_jitter_q4_ * 7u + sample_q4 + 4u) >> 3;
            snapshot_.ema_jitter_us = (ema_jitter_q4_ + 8u) >> 4;
        } else {
            has_prev_latency_ = true;
        }

        prev_latency_us_ = latency_us;
        snapshot_.last_latency_us = latency_us;
        snapshot_.last_jitter_us = jitter_us;
        if (snapshot_.sample_count < 0xFFFFFFFFu) {
            ++snapshot_.sample_count;
        }
    }

    [[nodiscard]] RxUsbJitterSnapshot snapshot() const noexcept {
        return snapshot_;
    }

private:
    RxUsbJitterSnapshot snapshot_{};
    uint32_t ema_jitter_q4_ = 0;
    uint32_t prev_latency_us_ = 0;
    bool has_prev_latency_ = false;
};

} // namespace ds5

#endif // DS5_BRIDGE_RX_USB_JITTER_TRACKER_H
