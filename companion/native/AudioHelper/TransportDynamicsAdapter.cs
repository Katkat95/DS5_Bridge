using System;

namespace DS5Bridge.AudioHelper;

public readonly record struct TransportDynamicsProfile(
    float OutputGainScale,
    float SoftKneeThreshold,
    float LimiterCeiling,
    float SlewRateLimitPerSample);

/// <summary>
/// Zero-allocation output dynamics adapter that automatically adjusts gain headroom,
/// soft-knee compression, limiter ceiling, and transient slew-rate limiting between
/// full-bandwidth USB and bandwidth-constrained Bluetooth transport modes.
/// </summary>
public sealed class TransportDynamicsAdapter
{
    public static readonly TransportDynamicsProfile UsbProfile = new(
        OutputGainScale: 1.0f,
        SoftKneeThreshold: HapticsDspPipeline.SoftKneeThreshold,
        LimiterCeiling: HapticsDspPipeline.LimiterCeiling,
        SlewRateLimitPerSample: 1.0f);

    public static readonly TransportDynamicsProfile BluetoothProfile = new(
        OutputGainScale: 0.85f,
        SoftKneeThreshold: 0.55f,
        LimiterCeiling: 0.82f,
        SlewRateLimitPerSample: 0.15f);

    private const float SmoothingAlpha = 0.002081f; // ~10 ms @ 48 kHz

    private TransportLinkState activeMode;
    private TransportDynamicsProfile targetProfile;
    private float currentGainScale;
    private float currentKneeThreshold;
    private float currentCeiling;
    private float currentSlewLimit;
    private float prevLeft;
    private float prevRight;

    public TransportDynamicsAdapter(TransportLinkState initialMode = TransportLinkState.Usb)
    {
        activeMode = initialMode;
        targetProfile = GetProfileForMode(initialMode);
        currentGainScale = targetProfile.OutputGainScale;
        currentKneeThreshold = targetProfile.SoftKneeThreshold;
        currentCeiling = targetProfile.LimiterCeiling;
        currentSlewLimit = targetProfile.SlewRateLimitPerSample;
    }

    public TransportLinkState ActiveMode => activeMode;
    public TransportDynamicsProfile TargetProfile => targetProfile;
    public float CurrentGainScale => currentGainScale;
    public float CurrentKneeThreshold => currentKneeThreshold;
    public float CurrentCeiling => currentCeiling;
    public float CurrentSlewLimit => currentSlewLimit;

    public static TransportDynamicsProfile GetProfileForMode(TransportLinkState mode) =>
        mode == TransportLinkState.Bluetooth ? BluetoothProfile : UsbProfile;

    public void SetTransportMode(TransportLinkState mode, bool immediate = false)
    {
        if (mode is TransportLinkState.Disconnected or TransportLinkState.Suspended)
        {
            return;
        }

        activeMode = mode;
        targetProfile = GetProfileForMode(mode);
        if (immediate)
        {
            currentGainScale = targetProfile.OutputGainScale;
            currentKneeThreshold = targetProfile.SoftKneeThreshold;
            currentCeiling = targetProfile.LimiterCeiling;
            currentSlewLimit = targetProfile.SlewRateLimitPerSample;
        }
    }

    public void Reset()
    {
        prevLeft = 0.0f;
        prevRight = 0.0f;
    }

    public void ProcessSample(ref float left, ref float right)
    {
        currentGainScale += (targetProfile.OutputGainScale - currentGainScale) * SmoothingAlpha;
        currentKneeThreshold += (targetProfile.SoftKneeThreshold - currentKneeThreshold) * SmoothingAlpha;
        currentCeiling += (targetProfile.LimiterCeiling - currentCeiling) * SmoothingAlpha;
        currentSlewLimit += (targetProfile.SlewRateLimitPerSample - currentSlewLimit) * SmoothingAlpha;

        left = ProcessChannel(left, ref prevLeft);
        right = ProcessChannel(right, ref prevRight);
    }

    private float ProcessChannel(float sample, ref float prevSample)
    {
        float scaled = HapticsDspPipeline.SanitizeSample(sample) * currentGainScale;

        if (currentSlewLimit < 0.999f)
        {
            float delta = scaled - prevSample;
            if (delta > currentSlewLimit)
            {
                scaled = prevSample + currentSlewLimit;
            }
            else if (delta < -currentSlewLimit)
            {
                scaled = prevSample - currentSlewLimit;
            }
        }

        float limited = ApplySoftKneeLimit(scaled, currentKneeThreshold, currentCeiling);
        prevSample = limited;
        return limited;
    }

    public static float ApplySoftKneeLimit(float x, float threshold, float ceiling)
    {
        x = HapticsDspPipeline.SanitizeSample(x);
        float absX = MathF.Abs(x);
        if (absX <= threshold)
        {
            return x;
        }

        float headroom = MathF.Max(1.0e-4f, ceiling - threshold);
        float over = (absX - threshold) / headroom;
        float limited = threshold + headroom * (over / (1.0f + over));
        return x < 0.0f ? -limited : limited;
    }
}
