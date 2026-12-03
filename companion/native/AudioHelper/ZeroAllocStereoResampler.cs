using System;

namespace DS5Bridge.AudioHelper;

public enum ResampleInterpolationMode
{
    Linear = 0,
    Cubic = 1,
}

/// <summary>
/// Zero-allocation stereo audio resampler supporting 1:1 passthrough,
/// linear interpolation, and 4-point Catmull-Rom cubic interpolation.
/// </summary>
public struct ZeroAllocStereoResampler
{
    private float s0L, s1L, s2L, s3L;
    private float s0R, s1R, s2R, s3R;
    private double phase;
    private bool hasHistory;
    private bool hasPendingFrame;

    public ResampleInterpolationMode Mode { get; set; }

    public ZeroAllocStereoResampler(ResampleInterpolationMode mode = ResampleInterpolationMode.Linear)
    {
        s0L = s1L = s2L = s3L = 0f;
        s0R = s1R = s2R = s3R = 0f;
        phase = 0.0;
        hasHistory = false;
        hasPendingFrame = false;
        Mode = mode;
    }

    public void Reset()
    {
        s0L = s1L = s2L = s3L = 0f;
        s0R = s1R = s2R = s3R = 0f;
        phase = 0.0;
        hasHistory = false;
        hasPendingFrame = false;
    }

    public void PushInputFrame(float left, float right)
    {
        left = HapticsDspPipeline.SanitizeSample(left);
        right = HapticsDspPipeline.SanitizeSample(right);

        if (!hasHistory)
        {
            s0L = s1L = s2L = s3L = left;
            s0R = s1R = s2R = s3R = right;
            hasHistory = true;
            phase = 0.0;
        }
        else
        {
            s0L = s1L;
            s1L = s2L;
            s2L = s3L;
            s3L = left;

            s0R = s1R;
            s1R = s2R;
            s2R = s3R;
            s3R = right;
        }

        hasPendingFrame = true;
    }

    public bool TryPopOutputFrame(int inputSampleRate, int targetSampleRate, out float left, out float right)
    {
        if (inputSampleRate <= 0 || targetSampleRate <= 0 || !hasPendingFrame)
        {
            left = 0f;
            right = 0f;
            return false;
        }

        if (inputSampleRate == targetSampleRate)
        {
            hasPendingFrame = false;
            left = s3L;
            right = s3R;
            return true;
        }

        if (phase >= 1.0)
        {
            phase -= 1.0;
            hasPendingFrame = false;
            left = 0f;
            right = 0f;
            return false;
        }

        float t = (float)phase;
        if (Mode == ResampleInterpolationMode.Cubic)
        {
            left = HapticsDspPipeline.SanitizeSample(CatmullRom(s0L, s1L, s2L, s3L, t));
            right = HapticsDspPipeline.SanitizeSample(CatmullRom(s0R, s1R, s2R, s3R, t));
        }
        else
        {
            left = s2L + (s3L - s2L) * t;
            right = s2R + (s3R - s2R) * t;
        }

        phase += inputSampleRate / (double)targetSampleRate;
        return true;
    }

    public int ResampleBlock(
        ReadOnlySpan<float> inputStereo,
        int inputSampleRate,
        int targetSampleRate,
        Span<float> outputStereo)
    {
        if (inputSampleRate <= 0 || targetSampleRate <= 0 || inputStereo.Length < 2 || outputStereo.Length < 2)
        {
            return 0;
        }

        int inputFrames = inputStereo.Length / 2;
        int maxOutputFrames = outputStereo.Length / 2;
        int outputFrames = 0;

        for (int i = 0; i < inputFrames && outputFrames < maxOutputFrames; i++)
        {
            PushInputFrame(inputStereo[i * 2], inputStereo[i * 2 + 1]);
            while (outputFrames < maxOutputFrames &&
                   TryPopOutputFrame(inputSampleRate, targetSampleRate, out float outL, out float outR))
            {
                outputStereo[outputFrames * 2] = outL;
                outputStereo[outputFrames * 2 + 1] = outR;
                outputFrames++;
            }
        }

        return outputFrames;
    }

    private static float CatmullRom(float s0, float s1, float s2, float s3, float t)
    {
        float t2 = t * t;
        float t3 = t2 * t;
        return 0.5f * (
            (2.0f * s1) +
            (-s0 + s2) * t +
            (2.0f * s0 - 5.0f * s1 + 4.0f * s2 - s3) * t2 +
            (-s0 + 3.0f * s1 - 3.0f * s2 + s3) * t3);
    }
}
