using System;

namespace DS5Bridge.AudioHelper;

public struct StereoBiquad
{
    private float b0, b1, b2, a1, a2;
    private float z1L, z2L, z1R, z2R;

    public static StereoBiquad CreatePeakingEq(
        float centerHz,
        float q,
        float gainDb,
        int sampleRate = HapticsDspPipeline.TargetSampleRate)
    {
        var biquad = new StereoBiquad();
        biquad.SetPeakingEq(centerHz, q, gainDb, sampleRate);
        return biquad;
    }

    public void SetPeakingEq(
        float centerHz,
        float q,
        float gainDb,
        int sampleRate = HapticsDspPipeline.TargetSampleRate)
    {
        int safeRate = Math.Max(8000, sampleRate);
        float safeHz = Math.Clamp(centerHz, 20.0f, safeRate * 0.45f);
        float safeQ = Math.Clamp(q, 0.25f, 12.0f);
        float safeGainDb = Math.Clamp(gainDb, -18.0f, 12.0f);

        float a = MathF.Pow(10.0f, safeGainDb / 40.0f);
        float w0 = 2.0f * MathF.PI * safeHz / safeRate;
        float cosW0 = MathF.Cos(w0);
        float sinW0 = MathF.Sin(w0);
        float alpha = sinW0 / (2.0f * safeQ);

        float a0 = 1.0f + alpha / a;
        b0 = (1.0f + alpha * a) / a0;
        b1 = (-2.0f * cosW0) / a0;
        b2 = (1.0f - alpha * a) / a0;
        a1 = b1;
        a2 = (1.0f - alpha / a) / a0;
    }

    public void Reset()
    {
        z1L = z2L = z1R = z2R = 0.0f;
    }

    public void ProcessSample(ref float left, ref float right)
    {
        float inL = HapticsDspPipeline.SanitizeSample(left);
        float outL = b0 * inL + z1L;
        z1L = HapticsDspPipeline.SanitizeSample(b1 * inL - a1 * outL + z2L);
        z2L = HapticsDspPipeline.SanitizeSample(b2 * inL - a2 * outL);
        left = outL;

        float inR = HapticsDspPipeline.SanitizeSample(right);
        float outR = b0 * inR + z1R;
        z1R = HapticsDspPipeline.SanitizeSample(b1 * inR - a1 * outR + z2R);
        z2R = HapticsDspPipeline.SanitizeSample(b2 * inR - a2 * outR);
        right = outR;
    }
}

/// <summary>
/// Lightweight zero-allocation parametric EQ using pre-computed IIR biquads
/// to compensate DualSense chassis resonances (~175 Hz and ~340 Hz).
/// </summary>
public sealed class DualSenseChassisEq
{
    private StereoBiquad band1PrimaryResonance;
    private StereoBiquad band2SecondaryResonance;
    private StereoBiquad band3SubWeight;

    public DualSenseChassisEq(int sampleRate = HapticsDspPipeline.TargetSampleRate, bool enabled = true)
    {
        Enabled = enabled;
        band1PrimaryResonance = StereoBiquad.CreatePeakingEq(175.0f, 2.2f, -4.5f, sampleRate);
        band2SecondaryResonance = StereoBiquad.CreatePeakingEq(340.0f, 2.5f, -3.0f, sampleRate);
        band3SubWeight = StereoBiquad.CreatePeakingEq(65.0f, 1.2f, 1.5f, sampleRate);
    }

    public bool Enabled { get; set; }

    public void Reset()
    {
        band1PrimaryResonance.Reset();
        band2SecondaryResonance.Reset();
        band3SubWeight.Reset();
    }

    public void ProcessSample(ref float left, ref float right)
    {
        if (!Enabled)
        {
            left = HapticsDspPipeline.SanitizeSample(left);
            right = HapticsDspPipeline.SanitizeSample(right);
            return;
        }

        band1PrimaryResonance.ProcessSample(ref left, ref right);
        band2SecondaryResonance.ProcessSample(ref left, ref right);
        band3SubWeight.ProcessSample(ref left, ref right);
    }

    public void ProcessStereoInPlace(Span<float> stereoFrames)
    {
        int frames = stereoFrames.Length / 2;
        for (int i = 0; i < frames; i++)
        {
            int idx = i * 2;
            float l = stereoFrames[idx];
            float r = stereoFrames[idx + 1];
            ProcessSample(ref l, ref r);
            stereoFrames[idx] = l;
            stereoFrames[idx + 1] = r;
        }
    }
}
