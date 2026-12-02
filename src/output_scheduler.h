#ifndef DS5_BRIDGE_OUTPUT_SCHEDULER_H
#define DS5_BRIDGE_OUTPUT_SCHEDULER_H

#include <cstdint>

enum class OutputSchedulerChoice : uint8_t {
    None = 0,
    AudioStream,
    Urgent,
    CoalescedState,
};

struct OutputSchedulerInputs {
    bool audio_available;
    bool urgent_available;
    bool coalesced_state_available;
    uint8_t consecutive_audio_sends;
    uint32_t state_age_us;
};

struct OutputSchedulerConfig {
    uint8_t max_consecutive_audio_sends;
    uint32_t state_max_age_us;
};

OutputSchedulerChoice output_scheduler_choose_interrupt_packet(
    OutputSchedulerInputs const &inputs,
    OutputSchedulerConfig const &config
);

// Awalol/DS5Dongle-style ordering for the shared outgoing interrupt stream.
// When both lanes are ready, the report that entered the firmware first wins.
bool output_scheduler_fifo_prefers_urgent(
    bool urgent_ready,
    uint32_t urgent_enqueue_time_us,
    bool audio_available,
    uint32_t audio_enqueue_time_us
);

// Wrap-safe ordering for short-lived 32-bit microsecond timestamps.
// True when timestamp was captured at or before reference.
bool output_scheduler_timestamp_at_or_before(uint32_t timestamp, uint32_t reference);

// Returns true when DualSense valid_flag0 updates left or right adaptive trigger effects.
bool output_scheduler_payload_has_trigger_change(uint8_t flag0);

// Returns true when a DualSense payload updates only cosmetic LEDs (lightbar/player LEDs)
// without trigger, classic rumble, or audio control changes.
bool output_scheduler_payload_is_cosmetic_led_only(uint8_t flag0, uint8_t flag1);

// Under radio congestion, cosmetic LED animations yield to pending trigger state changes.
bool output_scheduler_defer_cosmetic_led_on_congestion(
    bool radio_congested,
    bool trigger_change_pending,
    uint8_t flag0,
    uint8_t flag1
);

// In competitive mode, strips cosmetic LED updates from flag1 and returns true
// if the packet carried only cosmetic LEDs (so the caller can drop it).
bool output_scheduler_strip_cosmetic_led_in_competitive_mode(
    bool competitive_mode,
    uint8_t flag0,
    uint8_t &flag1
);

#endif // DS5_BRIDGE_OUTPUT_SCHEDULER_H
