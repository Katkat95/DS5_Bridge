using System.Text.Json;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class AudioHealthTelemetryTests
{
    [Fact]
    public void SnapshotAndFormatCompanionStatusLine_ExposesFormatPaddingDiscontinuitiesAndSessionState()
    {
        var telemetry = new AudioHealthTelemetry();
        telemetry.SetSessionState(AudioSessionHealthState.Active);
        telemetry.SetFormat(48000, 6, 32, "IeeeFloat");
        telemetry.SetPadding(240, 960, 1, 2);
        telemetry.RecordDiscontinuity();
        telemetry.RecordDiscontinuity();
        telemetry.SetSilent(false);

        var snap = telemetry.Snapshot();
        Assert.Equal(AudioSessionHealthState.Active, snap.SessionState);
        Assert.Equal(48000, snap.SampleRate);
        Assert.Equal(6, snap.Channels);
        Assert.Equal(32, snap.BitsPerSample);
        Assert.Equal("IeeeFloat", snap.Encoding);
        Assert.Equal(240, snap.CurrentPaddingFrames);
        Assert.Equal(960, snap.BufferFrames);
        Assert.Equal(5.0, snap.PaddingMs);
        Assert.Equal(2, snap.Discontinuities);
        Assert.False(snap.IsSilent);
        Assert.Equal(1, snap.UnderrunRisks);
        Assert.Equal(2, snap.HighLatencyEvents);

        string line = telemetry.FormatCompanionStatusLine();
        Assert.StartsWith("status: audio-health ", line);
        string json = line["status: audio-health ".Length..];
        using var doc = JsonDocument.Parse(json);
        Assert.Equal("active", doc.RootElement.GetProperty("sessionState").GetString());
        Assert.Equal(48000, doc.RootElement.GetProperty("sampleRate").GetInt32());
        Assert.Equal(240, doc.RootElement.GetProperty("currentPaddingFrames").GetInt32());
        Assert.Equal(2, doc.RootElement.GetProperty("discontinuities").GetInt64());
    }

    [Fact]
    public void Reset_ClearsAllHealthIndicators()
    {
        var telemetry = new AudioHealthTelemetry();
        telemetry.SetSessionState(AudioSessionHealthState.Silent);
        telemetry.SetFormat(96000, 2, 24, "Pcm");
        telemetry.SetPadding(480, 1920, 3, 4);
        telemetry.RecordDiscontinuity();
        telemetry.SetSilent(true);

        telemetry.Reset();
        var snap = telemetry.Snapshot();

        Assert.Equal(AudioSessionHealthState.Idle, snap.SessionState);
        Assert.Equal(0, snap.SampleRate);
        Assert.Equal(0, snap.CurrentPaddingFrames);
        Assert.Equal(0, snap.Discontinuities);
        Assert.False(snap.IsSilent);
    }
}
