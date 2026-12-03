#include "output_scheduler.h"
#ifdef PICO_ON_DEVICE
#include "pico.h"
#else
#define __not_in_flash_func(function_name) function_name
#endif

OutputSchedulerChoice __not_in_flash_func(output_scheduler_choose_interrupt_packet)(
    OutputSchedulerInputs const &inputs,
    OutputSchedulerConfig const &config
) {
    (void)config;
    // A composed audio carrier has reached its transport deadline and owns
    // this opportunity. State and rumble use every gap between carriers.
    if (inputs.audio_available) {
        return OutputSchedulerChoice::AudioStream;
    }
    if (inputs.urgent_available) {
        return OutputSchedulerChoice::Urgent;
    }
    if (inputs.coalesced_state_available) {
        return OutputSchedulerChoice::CoalescedState;
    }
    return OutputSchedulerChoice::None;
}

bool __not_in_flash_func(output_scheduler_fifo_prefers_urgent)(
    bool urgent_ready,
    uint32_t urgent_enqueue_time_us,
    bool audio_available,
    uint32_t audio_enqueue_time_us
) {
    if (!urgent_ready) {
        return false;
    }
    if (!audio_available) {
        return true;
    }
    return output_scheduler_timestamp_at_or_before(
        urgent_enqueue_time_us,
        audio_enqueue_time_us
    );
}

bool output_scheduler_timestamp_at_or_before(uint32_t timestamp, uint32_t reference) {
    return static_cast<int32_t>(timestamp - reference) <= 0;
}

bool output_scheduler_payload_has_trigger_change(uint8_t flag0) {
    return (flag0 & 0x0Cu) != 0u;
}

bool output_scheduler_payload_is_cosmetic_led_only(uint8_t flag0, uint8_t flag1) {
    constexpr uint8_t kTriggerOrRumbleOrAudioMask = 0xFFu;
    constexpr uint8_t kCosmeticLedMask = 0x1Cu; // Lightbar (0x04) | ReleaseLeds (0x08) | PlayerLeds (0x10)
    return (flag0 & kTriggerOrRumbleOrAudioMask) == 0u && (flag1 & kCosmeticLedMask) != 0u;
}

bool output_scheduler_defer_cosmetic_led_on_congestion(
    bool radio_congested,
    bool trigger_change_pending,
    uint8_t flag0,
    uint8_t flag1
) {
    if (!radio_congested || output_scheduler_payload_has_trigger_change(flag0)) {
        return false;
    }
    return trigger_change_pending && output_scheduler_payload_is_cosmetic_led_only(flag0, flag1);
}

bool output_scheduler_strip_cosmetic_led_in_competitive_mode(
    bool competitive_mode,
    uint8_t flag0,
    uint8_t &flag1
) {
    if (!competitive_mode) {
        return false;
    }
    constexpr uint8_t kCosmeticLedMask = 0x1Cu; // Lightbar (0x04) | ReleaseLeds (0x08) | PlayerLeds (0x10)
    const bool cosmetic_only = output_scheduler_payload_is_cosmetic_led_only(flag0, flag1);
    flag1 = static_cast<uint8_t>(flag1 & ~kCosmeticLedMask);
    return cosmetic_only && flag1 == 0u;
}
