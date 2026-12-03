using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class ClickFreeFadeRampTests
{
    [Fact]
    public void FadeDurationIsClampedTo5To10Ms()
    {
        var tooShort = new ClickFreeFadeRamp(sampleRate: 48000, durationMs: 1.0f);
        var tooLong = new ClickFreeFadeRamp(sampleRate: 48000, durationMs: 25.0f);
        var defaultRamp = new ClickFreeFadeRamp(sampleRate: 48000);

        Assert.Equal(240, tooShort.FadeFrames);   // 5 ms @ 48 kHz
        Assert.Equal(480, tooLong.FadeFrames);    // 10 ms @ 48 kHz
        Assert.Equal(384, defaultRamp.FadeFrames); // 8 ms @ 48 kHz
    }

    [Fact]
    public void FadeInAndFadeOutAreMonotonicAndZeroAllocation()
    {
        var ramp = new ClickFreeFadeRamp(sampleRate: 48000, durationMs: 5.0f, startActive: false);
        Assert.Equal(FadeRampState.Muted, ramp.State);

        ramp.BeginFadeIn();
        float[] block = new float[240 * 2];
        Array.Fill(block, 1.0f);

        long before = GC.GetAllocatedBytesForCurrentThread();
        ramp.ApplyStereoInPlace(block);
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
        Assert.Equal(FadeRampState.Active, ramp.State);
        Assert.InRange(block[0], 0.0f, 0.01f);
        Assert.Equal(1.0f, block[^1], 3);

        for (int i = 1; i < 240; i++)
        {
            Assert.True(block[i * 2] >= block[(i - 1) * 2]);
            Assert.True(block[i * 2] - block[(i - 1) * 2] < 0.01f);
        }

        // Now fade out on pause / link disconnect
        ramp.BeginFadeOut();
        Array.Fill(block, 1.0f);
        ramp.ApplyStereoInPlace(block);

        Assert.Equal(FadeRampState.Muted, ramp.State);
        Assert.True(ramp.IsMuted);
        Assert.Equal(0.0f, block[^1], 5);
    }

    [Fact]
    public void ProfileTransitionFadesDownToZeroThenAutomaticallyFadesBackIn()
    {
        var ramp = new ClickFreeFadeRamp(sampleRate: 48000, durationMs: 5.0f, startActive: true);
        ramp.BeginProfileTransition();

        // 240 frames fade-out + 240 frames fade-in
        float[] transition = new float[480 * 2];
        Array.Fill(transition, 1.0f);
        ramp.ApplyStereoInPlace(transition);

        // Midpoint at frame 239 should be at zero
        Assert.Equal(0.0f, transition[239 * 2], 5);
        // End of fade-in at frame 479 should be back at 1.0
        Assert.Equal(1.0f, transition[479 * 2], 3);
        Assert.Equal(FadeRampState.Active, ramp.State);
    }
}
