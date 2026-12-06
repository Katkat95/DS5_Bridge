#pragma once

#include <atomic>
#include <cstdint>

namespace ds5::trigger_telemetry {

constexpr uint16_t kTriggerMechanicalMinReportSize = 48u;
constexpr uint16_t kTriggerRightStatusOffset = 41u;
constexpr uint16_t kTriggerLeftStatusOffset = 42u;
constexpr uint16_t kTriggerActiveEffectOffset = 47u;

struct TriggerMechanicalState {
    bool valid = false;
    uint8_t left_status = 0;
    uint8_t left_stop_location = 0;
    uint8_t left_effect = 0;
    uint8_t right_status = 0;
    uint8_t right_stop_location = 0;
    uint8_t right_effect = 0;
    uint8_t raw_byte_41 = 0;
    uint8_t raw_byte_42 = 0;
    uint8_t raw_byte_47 = 0;
    uint32_t sample_count = 0;
};

inline TriggerMechanicalState decode_trigger_mechanical_state(
    const uint8_t *report,
    uint16_t len
) noexcept {
    TriggerMechanicalState state{};
    if (report == nullptr || len < kTriggerMechanicalMinReportSize) {
        return state;
    }

    const uint8_t b41 = report[kTriggerRightStatusOffset];
    const uint8_t b42 = report[kTriggerLeftStatusOffset];
    const uint8_t b47 = report[kTriggerActiveEffectOffset];

    state.valid = true;
    state.raw_byte_41 = b41;
    state.raw_byte_42 = b42;
    state.raw_byte_47 = b47;
    state.right_stop_location = static_cast<uint8_t>(b41 & 0x0Fu);
    state.right_status = static_cast<uint8_t>((b41 >> 4) & 0x0Fu);
    state.left_stop_location = static_cast<uint8_t>(b42 & 0x0Fu);
    state.left_status = static_cast<uint8_t>((b42 >> 4) & 0x0Fu);
    state.right_effect = static_cast<uint8_t>(b47 & 0x0Fu);
    state.left_effect = static_cast<uint8_t>((b47 >> 4) & 0x0Fu);
    return state;
}

// Lock-free, non-blocking diagnostic reader for DualSense/Edge reported
// adaptive-trigger mechanical status bytes (41, 42, 47).
class TriggerMechanicalMonitor {
public:
    void update_from_report(const uint8_t *report, uint16_t len) noexcept {
        if (report == nullptr || len < kTriggerMechanicalMinReportSize) {
            return;
        }
        const uint32_t packed =
            (1u << 24) |
            (static_cast<uint32_t>(report[kTriggerActiveEffectOffset]) << 16) |
            (static_cast<uint32_t>(report[kTriggerLeftStatusOffset]) << 8) |
            static_cast<uint32_t>(report[kTriggerRightStatusOffset]);
        packed_state_.store(packed, std::memory_order_release);
        sample_count_.fetch_add(1u, std::memory_order_relaxed);
    }

    void reset() noexcept {
        packed_state_.store(0u, std::memory_order_release);
        sample_count_.store(0u, std::memory_order_relaxed);
    }

    TriggerMechanicalState snapshot() const noexcept {
        TriggerMechanicalState state{};
        const uint32_t packed = packed_state_.load(std::memory_order_acquire);
        state.sample_count = sample_count_.load(std::memory_order_relaxed);
        if ((packed & (1u << 24)) == 0u) {
            return state;
        }

        const uint8_t b41 = static_cast<uint8_t>(packed & 0xFFu);
        const uint8_t b42 = static_cast<uint8_t>((packed >> 8) & 0xFFu);
        const uint8_t b47 = static_cast<uint8_t>((packed >> 16) & 0xFFu);

        state.valid = true;
        state.raw_byte_41 = b41;
        state.raw_byte_42 = b42;
        state.raw_byte_47 = b47;
        state.right_stop_location = static_cast<uint8_t>(b41 & 0x0Fu);
        state.right_status = static_cast<uint8_t>((b41 >> 4) & 0x0Fu);
        state.left_stop_location = static_cast<uint8_t>(b42 & 0x0Fu);
        state.left_status = static_cast<uint8_t>((b42 >> 4) & 0x0Fu);
        state.right_effect = static_cast<uint8_t>(b47 & 0x0Fu);
        state.left_effect = static_cast<uint8_t>((b47 >> 4) & 0x0Fu);
        return state;
    }

private:
    std::atomic<uint32_t> packed_state_{0u};
    std::atomic<uint32_t> sample_count_{0u};
};

} // namespace ds5::trigger_telemetry
