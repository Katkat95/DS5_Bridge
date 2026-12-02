#pragma once

#include <algorithm>
#include <cstdint>

namespace ds5::usb_sof {

constexpr uint32_t kSofFrameModulus = 2048u;
constexpr uint32_t kSofNominalPeriodUs = 1000u;
constexpr int32_t kMaxDriftPpm = 5000;

struct UsbSofDisciplineSnapshot {
    bool sampled = false;
    bool bus_idle = false;
    bool sof_locked = false;
    uint16_t last_frame = 0;
    uint32_t sof_edge_count = 0;
    int32_t filtered_drift_ppm = 0;
};

class UsbSofDiscipline {
public:
    void reset() noexcept {
        snapshot_ = UsbSofDisciplineSnapshot{};
        last_sampled_us_ = 0u;
        last_changed_us_ = 0u;
    }

    // Unified SOF_RD consumer: updates software 1 ms SOF cadence/drift tracking
    // from the single SOF_RD hardware read performed by usb_bus_idle().
    void observe_sof(uint32_t frame_11bit, uint32_t now_us, bool idle) noexcept {
        const uint16_t frame = static_cast<uint16_t>(frame_11bit & 0x7FFu);
        const bool stale = static_cast<uint32_t>(now_us - last_sampled_us_) >= 1000000u;
        last_sampled_us_ = now_us;
        snapshot_.bus_idle = idle;

        if (idle) {
            snapshot_.sof_locked = false;
            return;
        }

        if (!snapshot_.sampled || stale || frame != snapshot_.last_frame) {
            if (snapshot_.sampled && !stale) {
                const uint32_t df = (static_cast<uint32_t>(frame) - snapshot_.last_frame) & (kSofFrameModulus - 1u);
                const uint32_t dt_us = static_cast<uint32_t>(now_us - last_changed_us_);
                if (df >= 1u && df <= 8u && dt_us >= (df * 800u) && dt_us <= (df * 1200u)) {
                    const int32_t expected_us = static_cast<int32_t>(df * kSofNominalPeriodUs);
                    const int32_t err_us = static_cast<int32_t>(dt_us) - expected_us;
                    const int32_t inst_ppm = std::clamp(
                        (err_us * 1000) / static_cast<int32_t>(df),
                        -kMaxDriftPpm,
                        kMaxDriftPpm);
                    snapshot_.filtered_drift_ppm =
                        snapshot_.filtered_drift_ppm + ((inst_ppm - snapshot_.filtered_drift_ppm) / 4);
                    snapshot_.sof_locked = true;
                }
            } else {
                snapshot_.sof_locked = false;
            }
            snapshot_.sampled = true;
            snapshot_.last_frame = frame;
            last_changed_us_ = now_us;
            ++snapshot_.sof_edge_count;
        }
    }

    const UsbSofDisciplineSnapshot &snapshot() const noexcept {
        return snapshot_;
    }

private:
    UsbSofDisciplineSnapshot snapshot_{};
    uint32_t last_sampled_us_ = 0u;
    uint32_t last_changed_us_ = 0u;
};

} // namespace ds5::usb_sof
