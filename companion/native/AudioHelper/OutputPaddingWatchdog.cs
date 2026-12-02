using System;

namespace DS5Bridge.AudioHelper;

public enum PaddingAction
{
    Hold = 0,
    PadSilence = 1,
    TrimExcess = 2,
}

public readonly record struct PaddingSample(
    int CurrentPaddingFrames,
    int BufferFrames,
    double PaddingMs,
    PaddingAction Action,
    int AdjustmentFrames);

public sealed class OutputPaddingWatchdog
{
    private readonly double minTargetMs;
    private readonly double maxTargetMs;
    private bool hasSample;

    public OutputPaddingWatchdog(double minTargetMs = 5.0, double maxTargetMs = 15.0)
    {
        this.minTargetMs = Math.Max(0.5, minTargetMs);
        this.maxTargetMs = Math.Max(this.minTargetMs + 0.5, maxTargetMs);
    }

    public int LastPaddingFrames { get; private set; }
    public double LastPaddingMs { get; private set; }
    public double MinObservedPaddingMs { get; private set; }
    public double MaxObservedPaddingMs { get; private set; }
    public long UnderrunRiskCount { get; private set; }
    public long HighLatencyCount { get; private set; }

    public PaddingSample Observe(int currentPaddingFrames, int bufferFrames, int sampleRate)
    {
        var safeRate = Math.Max(1, sampleRate);
        var safePadding = Math.Max(0, currentPaddingFrames);
        var safeBuffer = Math.Max(safePadding, bufferFrames);
        var paddingMs = safePadding * 1000.0 / safeRate;

        LastPaddingFrames = safePadding;
        LastPaddingMs = paddingMs;
        if (!hasSample)
        {
            MinObservedPaddingMs = paddingMs;
            MaxObservedPaddingMs = paddingMs;
            hasSample = true;
        }
        else
        {
            if (paddingMs < MinObservedPaddingMs) MinObservedPaddingMs = paddingMs;
            if (paddingMs > MaxObservedPaddingMs) MaxObservedPaddingMs = paddingMs;
        }

        var minFrames = (int)Math.Ceiling(minTargetMs * safeRate / 1000.0);
        var maxFrames = Math.Max(minFrames + 1, (int)Math.Floor(maxTargetMs * safeRate / 1000.0));

        if (safePadding < minFrames)
        {
            UnderrunRiskCount++;
            var available = Math.Max(0, safeBuffer - safePadding);
            var padFrames = Math.Min(available, minFrames - safePadding);
            return new PaddingSample(safePadding, safeBuffer, paddingMs, PaddingAction.PadSilence, padFrames);
        }

        if (safePadding > maxFrames)
        {
            HighLatencyCount++;
            var trimFrames = safePadding - maxFrames;
            return new PaddingSample(safePadding, safeBuffer, paddingMs, PaddingAction.TrimExcess, trimFrames);
        }

        return new PaddingSample(safePadding, safeBuffer, paddingMs, PaddingAction.Hold, 0);
    }

    public void Reset()
    {
        hasSample = false;
        LastPaddingFrames = 0;
        LastPaddingMs = 0;
        MinObservedPaddingMs = 0;
        MaxObservedPaddingMs = 0;
        UnderrunRiskCount = 0;
        HighLatencyCount = 0;
    }
}
