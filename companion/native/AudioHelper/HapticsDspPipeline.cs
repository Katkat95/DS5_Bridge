using System;
using NAudio.CoreAudioApi;

namespace DS5Bridge.AudioHelper;

/// <summary>
/// Zero-allocation audio-haptics DSP pipeline:
/// - Surround 5.1 / 7.1 + LFE (.1) downmix to stereo
/// - Subsonic 27.5 Hz 2nd-order Butterworth high-pass filter
/// - Soft-knee audio-haptics compression & anti-saturation limiter
/// - Bounded 20-30 ms drop-oldest ring buffer
/// </summary>
public sealed class HapticsDspPipeline
{
    public const int TargetSampleRate = 48000;
    public const float SubsonicCutoffHz = 27.5f;
    public const float SoftKneeThreshold = 0.70f;
    public const float LimiterCeiling = 0.95f;
    public const float MaxMasterVolumeCompensationDb = 24.0f;
    public static readonly float MaxMasterVolumeCompensationGain = MathF.Pow(10.0f, MaxMasterVolumeCompensationDb / 20.0f);
    public const float MasterVolumeSilenceThreshold = 0.01f;
    public const float NoiseFloorSilenceThreshold = 1.0e-4f;
    public const float MinCrossoverHz = 80.0f;
    public const float MaxCrossoverHz = 120.0f;
    public const float DefaultCrossoverHz = 100.0f;
    public const float MaxBandGain = 2.0f;
    private const float DenormalThreshold = 1.0e-18f;

    // 2nd-order Butterworth HPF @ 27.5 Hz, fs = 48000 Hz, Q = 1/sqrt(2)
    private const float B0 = 0.9974576f;
    private const float B1 = -1.9949152f;
    private const float B2 = 0.9974576f;
    private const float A1 = -1.9949087f;
    private const float A2 = 0.9949217f;

    private float z1L;
    private float z2L;
    private float z1R;
    private float z2R;

    // Dual-band IIR crossover state & coefficients (2nd-order Butterworth LPF/HPF)
    private float crossoverHz = DefaultCrossoverHz;
    private float subBassGain = 1.0f;
    private float midTextureGain = 1.0f;
    private float targetSubBassGain = 1.0f;
    private float targetMidTextureGain = 1.0f;
    private float lpB0, lpB1, lpB2, lpA1, lpA2;
    private float targetLpB0, targetLpB1, targetLpB2, targetLpA1, targetLpA2;
    private float hpB0, hpB1, hpB2, hpA1, hpA2;
    private float targetHpB0, targetHpB1, targetHpB2, targetHpA1, targetHpA2;
    private float smoothingAlpha = 0.002081f; // ~10 ms @ 48 kHz
    private bool isSmoothing;
    private float lpZ1L, lpZ2L, lpZ1R, lpZ2R;
    private float hpZ1L, hpZ2L, hpZ1R, hpZ2R;

    public HapticsDspPipeline()
    {
        ConfigureCrossover(DefaultCrossoverHz, 1.0f, 1.0f);
    }

    public float CrossoverHz => crossoverHz;
    public float SubBassGain => subBassGain;
    public float MidTextureGain => midTextureGain;
    public float TargetSubBassGain => targetSubBassGain;
    public float TargetMidTextureGain => targetMidTextureGain;
    public bool IsSmoothing => isSmoothing;

    public static float SanitizeSample(float sample)
    {
        if (!float.IsFinite(sample) || MathF.Abs(sample) < DenormalThreshold)
        {
            return 0.0f;
        }

        return sample;
    }

    public static int SanitizeInPlace(Span<float> samples)
    {
        int sanitizedCount = 0;
        for (int i = 0; i < samples.Length; i++)
        {
            float sample = samples[i];
            if (!float.IsFinite(sample) || MathF.Abs(sample) < DenormalThreshold)
            {
                if (sample != 0.0f)
                {
                    sanitizedCount++;
                }

                samples[i] = 0.0f;
            }
        }

        return sanitizedCount;
    }

    public static bool IsSupportedInputSampleRate(int sampleRate) =>
        sampleRate is 44100 or 48000 or 96000 or 192000 or 384000;

    public long DiscontinuityResetCount { get; private set; }

    public void Reset()
    {
        z1L = z2L = z1R = z2R = 0f;
        lpZ1L = lpZ2L = lpZ1R = lpZ2R = 0f;
        hpZ1L = hpZ2L = hpZ1R = hpZ2R = 0f;
    }

    public void ConfigureCrossover(
        float crossoverHz = DefaultCrossoverHz,
        float subBassGain = 1.0f,
        float midTextureGain = 1.0f,
        int sampleRate = TargetSampleRate,
        bool smoothTransition = false)
    {
        float safeHz = float.IsFinite(crossoverHz)
            ? Math.Clamp(crossoverHz, MinCrossoverHz, MaxCrossoverHz)
            : DefaultCrossoverHz;
        int safeRate = Math.Max(8000, sampleRate);

        this.crossoverHz = safeHz;
        float safeSubGain = float.IsFinite(subBassGain) ? Math.Clamp(subBassGain, 0.0f, MaxBandGain) : 1.0f;
        float safeMidGain = float.IsFinite(midTextureGain) ? Math.Clamp(midTextureGain, 0.0f, MaxBandGain) : 1.0f;

        float w0 = 2.0f * MathF.PI * safeHz / safeRate;
        float cosW0 = MathF.Cos(w0);
        float sinW0 = MathF.Sin(w0);
        // Q = 0.5 (2nd-order Linkwitz-Riley): LPF - HPF has flat 0 dB all-pass magnitude across fc.
        float alpha = sinW0;
        float a0 = 1.0f + alpha;

        float nextLpB0 = ((1.0f - cosW0) * 0.5f) / a0;
        float nextLpB1 = (1.0f - cosW0) / a0;
        float nextLpB2 = nextLpB0;
        float nextLpA1 = (-2.0f * cosW0) / a0;
        float nextLpA2 = (1.0f - alpha) / a0;

        float nextHpB0 = ((1.0f + cosW0) * 0.5f) / a0;
        float nextHpB1 = -(1.0f + cosW0) / a0;
        float nextHpB2 = nextHpB0;
        float nextHpA1 = nextLpA1;
        float nextHpA2 = nextLpA2;

        targetSubBassGain = safeSubGain;
        targetMidTextureGain = safeMidGain;
        targetLpB0 = nextLpB0;
        targetLpB1 = nextLpB1;
        targetLpB2 = nextLpB2;
        targetLpA1 = nextLpA1;
        targetLpA2 = nextLpA2;
        targetHpB0 = nextHpB0;
        targetHpB1 = nextHpB1;
        targetHpB2 = nextHpB2;
        targetHpA1 = nextHpA1;
        targetHpA2 = nextHpA2;

        smoothingAlpha = 1.0f - MathF.Exp(-1.0f / (0.010f * safeRate));

        if (!smoothTransition)
        {
            this.subBassGain = safeSubGain;
            this.midTextureGain = safeMidGain;
            lpB0 = nextLpB0;
            lpB1 = nextLpB1;
            lpB2 = nextLpB2;
            lpA1 = nextLpA1;
            lpA2 = nextLpA2;
            hpB0 = nextHpB0;
            hpB1 = nextHpB1;
            hpB2 = nextHpB2;
            hpA1 = nextHpA1;
            hpA2 = nextHpA2;
            isSmoothing = false;
        }
        else
        {
            isSmoothing = true;
        }
    }

    private void StepCrossoverSmoothing()
    {
        if (!isSmoothing)
        {
            return;
        }

        float a = smoothingAlpha;
        subBassGain += (targetSubBassGain - subBassGain) * a;
        midTextureGain += (targetMidTextureGain - midTextureGain) * a;
        lpB0 += (targetLpB0 - lpB0) * a;
        lpB1 += (targetLpB1 - lpB1) * a;
        lpB2 += (targetLpB2 - lpB2) * a;
        lpA1 += (targetLpA1 - lpA1) * a;
        lpA2 += (targetLpA2 - lpA2) * a;
        hpB0 += (targetHpB0 - hpB0) * a;
        hpB1 += (targetHpB1 - hpB1) * a;
        hpB2 += (targetHpB2 - hpB2) * a;
        hpA1 += (targetHpA1 - hpA1) * a;
        hpA2 += (targetHpA2 - hpA2) * a;

        const float epsilon = 1.0e-4f;
        if (MathF.Abs(targetSubBassGain - subBassGain) < epsilon
            && MathF.Abs(targetMidTextureGain - midTextureGain) < epsilon
            && MathF.Abs(targetLpB0 - lpB0) < epsilon
            && MathF.Abs(targetLpA1 - lpA1) < epsilon
            && MathF.Abs(targetHpB0 - hpB0) < epsilon)
        {
            subBassGain = targetSubBassGain;
            midTextureGain = targetMidTextureGain;
            lpB0 = targetLpB0;
            lpB1 = targetLpB1;
            lpB2 = targetLpB2;
            lpA1 = targetLpA1;
            lpA2 = targetLpA2;
            hpB0 = targetHpB0;
            hpB1 = targetHpB1;
            hpB2 = targetHpB2;
            hpA1 = targetHpA1;
            hpA2 = targetHpA2;
            isSmoothing = false;
        }
    }

    public bool ResetIfDiscontinuous(AudioClientBufferFlags flags)
    {
        if ((flags & AudioClientBufferFlags.DataDiscontinuity) == AudioClientBufferFlags.DataDiscontinuity)
        {
            Reset();
            DiscontinuityResetCount++;
            return true;
        }

        return false;
    }

    /// <summary>
    /// Downmixes 1ch, 2ch, 4ch, 5.1 (6ch), 7.1 (8ch), or spatial >8ch (e.g. 7.1.2/7.1.4/Atmos)
    /// interleaved float frames to stereo interleaved frames without channel loss or saturation.
    /// </summary>
    public static int DownmixToStereoWithLfe(
        ReadOnlySpan<float> input,
        int inputChannels,
        Span<float> stereoOut)
    {
        if (inputChannels <= 0 || input.Length < inputChannels)
        {
            return 0;
        }

        int frameCount = Math.Min(input.Length / inputChannels, stereoOut.Length / 2);
        float extraWeight = 0f;
        if (inputChannels > 8)
        {
            int extraPairs = Math.Max(1, (inputChannels - 8 + 1) / 2);
            extraWeight = 0.35f / MathF.Sqrt(extraPairs);
        }

        for (int i = 0; i < frameCount; i++)
        {
            int src = i * inputChannels;
            float l, r;
            switch (inputChannels)
            {
                case 1:
                    l = r = SanitizeSample(input[src]);
                    break;
                case 2:
                    l = SanitizeSample(input[src]);
                    r = SanitizeSample(input[src + 1]);
                    break;
                case 4: // Quad: FL, FR, BL, BR
                    l = SanitizeSample(input[src]) + SanitizeSample(input[src + 2]) * 0.5f;
                    r = SanitizeSample(input[src + 1]) + SanitizeSample(input[src + 3]) * 0.5f;
                    break;
                case 6: // 5.1: FL, FR, FC, LFE, BL, BR
                {
                    float fc = SanitizeSample(input[src + 2]) * 0.7071f;
                    float lfe = SanitizeSample(input[src + 3]) * 0.7071f;
                    float bl = SanitizeSample(input[src + 4]) * 0.5f;
                    float br = SanitizeSample(input[src + 5]) * 0.5f;
                    l = SanitizeSample(input[src]) + fc + lfe + bl;
                    r = SanitizeSample(input[src + 1]) + fc + lfe + br;
                    break;
                }
                case 8: // 7.1: FL, FR, FC, LFE, BL, BR, SL, SR
                {
                    float fc = SanitizeSample(input[src + 2]) * 0.7071f;
                    float lfe = SanitizeSample(input[src + 3]) * 0.7071f;
                    float bl = SanitizeSample(input[src + 4]) * 0.45f;
                    float br = SanitizeSample(input[src + 5]) * 0.45f;
                    float sl = SanitizeSample(input[src + 6]) * 0.45f;
                    float sr = SanitizeSample(input[src + 7]) * 0.45f;
                    l = SanitizeSample(input[src]) + fc + lfe + bl + sl;
                    r = SanitizeSample(input[src + 1]) + fc + lfe + br + sr;
                    break;
                }
                default:
                    if (inputChannels > 8)
                    {
                        float fc = SanitizeSample(input[src + 2]) * 0.7071f;
                        float lfe = SanitizeSample(input[src + 3]) * 0.7071f;
                        float bl = SanitizeSample(input[src + 4]) * 0.45f;
                        float br = SanitizeSample(input[src + 5]) * 0.45f;
                        float sl = SanitizeSample(input[src + 6]) * 0.45f;
                        float sr = SanitizeSample(input[src + 7]) * 0.45f;
                        l = SanitizeSample(input[src]) + fc + lfe + bl + sl;
                        r = SanitizeSample(input[src + 1]) + fc + lfe + br + sr;
                        for (int ch = 8; ch < inputChannels; ch++)
                        {
                            float s = SanitizeSample(input[src + ch]) * extraWeight;
                            if ((ch & 1) == 0)
                            {
                                l += s;
                            }
                            else
                            {
                                r += s;
                            }
                        }
                        l = SoftKneeLimit(l);
                        r = SoftKneeLimit(r);
                    }
                    else
                    {
                        // Odd channel counts (3, 5, 7): fold remaining channels evenly without loss.
                        l = SanitizeSample(input[src]);
                        r = inputChannels > 1 ? SanitizeSample(input[src + 1]) : l;
                        for (int ch = 2; ch < inputChannels; ch++)
                        {
                            float s = SanitizeSample(input[src + ch]) * 0.5f;
                            if (ch == 2)
                            {
                                l += s * 0.7071f;
                                r += s * 0.7071f;
                            }
                            else if ((ch & 1) == 0)
                            {
                                l += s;
                            }
                            else
                            {
                                r += s;
                            }
                        }
                        l = SoftKneeLimit(l);
                        r = SoftKneeLimit(r);
                    }
                    break;
            }

            stereoOut[i * 2] = l;
            stereoOut[i * 2 + 1] = r;
        }

        return frameCount;
    }

    public static float SoftKneeLimit(float x)
    {
        x = SanitizeSample(x);
        float absX = MathF.Abs(x);
        if (absX <= SoftKneeThreshold)
        {
            return x;
        }
        float headroom = LimiterCeiling - SoftKneeThreshold;
        float over = (absX - SoftKneeThreshold) / headroom;
        float limited = SoftKneeThreshold + headroom * (over / (1.0f + over));
        return x < 0f ? -limited : limited;
    }

    /// <summary>
    /// Computes bounded Windows master volume compensation gain (capped at +24 dB)
    /// and returns 0 when muted or below the silence threshold.
    /// </summary>
    public static float ComputeMasterVolumeCompensationGain(float masterVolumeScalar, bool isMuted)
    {
        if (isMuted || !float.IsFinite(masterVolumeScalar) || masterVolumeScalar < MasterVolumeSilenceThreshold)
        {
            return 0.0f;
        }

        if (masterVolumeScalar >= 1.0f)
        {
            return 1.0f;
        }

        float compensation = 1.0f / masterVolumeScalar;
        return Math.Clamp(compensation, 1.0f, MaxMasterVolumeCompensationGain);
    }

    public static float NormalizeMasterVolumeSample(
        float sample,
        float compensationGain,
        float noiseFloorThreshold = NoiseFloorSilenceThreshold)
    {
        if (compensationGain <= 0.0f || !float.IsFinite(sample))
        {
            return 0.0f;
        }

        if (compensationGain <= 1.0f)
        {
            return sample;
        }

        if (MathF.Abs(sample) <= noiseFloorThreshold)
        {
            return 0.0f;
        }

        return SoftKneeLimit(sample * compensationGain);
    }

    public static void NormalizeStereoWithMasterVolume(
        Span<float> stereoInterleaved,
        float masterVolumeScalar,
        bool isMuted,
        float noiseFloorThreshold = NoiseFloorSilenceThreshold)
    {
        float gain = ComputeMasterVolumeCompensationGain(masterVolumeScalar, isMuted);
        if (gain <= 0.0f)
        {
            stereoInterleaved.Clear();
            return;
        }

        if (gain <= 1.0f)
        {
            return;
        }

        for (int i = 0; i < stereoInterleaved.Length; i++)
        {
            stereoInterleaved[i] = NormalizeMasterVolumeSample(stereoInterleaved[i], gain, noiseFloorThreshold);
        }
    }

    public void ProcessStereoInPlace(Span<float> stereoFrames)
    {
        int frames = stereoFrames.Length / 2;
        for (int i = 0; i < frames; i++)
        {
            int idx = i * 2;
            float inL = SanitizeSample(stereoFrames[idx]);
            float hpL = B0 * inL + z1L;
            z1L = B1 * inL - A1 * hpL + z2L;
            z2L = B2 * inL - A2 * hpL;
            stereoFrames[idx] = SoftKneeLimit(hpL);

            float inR = SanitizeSample(stereoFrames[idx + 1]);
            float hpR = B0 * inR + z1R;
            z1R = B1 * inR - A1 * hpR + z2R;
            z2R = B2 * inR - A2 * hpR;
            stereoFrames[idx + 1] = SoftKneeLimit(hpR);
        }

        z1L = SanitizeSample(z1L);
        z2L = SanitizeSample(z2L);
        z1R = SanitizeSample(z1R);
        z2R = SanitizeSample(z2R);
    }

    public void ProcessStereoCrossoverInPlace(Span<float> stereoFrames)
    {
        int frames = stereoFrames.Length / 2;
        for (int i = 0; i < frames; i++)
        {
            StepCrossoverSmoothing();
            int idx = i * 2;
            float inL = SanitizeSample(stereoFrames[idx]);
            float subL = lpB0 * inL + lpZ1L;
            lpZ1L = lpB1 * inL - lpA1 * subL + lpZ2L;
            lpZ2L = lpB2 * inL - lpA2 * subL;

            float midL = hpB0 * inL + hpZ1L;
            hpZ1L = hpB1 * inL - hpA1 * midL + hpZ2L;
            hpZ2L = hpB2 * inL - hpA2 * midL;

            // Invert HPF sign so 2nd-order Butterworth LPF - HPF sums to unity magnitude.
            float outL = subL * subBassGain - midL * midTextureGain;
            stereoFrames[idx] = SoftKneeLimit(outL);

            float inR = SanitizeSample(stereoFrames[idx + 1]);
            float subR = lpB0 * inR + lpZ1R;
            lpZ1R = lpB1 * inR - lpA1 * subR + lpZ2R;
            lpZ2R = lpB2 * inR - lpA2 * subR;

            float midR = hpB0 * inR + hpZ1R;
            hpZ1R = hpB1 * inR - hpA1 * midR + hpZ2R;
            hpZ2R = hpB2 * inR - hpA2 * midR;

            float outR = subR * subBassGain - midR * midTextureGain;
            stereoFrames[idx + 1] = SoftKneeLimit(outR);
        }

        lpZ1L = SanitizeSample(lpZ1L);
        lpZ2L = SanitizeSample(lpZ2L);
        lpZ1R = SanitizeSample(lpZ1R);
        lpZ2R = SanitizeSample(lpZ2R);
        hpZ1L = SanitizeSample(hpZ1L);
        hpZ2L = SanitizeSample(hpZ2L);
        hpZ1R = SanitizeSample(hpZ1R);
        hpZ2R = SanitizeSample(hpZ2R);
    }
}

/// <summary>
/// Bounded low-latency ring buffer (20-30 ms) using a drop-oldest policy
/// to prevent audio-haptics lag accumulation without heap allocations.
/// </summary>
public sealed class BoundedLatencyRingBuffer
{
    private readonly float[] buffer;
    private int head;
    private int tail;
    private int count;

    public BoundedLatencyRingBuffer(int capacitySamples = 48000 * 2 * 25 / 1000) // 25 ms stereo @ 48 kHz
    {
        buffer = new float[Math.Max(2, capacitySamples)];
    }

    public int Capacity => buffer.Length;
    public int Count => count;
    public int DroppedSamples { get; private set; }

    public void WriteDropOldest(ReadOnlySpan<float> samples)
    {
        for (int i = 0; i < samples.Length; i++)
        {
            if (count == buffer.Length)
            {
                tail = (tail + 1) % buffer.Length;
                count--;
                DroppedSamples++;
            }
            buffer[head] = samples[i];
            head = (head + 1) % buffer.Length;
            count++;
        }
    }

    public int Read(Span<float> destination)
    {
        int toRead = Math.Min(destination.Length, count);
        for (int i = 0; i < toRead; i++)
        {
            destination[i] = buffer[tail];
            tail = (tail + 1) % buffer.Length;
            count--;
        }
        return toRead;
    }
}
