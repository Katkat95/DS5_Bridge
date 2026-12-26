#ifndef DS5_BRIDGE_MIC_DSP_H
#define DS5_BRIDGE_MIC_DSP_H

#include <cmath>
#include <cstddef>
#include <cstdint>

namespace ds5::mic_dsp {

/**
 * Mono microphone DSP for the DualSense controller @ 48 kHz:
 * - 2nd-order Butterworth high-pass filter (fc = 100 Hz) to cut handling
 *   bumps, desk rumble, and adaptive-trigger vibrations without ever gating
 *   out quiet or distant speech.
 *
 * Zero dynamic allocation; safe for Core 1 SRAM execution.
 */
class alignas(8) MicDsp {
public:
    static constexpr float kDenormalThreshold = 1.0e-12f;

    void reset() noexcept {
        z1_ = 0.0f;
        z2_ = 0.0f;
    }

    void process_mono(int16_t *samples, std::size_t sample_count) noexcept {
        if (samples == nullptr || sample_count == 0) {
            return;
        }

        // 2nd-order Butterworth HPF: fc = 100 Hz, fs = 48000 Hz, Q = 1/sqrt(2)
        constexpr float b0 = 0.9907866979f;
        constexpr float b1 = -1.9815733959f;
        constexpr float b2 = 0.9907866979f;
        constexpr float a1 = -1.9814885091f;
        constexpr float a2 = 0.9816582826f;

        for (std::size_t i = 0; i < sample_count; ++i) {
            const float in = static_cast<float>(samples[i]);

            // Transposed Direct Form II
            const float hp = b0 * in + z1_;
            z1_ = b1 * in - a1 * hp + z2_;
            z2_ = b2 * in - a2 * hp;

            float out = hp;
            if (out > 32767.0f) {
                out = 32767.0f;
            } else if (out < -32768.0f) {
                out = -32768.0f;
            }
            samples[i] = static_cast<int16_t>(out >= 0.0f ? (out + 0.5f) : (out - 0.5f));
        }

        if (std::fabs(z1_) < kDenormalThreshold) {
            z1_ = 0.0f;
        }
        if (std::fabs(z2_) < kDenormalThreshold) {
            z2_ = 0.0f;
        }
    }

    float state_z1() const noexcept { return z1_; }
    float state_z2() const noexcept { return z2_; }

private:
    float z1_ = 0.0f;
    float z2_ = 0.0f;
};

} // namespace ds5::mic_dsp

#endif // DS5_BRIDGE_MIC_DSP_H
