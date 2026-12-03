using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace DS5Bridge.AudioHelper.Tests;

public class HapticsVuMeterTelemetryTests
{
    [Fact]
    public void RecordSample_PublishesAtConfiguredLowRateWithRmsPeakAndLimiterGr()
    {
        var vu = new HapticsVuMeterTelemetry(sampleRate: 48000, exportRateHz: 15);
        Assert.Equal(3200, vu.WindowSamples);

        // Before completing a full window, no snapshot is published.
        for (int i = 0; i < vu.WindowSamples - 1; i++)
        {
            vu.RecordSample(1.0f, 0.5f, 0.8f, 0.5f);
        }
        Assert.False(vu.TryConsumeUpdated(out _));

        // Completing the window publishes RMS, Peak, and Limiter Gain Reduction.
        vu.RecordSample(1.0f, 0.5f, 0.8f, 0.5f);
        Assert.True(vu.TryConsumeUpdated(out var snapshot));
        Assert.Equal(1, snapshot.Sequence);
        Assert.Equal(800, snapshot.RmsLeftPermille);
        Assert.Equal(500, snapshot.RmsRightPermille);
        Assert.Equal(800, snapshot.PeakLeftPermille);
        Assert.Equal(500, snapshot.PeakRightPermille);
        Assert.Equal(200, snapshot.LimiterReductionPermille);

        // Subsequent consume without new window returns false.
        Assert.False(vu.TryConsumeUpdated(out _));
    }

    [Fact]
    public void TryFormatCompanionLine_FormatsZeroAllocSpan()
    {
        var snapshot = new HapticsVuMeterSnapshot(320, 280, 750, 620, 150, 42);
        Span<char> buffer = stackalloc char[160];

        Assert.True(HapticsVuMeterTelemetry.TryFormatCompanionLine(snapshot, buffer, out int written));
        string line = new string(buffer.Slice(0, written));
        Assert.Equal("status: haptics-vu rmsL=320 rmsR=280 peakL=750 peakR=620 limiterGr=150 seq=42", line);
    }

    [Fact]
    public void RecordSample_And_Format_AllocateZeroBytes()
    {
        var vu = new HapticsVuMeterTelemetry(sampleRate: 48000, exportRateHz: 20);
        Span<char> buffer = stackalloc char[160];

        // Warmup
        for (int i = 0; i < vu.WindowSamples; i++)
        {
            vu.RecordSample(0.9f, 0.4f, 0.7f, 0.4f);
        }
        vu.TryConsumeUpdated(out var warmSnap);
        HapticsVuMeterTelemetry.TryFormatCompanionLine(warmSnap, buffer, out _);

        var before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < vu.WindowSamples * 3; i++)
        {
            vu.RecordSample(0.9f, 0.4f, 0.7f, 0.4f);
        }
        if (vu.TryConsumeUpdated(out var snap))
        {
            HapticsVuMeterTelemetry.TryFormatCompanionLine(snap, buffer, out _);
        }
        var after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(before, after);
    }
}
