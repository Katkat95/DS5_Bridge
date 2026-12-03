using System;

namespace DS5Bridge.AudioHelper;

/// <summary>
/// Software thermal protection for DualSense VCM actuators using a zero-allocation
/// long-window sliding RMS^2 power integrator with smooth gain derating.
/// </summary>
public sealed class VcmThermalProtector
{
    public const float DefaultTimeConstantSeconds = 5.0f;
    public const float DefaultStartThrottlePower = 0.25f; // ~0.50 RMS sustained
    public const float DefaultFullThrottlePower = 0.50f;  // ~0.707 RMS sustained
    public const float DefaultMinGain = 0.35f;

    private readonly float alpha;
    private readonly float gainSlewAlpha;
    private readonly float startThrottlePower;
    private readonly float fullThrottlePower;
    private readonly float minGain;

    private float avgPowerL;
    private float avgPowerR;
    private float currentGain = 1.0f;
    private bool isThrottling;

    public VcmThermalProtector(
        int sampleRate = HapticsDspPipeline.TargetSampleRate,
        float timeConstantSeconds = DefaultTimeConstantSeconds,
        float startThrottlePower = DefaultStartThrottlePower,
        float fullThrottlePower = DefaultFullThrottlePower,
        float minGain = DefaultMinGain)
    {
        int safeRate = Math.Max(100, sampleRate);
        float safeTau = Math.Max(0.01f, timeConstantSeconds);
        alpha = 1.0f - MathF.Exp(-1.0f / (safeRate * safeTau));
        gainSlewAlpha = 1.0f - MathF.Exp(-1.0f / (safeRate * 0.05f)); // 50 ms smooth gain slew

        this.startThrottlePower = Math.Clamp(startThrottlePower, 0.01f, 0.95f);
        this.fullThrottlePower = Math.Max(this.startThrottlePower + 0.01f, Math.Clamp(fullThrottlePower, 0.02f, 1.0f));
        this.minGain = Math.Clamp(minGain, 0.10f, 1.0f);
    }

    public float AveragePowerLeft => avgPowerL;
    public float AveragePowerRight => avgPowerR;
    public float PeakAveragePower => MathF.Max(avgPowerL, avgPowerR);
    public float CurrentGain => currentGain;
    public bool IsThrottling => isThrottling;
    public long ThrottleActivationCount { get; private set; }

    public float ThermalLoadNormalized =>
        Math.Clamp(PeakAveragePower / fullThrottlePower, 0.0f, 1.5f);

    public void Reset()
    {
        avgPowerL = 0.0f;
        avgPowerR = 0.0f;
        currentGain = 1.0f;
        isThrottling = false;
        ThrottleActivationCount = 0;
    }

    public void ProcessSample(ref float left, ref float right)
    {
        float inL = HapticsDspPipeline.SanitizeSample(left);
        float inR = HapticsDspPipeline.SanitizeSample(right);

        float pL = inL * inL;
        float pR = inR * inR;

        avgPowerL = HapticsDspPipeline.SanitizeSample(avgPowerL + (pL - avgPowerL) * alpha);
        avgPowerR = HapticsDspPipeline.SanitizeSample(avgPowerR + (pR - avgPowerR) * alpha);

        float maxPower = MathF.Max(avgPowerL, avgPowerR);
        float targetGain = 1.0f;
        if (maxPower > startThrottlePower)
        {
            float ratio = Math.Clamp((maxPower - startThrottlePower) / (fullThrottlePower - startThrottlePower), 0.0f, 1.0f);
            targetGain = 1.0f - ratio * (1.0f - minGain);
            if (!isThrottling)
            {
                isThrottling = true;
                ThrottleActivationCount++;
            }
        }
        else if (maxPower < startThrottlePower * 0.90f) // 10% hysteresis for release
        {
            isThrottling = false;
        }

        currentGain += (targetGain - currentGain) * gainSlewAlpha;
        left = inL * currentGain;
        right = inR * currentGain;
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
