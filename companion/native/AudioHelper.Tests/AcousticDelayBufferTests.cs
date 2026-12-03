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
}
