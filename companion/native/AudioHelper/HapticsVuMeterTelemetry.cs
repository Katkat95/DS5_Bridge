using System;
using System.Globalization;
using System.Threading;

namespace DS5Bridge.AudioHelper;

public readonly record struct HapticsVuMeterSnapshot(
    int RmsLeftPermille,
    int RmsRightPermille,
    int PeakLeftPermille,
    int PeakRightPermille,
    int LimiterReductionPermille,
    long Sequence);

/// <summary>
/// Zero-allocation, low-rate (10-20 Hz) VU meter telemetry aggregator for
/// RMS, Peak, and Limiter gain-reduction metrics exported to Companion diagnostics.
/// </summary>
public sealed class HapticsVuMeterTelemetry
{
    public const int MinRateHz = 10;
    public const int MaxRateHz = 20;
    public const int DefaultRateHz = 15;

    private readonly int windowSamples;

    // Audio-thread accumulators (single-producer)
    private double sumSqL;
    private double sumSqR;
    private float peakL;
    private float peakR;
    private float maxLimiterReduction;
    private int accumulatedSamples;

    // Published snapshot fields (lock-free atomic reads)
    private int pubRmsLPermille;
    private int pubRmsRPermille;
    private int pubPeakLPermille;
    private int pubPeakRPermille;
    private int pubLimiterReductionPermille;
    private long pubSequence;
    private long lastConsumedSequence;

    public HapticsVuMeterTelemetry(int sampleRate = HapticsDspPipeline.TargetSampleRate, int exportRateHz = DefaultRateHz)
    {
        int clampedRate = Math.Clamp(exportRateHz, MinRateHz, MaxRateHz);
        int safeSampleRate = Math.Max(8000, sampleRate);
        windowSamples = Math.Max(1, safeSampleRate / clampedRate);
    }

    public int WindowSamples => windowSamples;

    public void RecordSample(float preLimitL, float preLimitR, float postLimitL, float postLimitR)
    {
        float pL = HapticsDspPipeline.SanitizeSample(postLimitL);
        float pR = HapticsDspPipeline.SanitizeSample(postLimitR);
        float preL = MathF.Abs(HapticsDspPipeline.SanitizeSample(preLimitL));
        float preR = MathF.Abs(HapticsDspPipeline.SanitizeSample(preLimitR));
        float absPostL = MathF.Abs(pL);
        float absPostR = MathF.Abs(pR);

        sumSqL += pL * pL;
        sumSqR += pR * pR;
        if (absPostL > peakL) peakL = absPostL;
        if (absPostR > peakR) peakR = absPostR;

        float reductionL = preL > 1.0e-5f && absPostL < preL ? 1.0f - (absPostL / preL) : 0.0f;
        float reductionR = preR > 1.0e-5f && absPostR < preR ? 1.0f - (absPostR / preR) : 0.0f;
        float reduction = MathF.Max(reductionL, reductionR);
        if (reduction > maxLimiterReduction) maxLimiterReduction = reduction;

        accumulatedSamples++;
        if (accumulatedSamples >= windowSamples)
        {
            PublishWindow();
        }
    }

    private void PublishWindow()
    {
        int count = Math.Max(1, accumulatedSamples);
        float rmsL = MathF.Sqrt((float)(sumSqL / count));
        float rmsR = MathF.Sqrt((float)(sumSqR / count));

        Volatile.Write(ref pubRmsLPermille, ToPermille(rmsL));
        Volatile.Write(ref pubRmsRPermille, ToPermille(rmsR));
        Volatile.Write(ref pubPeakLPermille, ToPermille(peakL));
        Volatile.Write(ref pubPeakRPermille, ToPermille(peakR));
        Volatile.Write(ref pubLimiterReductionPermille, ToPermille(maxLimiterReduction));
        Interlocked.Increment(ref pubSequence);

        sumSqL = 0.0;
        sumSqR = 0.0;
        peakL = 0.0f;
        peakR = 0.0f;
        maxLimiterReduction = 0.0f;
        accumulatedSamples = 0;
    }

    public HapticsVuMeterSnapshot Snapshot()
    {
        return new HapticsVuMeterSnapshot(
            RmsLeftPermille: Volatile.Read(ref pubRmsLPermille),
            RmsRightPermille: Volatile.Read(ref pubRmsRPermille),
            PeakLeftPermille: Volatile.Read(ref pubPeakLPermille),
            PeakRightPermille: Volatile.Read(ref pubPeakRPermille),
            LimiterReductionPermille: Volatile.Read(ref pubLimiterReductionPermille),
            Sequence: Interlocked.Read(ref pubSequence));
    }

    public bool TryConsumeUpdated(out HapticsVuMeterSnapshot snapshot)
    {
        long seq = Interlocked.Read(ref pubSequence);
        if (seq == lastConsumedSequence)
        {
            snapshot = default;
            return false;
        }

        lastConsumedSequence = seq;
        snapshot = Snapshot();
        return true;
    }

    public static bool TryFormatCompanionLine(
        in HapticsVuMeterSnapshot snapshot,
        Span<char> destination,
        out int charsWritten)
    {
        charsWritten = 0;
        if (!TryAppend(destination, ref charsWritten, "status: haptics-vu rmsL=")) return false;
        if (!TryAppendInt(destination, ref charsWritten, snapshot.RmsLeftPermille)) return false;
        if (!TryAppend(destination, ref charsWritten, " rmsR=")) return false;
        if (!TryAppendInt(destination, ref charsWritten, snapshot.RmsRightPermille)) return false;
        if (!TryAppend(destination, ref charsWritten, " peakL=")) return false;
        if (!TryAppendInt(destination, ref charsWritten, snapshot.PeakLeftPermille)) return false;
        if (!TryAppend(destination, ref charsWritten, " peakR=")) return false;
        if (!TryAppendInt(destination, ref charsWritten, snapshot.PeakRightPermille)) return false;
        if (!TryAppend(destination, ref charsWritten, " limiterGr=")) return false;
        if (!TryAppendInt(destination, ref charsWritten, snapshot.LimiterReductionPermille)) return false;
        if (!TryAppend(destination, ref charsWritten, " seq=")) return false;
        if (!TryAppendLong(destination, ref charsWritten, snapshot.Sequence)) return false;
        return true;
    }

    private static bool TryAppend(Span<char> dst, ref int pos, ReadOnlySpan<char> text)
    {
        if (pos + text.Length > dst.Length) return false;
        text.CopyTo(dst.Slice(pos));
        pos += text.Length;
        return true;
    }

    private static bool TryAppendInt(Span<char> dst, ref int pos, int value)
    {
        if (!value.TryFormat(dst.Slice(pos), out int written, provider: CultureInfo.InvariantCulture)) return false;
        pos += written;
        return true;
    }

    private static bool TryAppendLong(Span<char> dst, ref int pos, long value)
    {
        if (!value.TryFormat(dst.Slice(pos), out int written, provider: CultureInfo.InvariantCulture)) return false;
        pos += written;
        return true;
    }

    private static int ToPermille(float value)
    {
        if (!float.IsFinite(value) || value <= 0.0f) return 0;
        return Math.Clamp((int)MathF.Round(value * 1000.0f), 0, 1000);
    }
}
