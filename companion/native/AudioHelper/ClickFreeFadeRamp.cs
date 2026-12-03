using System;
using System.Threading;

namespace DS5Bridge.AudioHelper;

public enum FadeRampState
{
    Muted = 0,
    FadingIn = 1,
    Active = 2,
    FadingOut = 3,
}

/// <summary>
/// Zero-allocation click-free fade-in / fade-out ramp (5-10 ms) for haptics start,
/// pause, profile transitions, and controller link disconnect events.
/// </summary>
public sealed class ClickFreeFadeRamp
{
    public const float MinDurationMs = 5.0f;
    public const float MaxDurationMs = 10.0f;
    public const float DefaultDurationMs = 8.0f;

    private readonly int fadeFrames;
    private int currentStep;
    private int targetGain; // 0 = muted/fade-out, 1 = active/fade-in
    private int pendingFadeInAfterZero;

    public ClickFreeFadeRamp(
        int sampleRate = HapticsDspPipeline.TargetSampleRate,
        float durationMs = DefaultDurationMs,
        bool startActive = false)
    {
        int safeRate = Math.Max(8000, sampleRate);
        float clampedMs = float.IsFinite(durationMs)
            ? Math.Clamp(durationMs, MinDurationMs, MaxDurationMs)
            : DefaultDurationMs;
        fadeFrames = Math.Max(1, (int)MathF.Round(safeRate * clampedMs / 1000.0f));
        currentStep = startActive ? fadeFrames : 0;
        targetGain = startActive ? 1 : 0;
        pendingFadeInAfterZero = 0;
    }

    public int FadeFrames => fadeFrames;
    public float CurrentGain => (float)Volatile.Read(ref currentStep) / fadeFrames;
    public bool IsMuted => Volatile.Read(ref currentStep) <= 0
        && Volatile.Read(ref targetGain) == 0
        && Volatile.Read(ref pendingFadeInAfterZero) == 0;

    public FadeRampState State
    {
        get
        {
            int step = Volatile.Read(ref currentStep);
            int target = Volatile.Read(ref targetGain);
            if (target == 1)
            {
                return step >= fadeFrames ? FadeRampState.Active : FadeRampState.FadingIn;
            }

            return step <= 0 ? FadeRampState.Muted : FadeRampState.FadingOut;
        }
    }

    public void BeginFadeIn()
    {
        Volatile.Write(ref pendingFadeInAfterZero, 0);
        Volatile.Write(ref targetGain, 1);
    }

    public void BeginFadeOut()
    {
        Volatile.Write(ref pendingFadeInAfterZero, 0);
        Volatile.Write(ref targetGain, 0);
    }

    /// <summary>
    /// Smoothly fades out to zero and immediately arms a fade-in once zero is reached,
    /// preventing audible clicks when switching haptic profiles mid-stream.
    /// </summary>
    public void BeginProfileTransition()
    {
        if (Volatile.Read(ref currentStep) <= 0)
        {
            BeginFadeIn();
            return;
        }

        Volatile.Write(ref pendingFadeInAfterZero, 1);
        Volatile.Write(ref targetGain, 0);
    }

    public void ResetImmediate(bool active = false)
    {
        Volatile.Write(ref pendingFadeInAfterZero, 0);
        Volatile.Write(ref targetGain, active ? 1 : 0);
        Volatile.Write(ref currentStep, active ? fadeFrames : 0);
    }

    public float NextGain()
    {
        int step = currentStep;
        int target = Volatile.Read(ref targetGain);

        if (target == 1)
        {
            if (step < fadeFrames)
            {
                step++;
                Volatile.Write(ref currentStep, step);
            }
        }
        else
        {
            if (step > 0)
            {
                step--;
                Volatile.Write(ref currentStep, step);
            }

            if (step <= 0 && Interlocked.Exchange(ref pendingFadeInAfterZero, 0) == 1)
            {
                Volatile.Write(ref targetGain, 1);
            }
        }

        return (float)step / fadeFrames;
    }

    public void ApplyStereoSample(ref float left, ref float right)
    {
        float gain = NextGain();
        left *= gain;
        right *= gain;
    }

    public void ApplyStereoInPlace(Span<float> stereoFrames)
    {
        int frames = stereoFrames.Length / 2;
        for (int i = 0; i < frames; i++)
        {
            float gain = NextGain();
            int idx = i * 2;
            stereoFrames[idx] *= gain;
            stereoFrames[idx + 1] *= gain;
        }
    }
}
