#ifndef DS5_BRIDGE_HID_FRAME_BUDGET_H
#define DS5_BRIDGE_HID_FRAME_BUDGET_H

#include <cstdint>

namespace ds5::hid_budget {

inline constexpr uint32_t kDefaultHidFrameBudgetUs = 250u;
inline constexpr uint32_t kCompetitiveFastPathBudgetUs = 80u;

struct HidFrameBudgetSnapshot {
    uint32_t budget_us = kDefaultHidFrameBudgetUs;
    uint32_t last_duration_us = 0u;
    uint32_t max_duration_us = 0u;
    uint32_t frame_count = 0u;
    uint32_t overrun_count = 0u;
    bool overrun_alert = false;
};

class HidFrameBudgetMonitor {
public:
    void reset() noexcept {
        last_duration_us_ = 0u;
        max_duration_us_ = 0u;
        frame_count_ = 0u;
        overrun_count_ = 0u;
        last_budget_us_ = kDefaultHidFrameBudgetUs;
    }

    // Records one HID frame duration computed via wrap-safe time_us_32() subtraction.
    // Returns true when this frame exceeded the active deterministic budget.
    bool record_frame_timestamps(
        uint32_t start_us,
        uint32_t end_us,
        bool competitive_fast_path
    ) noexcept {
        const uint32_t elapsed_us = static_cast<uint32_t>(end_us - start_us);
        return record_frame_duration(elapsed_us, competitive_fast_path);
    }

    bool record_frame_duration(uint32_t elapsed_us, bool competitive_fast_path) noexcept {
        const uint32_t budget_us = competitive_fast_path
            ? kCompetitiveFastPathBudgetUs
            : kDefaultHidFrameBudgetUs;
        last_budget_us_ = budget_us;
        last_duration_us_ = elapsed_us;
        if (elapsed_us > max_duration_us_) {
            max_duration_us_ = elapsed_us;
        }
        if (frame_count_ < 0xffffffffu) {
            ++frame_count_;
        }
        if (elapsed_us > budget_us) {
            if (overrun_count_ < 0xffffffffu) {
                ++overrun_count_;
            }
            return true;
        }
        return false;
    }

    [[nodiscard]] HidFrameBudgetSnapshot snapshot() const noexcept {
        HidFrameBudgetSnapshot snap{};
        snap.budget_us = last_budget_us_;
        snap.last_duration_us = last_duration_us_;
        snap.max_duration_us = max_duration_us_;
        snap.frame_count = frame_count_;
        snap.overrun_count = overrun_count_;
        snap.overrun_alert = overrun_count_ > 0u;
        return snap;
    }

private:
    uint32_t last_budget_us_ = kDefaultHidFrameBudgetUs;
    uint32_t last_duration_us_ = 0u;
    uint32_t max_duration_us_ = 0u;
    uint32_t frame_count_ = 0u;
    uint32_t overrun_count_ = 0u;
};

} // namespace ds5::hid_budget

#endif // DS5_BRIDGE_HID_FRAME_BUDGET_H
