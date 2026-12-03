using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class AcousticDelayBufferTests
{
    [Fact]
    public void DefaultsToZeroMsAndPreAllocatesStaticBufferUnder60KB()
    {
        var delay = new AcousticDelayBuffer();

        Assert.Equal(0.0f, delay.DelayMs);
        Assert.Equal(0, delay.DelayFrames);
        Assert.InRange(delay.BufferSizeBytes, 57_000, 60_000);
    }

    [Fact]
    public void ZeroMsDelay_PassesThroughWithoutDelay()
    {
        var delay = new AcousticDelayBuffer();
        float[] stereo = [0.25f, -0.25f, 0.5f, -0.5f];
        float[] expected = (float[])stereo.Clone();

        delay.ProcessStereoInPlace(stereo);

        Assert.Equal(expected, stereo);
    }

    [Fact]
    public void ConfiguredDelay_DelaysImpulseByExactFrameCount()
    {
        var delay = new AcousticDelayBuffer(sampleRate: 48000, initialDelayMs: 10.0f);
        Assert.Equal(480, delay.DelayFrames);

        // 480 frames = 10 ms @ 48 kHz
        float[] stereo = new float[500 * 2];
        stereo[0] = 0.8f;
        stereo[1] = -0.8f;

        delay.ProcessStereoInPlace(stereo);

        for (int i = 0; i < 480; i++)
        {
            Assert.Equal(0.0f, stereo[i * 2]);
            Assert.Equal(0.0f, stereo[i * 2 + 1]);
        }

        Assert.Equal(0.8f, stereo[480 * 2]);
        Assert.Equal(-0.8f, stereo[480 * 2 + 1]);
    }

    [Fact]
    public void DelayIsClampedToMax150MsAndZeroAllocationsInHotPath()
    {
        var delay = new AcousticDelayBuffer();
        delay.SetDelayMs(250.0f);
        Assert.Equal(150.0f, delay.DelayMs);
        Assert.Equal(7200, delay.DelayFrames);

        float[] stereo = new float[960];
        Array.Fill(stereo, 0.1f);
        delay.ProcessStereoInPlace(stereo);

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 100; i++)
        {
            delay.ProcessStereoInPlace(stereo);
        }
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
    }

    [Fact]
    public void DynamicDelayChange_CrossfadesSmoothlyWithoutClickOrAllocation()
    {
        var delay = new AcousticDelayBuffer(sampleRate: 48000, initialDelayMs: 0.0f);

        // Prime buffer with a steady 0.6f signal at 0 ms delay
        float[] warmup = new float[600 * 2];
        Array.Fill(warmup, 0.6f);
        delay.ProcessStereoInPlace(warmup);

        // Switch delay to 10 ms (480 frames) while active:
        // Without crossfade, output would jump immediately to 0.6f or 0.0f;
        // let's feed 0.0f after switching to 5 ms (240 frames) where old=0ms (0.0f) and new=5ms (0.6f).
        delay.SetDelayMs(5.0f);
        Assert.Equal(240, delay.DelayFrames);

        float[] transition = new float[240 * 2]; // all zeros input -> old delay (0ms) reads 0.0f, new delay (5ms) reads 0.6f
        long before = GC.GetAllocatedBytesForCurrentThread();
        delay.ProcessStereoInPlace(transition);
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
        Assert.False(delay.IsCrossfading);

        // First sample should be close to old delay (0.0f), last sample close to new delay (0.6f), monotonically increasing
        Assert.InRange(transition[0], 0.0f, 0.01f);
        Assert.InRange(transition[(240 - 1) * 2], 0.59f, 0.61f);
        for (int i = 1; i < 240; i++)
        {
            Assert.True(transition[i * 2] >= transition[(i - 1) * 2] - 1e-6f);
            Assert.True(transition[i * 2] - transition[(i - 1) * 2] < 0.01f);
        }
    }
}
