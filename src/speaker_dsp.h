#ifndef DS5_BRIDGE_SPEAKER_DSP_H
#define DS5_BRIDGE_SPEAKER_DSP_H

#include <cmath>
#include <cstddef>

namespace ds5::speaker_dsp {

/**
 * Stereo 2nd-order Butterworth high-pass filter (fc = 250 Hz @ 48 kHz),
 * gentle presence peaking EQ (+2.5 dB @ 2.5 kHz, Q = 1.8), and a rational
 * soft-knee anti-saturation limiter.
 *
 * Designed for the small internal DualSense speaker to prevent low-frequency
 * excursion distortion and peak clipping without allocating or using slow math.
 * Bypassed when audio is routed to a wired headset.
 */
class alignas(8) SpeakerDsp {
public:
    static constexpr float kSoftLimiterThreshold = 0.75f;
    static constexpr float kSoftLimiterCeiling = 0.95f;
    static constexpr float kDenormalThreshold = 1.0e-18f;

    void reset() noexcept {
        for (int ch = 0; ch < 2; ++ch) {
            z1_[ch] = 0.0f;
            z2_[ch] = 0.0f;
            eq_z1_[ch] = 0.0f;
            eq_z2_[ch] = 0.0f;
        }
    }

    static float soft_limit(float x) noexcept {
        const float abs_x = std::fabs(x);
        if (abs_x <= kSoftLimiterThreshold) {
            return x;
        }
        const float headroom = kSoftLimiterCeiling - kSoftLimiterThreshold;
        const float over = (abs_x - kSoftLimiterThreshold) / headroom;
        const float limited = kSoftLimiterThreshold + headroom * (over / (1.0f + over));
        return x < 0.0f ? -limited : limited;
    }

    void process_stereo(float *interleaved_frames, std::size_t frame_count) noexcept {
        if (interleaved_frames == nullptr || frame_count == 0) {
            return;
        }

        // 2nd-order Butterworth HPF: fc = 250 Hz, fs = 48000 Hz, Q = 1/sqrt(2)
        constexpr float b0 = 0.9771256213f;
        constexpr float b1 = -1.9542512426f;
        constexpr float b2 = 0.9771256213f;
        constexpr float a1 = -1.9537278641f;
        constexpr float a2 = 0.9547746211f;

        // 2nd-order peaking EQ: fc = 2500 Hz, fs = 48000 Hz, gain = +2.5 dB, Q = 1.8
        constexpr float eq_b0 = 1.0239373116f;
        constexpr float eq_b1 = -1.7579351918f;
        constexpr float eq_b2 = 0.8325198197f;
        constexpr float eq_a1 = -1.7579351918f;
        constexpr float eq_a2 = 0.8564571313f;

        for (std::size_t i = 0; i < frame_count; ++i) {
            for (int ch = 0; ch < 2; ++ch) {
                const std::size_t idx = i * 2 + static_cast<std::size_t>(ch);
                const float in = interleaved_frames[idx];

                // Transposed Direct Form II (HPF)
                const float hp = b0 * in + z1_[ch];
                z1_[ch] = b1 * in - a1 * hp + z2_[ch];
                z2_[ch] = b2 * in - a2 * hp;

                // Transposed Direct Form II (presence peaking EQ)
                const float eq = eq_b0 * hp + eq_z1_[ch];
                eq_z1_[ch] = eq_b1 * hp - eq_a1 * eq + eq_z2_[ch];
                eq_z2_[ch] = eq_b2 * hp - eq_a2 * eq;

                interleaved_frames[idx] = soft_limit(eq);
            }
        }

        // Flush tiny subnormal-bound states to zero once per block to prevent
        // Cortex-M33 FPU denormal slowdowns during sustained silence.
        for (int ch = 0; ch < 2; ++ch) {
            if (std::fabs(z1_[ch]) < kDenormalThreshold) {
                z1_[ch] = 0.0f;
            }
            if (std::fabs(z2_[ch]) < kDenormalThreshold) {
                z2_[ch] = 0.0f;
            }
            if (std::fabs(eq_z1_[ch]) < kDenormalThreshold) {
                eq_z1_[ch] = 0.0f;
            }
            if (std::fabs(eq_z2_[ch]) < kDenormalThreshold) {
                eq_z2_[ch] = 0.0f;
            }
        }
    }

    float state_z1(int ch) const noexcept { return z1_[ch]; }
    float state_z2(int ch) const noexcept { return z2_[ch]; }
    float eq_state_z1(int ch) const noexcept { return eq_z1_[ch]; }
    float eq_state_z2(int ch) const noexcept { return eq_z2_[ch]; }

private:
    float z1_[2]{0.0f, 0.0f};
    float z2_[2]{0.0f, 0.0f};
    float eq_z1_[2]{0.0f, 0.0f};
    float eq_z2_[2]{0.0f, 0.0f};
};

} // namespace ds5::speaker_dsp

#endif // DS5_BRIDGE_SPEAKER_DSP_H
