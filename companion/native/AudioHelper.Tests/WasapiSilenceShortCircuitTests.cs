using NAudio.CoreAudioApi;
using Xunit;

namespace AudioHelper.Tests;

public class WasapiSilenceShortCircuitTests
{
    [Fact]
    public void TryShortCircuit_ResetsDspOnceOnEnteringSilenceAndSkipsMath()
    {
        var guard = new WasapiSilenceShortCircuit();
        var resetCalls = 0;

        // Active audio does not short-circuit
        Assert.False(guard.TryShortCircuit(AudioClientBufferFlags.None, 480, () => resetCalls++));
        Assert.False(guard.IsInSilence);
        Assert.Equal(0, resetCalls);

        // Entering silence triggers reset once
        Assert.True(guard.TryShortCircuit(AudioClientBufferFlags.Silent, 480, () => resetCalls++));
        Assert.True(guard.IsInSilence);
        Assert.Equal(1, resetCalls);
        Assert.Equal(1, guard.ShortCircuitedPackets);
        Assert.Equal(480, guard.ShortCircuitedFrames);

        // Consecutive silence frames do not re-trigger reset
        Assert.True(guard.TryShortCircuit(AudioClientBufferFlags.Silent, 480, () => resetCalls++));
        Assert.Equal(1, resetCalls);
        Assert.Equal(2, guard.ShortCircuitedPackets);
        Assert.Equal(960, guard.ShortCircuitedFrames);

        // Resuming audio clears inSilence so next silence resets again
        Assert.False(guard.TryShortCircuit(AudioClientBufferFlags.None, 480, () => resetCalls++));
        Assert.False(guard.IsInSilence);
        Assert.True(guard.TryShortCircuit(AudioClientBufferFlags.Silent, 240, () => resetCalls++));
        Assert.Equal(2, resetCalls);
    }
}
