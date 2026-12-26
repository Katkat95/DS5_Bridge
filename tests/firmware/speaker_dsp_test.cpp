#include "mic_dsp.h"
#include "speaker_dsp.h"

#include <algorithm>
#include <cassert>
#include <cmath>
#include <vector>

namespace {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kSampleRate = 48000.0f;

float measure_sine_rms(ds5::speaker_dsp::SpeakerDsp &dsp, float freq_hz, float amplitude) {
    constexpr std::size_t kWarmupFrames = 4800; // 100 ms
    constexpr std::size_t kMeasureFrames = 4800;
    std::vector<float> buf((kWarmupFrames + kMeasureFrames) * 2);

    for (std::size_t i = 0; i < kWarmupFrames + kMeasureFrames; ++i) {
        const float s = amplitude * std::sin(2.0f * kPi * freq_hz * static_cast<float>(i) / kSampleRate);
        buf[i * 2] = s;
        buf[i * 2 + 1] = s;
    }

    dsp.process_stereo(buf.data(), kWarmupFrames + kMeasureFrames);

    double sum_sq = 0.0;
    for (std::size_t i = kWarmupFrames; i < kWarmupFrames + kMeasureFrames; ++i) {
        const double v = buf[i * 2];
        sum_sq += v * v;
    }
    return static_cast<float>(std::sqrt(sum_sq / static_cast<double>(kMeasureFrames)));
}

} // namespace

int main() {
    ds5::speaker_dsp::SpeakerDsp dsp;

    // 1. Low-frequency attenuation: 50 Hz should be heavily attenuated (> 20 dB) by 250 Hz HPF.
    dsp.reset();
    const float rms_50 = measure_sine_rms(dsp, 50.0f, 0.5f);
    const float input_rms = 0.5f / std::sqrt(2.0f);
    assert(rms_50 < input_rms * 0.1f);

    // 2. Passband preservation: 1000 Hz should pass with near-unity gain.
    dsp.reset();
    const float rms_1k = measure_sine_rms(dsp, 1000.0f, 0.5f);
    assert(rms_1k > input_rms * 0.95f && rms_1k < input_rms * 1.05f);

    // 3. Soft limiter: linear below threshold, strictly bounded by ceiling above threshold.
    assert(std::fabs(ds5::speaker_dsp::SpeakerDsp::soft_limit(0.5f) - 0.5f) < 1e-6f);
    assert(std::fabs(ds5::speaker_dsp::SpeakerDsp::soft_limit(-0.5f) + 0.5f) < 1e-6f);
    const float over_pos = ds5::speaker_dsp::SpeakerDsp::soft_limit(2.5f);
    const float over_neg = ds5::speaker_dsp::SpeakerDsp::soft_limit(-2.5f);
    assert(over_pos > ds5::speaker_dsp::SpeakerDsp::kSoftLimiterThreshold);
    assert(over_pos < ds5::speaker_dsp::SpeakerDsp::kSoftLimiterCeiling);
    assert(over_neg < -ds5::speaker_dsp::SpeakerDsp::kSoftLimiterThreshold);
    assert(over_neg > -ds5::speaker_dsp::SpeakerDsp::kSoftLimiterCeiling);

    // 4. Denormal flush-to-zero: feeding silence after impulse decays state cleanly to exact 0.0f.
    dsp.reset();
    float impulse[2] = {0.5f, -0.5f};
    dsp.process_stereo(impulse, 1);
    std::vector<float> silence(480 * 2, 0.0f);
    for (int block = 0; block < 40; ++block) {
        std::fill(silence.begin(), silence.end(), 0.0f);
        dsp.process_stereo(silence.data(), 480);
    }
    assert(dsp.state_z1(0) == 0.0f && dsp.state_z2(0) == 0.0f);
    assert(dsp.state_z1(1) == 0.0f && dsp.state_z2(1) == 0.0f);
    assert(dsp.eq_state_z1(0) == 0.0f && dsp.eq_state_z2(0) == 0.0f);
    assert(dsp.eq_state_z1(1) == 0.0f && dsp.eq_state_z2(1) == 0.0f);

    // 5. Presence boost at 2.5 kHz should be measurably above unity (+2.5 dB ~ 1.33x).
    dsp.reset();
    const float rms_2k5 = measure_sine_rms(dsp, 2500.0f, 0.25f);
    const float input_rms_2k5 = 0.25f / std::sqrt(2.0f);
    assert(rms_2k5 > input_rms_2k5 * 1.25f && rms_2k5 < input_rms_2k5 * 1.42f);

    // 6. MicDsp: 100 Hz HPF attenuates low rumble (30 Hz), passes voice (1 kHz), and flushes denormals.
    ds5::mic_dsp::MicDsp mic_dsp;
    mic_dsp.reset();
    std::vector<int16_t> rumble(9600);
    for (std::size_t i = 0; i < rumble.size(); ++i) {
        rumble[i] = static_cast<int16_t>(6000.0f * std::sin(2.0f * kPi * 30.0f * static_cast<float>(i) / kSampleRate));
    }
    mic_dsp.process_mono(rumble.data(), rumble.size());
    double rumble_sq = 0.0;
    for (std::size_t i = 4800; i < rumble.size(); ++i) {
        const double v = rumble[i];
        rumble_sq += v * v;
    }
    const float rumble_rms = static_cast<float>(std::sqrt(rumble_sq / 4800.0));
    const float expected_voice_rms = 6000.0f / std::sqrt(2.0f);
    assert(rumble_rms < expected_voice_rms * 0.15f);

    mic_dsp.reset();
    std::vector<int16_t> voice(9600);
    for (std::size_t i = 0; i < voice.size(); ++i) {
        voice[i] = static_cast<int16_t>(6000.0f * std::sin(2.0f * kPi * 1000.0f * static_cast<float>(i) / kSampleRate));
    }
    mic_dsp.process_mono(voice.data(), voice.size());
    double voice_sq = 0.0;
    for (std::size_t i = 4800; i < voice.size(); ++i) {
        const double v = voice[i];
        voice_sq += v * v;
    }
    const float voice_rms = static_cast<float>(std::sqrt(voice_sq / 4800.0));
    assert(voice_rms > expected_voice_rms * 0.95f && voice_rms < expected_voice_rms * 1.05f);

    // Silence decays filter state cleanly to exact 0.0f.
    std::vector<int16_t> mic_silence(18000, 0);
    mic_dsp.process_mono(mic_silence.data(), mic_silence.size());
    assert(mic_dsp.state_z1() == 0.0f && mic_dsp.state_z2() == 0.0f);

    return 0;
}
