using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class OutputPaddingWatchdogTests
{
    [Fact]
    public void Observe_EnforcesTargetLatencyWindowAndSuggestsAdjustments()
    {
        // 5 ms..15 ms at 48 kHz = 240..720 frames
        var watchdog = new OutputPaddingWatchdog(minTargetMs: 5.0, maxTargetMs: 15.0);

        // Within window (480 frames = 10 ms) -> Hold
        var hold = watchdog.Observe(currentPaddingFrames: 480, bufferFrames: 1920, sampleRate: 48000);
        Assert.Equal(PaddingAction.Hold, hold.Action);
        Assert.Equal(0, hold.AdjustmentFrames);
        Assert.Equal(10.0, hold.PaddingMs, precision: 2);

        // Below window (96 frames = 2 ms) -> PadSilence by 144 frames
        var low = watchdog.Observe(currentPaddingFrames: 96, bufferFrames: 1920, sampleRate: 48000);
        Assert.Equal(PaddingAction.PadSilence, low.Action);
        Assert.Equal(144, low.AdjustmentFrames);
        Assert.Equal(1, watchdog.UnderrunRiskCount);

        // Above window (960 frames = 20 ms) -> TrimExcess by 240 frames
        var high = watchdog.Observe(currentPaddingFrames: 960, bufferFrames: 1920, sampleRate: 48000);
        Assert.Equal(PaddingAction.TrimExcess, high.Action);
        Assert.Equal(240, high.AdjustmentFrames);
        Assert.Equal(1, watchdog.HighLatencyCount);

        Assert.Equal(2.0, watchdog.MinObservedPaddingMs, precision: 2);
        Assert.Equal(20.0, watchdog.MaxObservedPaddingMs, precision: 2);
    }
}
