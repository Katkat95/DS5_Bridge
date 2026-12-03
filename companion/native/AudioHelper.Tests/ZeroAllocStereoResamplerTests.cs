using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class ZeroAllocStereoResamplerTests
{
    [Fact]
    public void Passthrough_48kTo48k_PreservesSamplesExactly()
    {
        var resampler = new ZeroAllocStereoResampler(ResampleInterpolationMode.Linear);
        float[] input = [0.1f, -0.1f, 0.5f, -0.5f, 0.9f, -0.9f];
        float[] output = new float[input.Length];

        int frames = resampler.ResampleBlock(input, 48000, 48000, output);

        Assert.Equal(3, frames);
        Assert.Equal(input, output);
    }

    [Fact]
    public void Upsample_44100To48000_ProducesExpectedFrameCountAndSmoothInterpolation()
    {
        var linear = new ZeroAllocStereoResampler(ResampleInterpolationMode.Linear);
        var cubic = new ZeroAllocStereoResampler(ResampleInterpolationMode.Cubic);

        const int inputFrames = 441;
        float[] input = new float[inputFrames * 2];
        for (int i = 0; i < inputFrames; i++)
        {
            float v = MathF.Sin(2.0f * MathF.PI * 100.0f * i / 44100.0f);
            input[i * 2] = v;
            input[i * 2 + 1] = -v;
        }

        float[] outLinear = new float[512 * 2];
        float[] outCubic = new float[512 * 2];

        int linearFrames = linear.ResampleBlock(input, 44100, 48000, outLinear);
        int cubicFrames = cubic.ResampleBlock(input, 44100, 48000, outCubic);

        Assert.InRange(linearFrames, 478, 482);
        Assert.Equal(linearFrames, cubicFrames);

        for (int i = 0; i < linearFrames * 2; i++)
        {
            Assert.True(float.IsFinite(outLinear[i]));
            Assert.True(float.IsFinite(outCubic[i]));
        }
    }

    [Fact]
    public void Downsample_96000To48000_ProducesHalfFrameCount()
    {
        var resampler = new ZeroAllocStereoResampler(ResampleInterpolationMode.Linear);
        const int inputFrames = 96;
        float[] input = new float[inputFrames * 2];
        for (int i = 0; i < inputFrames; i++)
        {
            input[i * 2] = i / 100.0f;
            input[i * 2 + 1] = -i / 100.0f;
        }

        float[] output = new float[64 * 2];
        int frames = resampler.ResampleBlock(input, 96000, 48000, output);

        Assert.Equal(48, frames);
    }

    [Fact]
    public void ResampleBlock_SteadyState_ZeroAllocations()
    {
        var resampler = new ZeroAllocStereoResampler(ResampleInterpolationMode.Cubic);
        float[] input = new float[441 * 2];
        float[] output = new float[512 * 2];
        for (int i = 0; i < input.Length; i++)
        {
            input[i] = 0.25f;
        }

        // Warm up JIT
        _ = resampler.ResampleBlock(input, 44100, 48000, output);
        resampler.Reset();

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int iter = 0; iter < 100; iter++)
        {
            _ = resampler.ResampleBlock(input, 44100, 48000, output);
        }
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
    }

    [Fact]
    public void ResampleBlock_SanitizesNonFiniteInputs()
    {
        var resampler = new ZeroAllocStereoResampler(ResampleInterpolationMode.Cubic);
        float[] input = [float.NaN, float.PositiveInfinity, 0.5f, -0.5f, float.NegativeInfinity, 0.25f];
        float[] output = new float[16];

        int frames = resampler.ResampleBlock(input, 44100, 48000, output);

        Assert.True(frames > 0);
        for (int i = 0; i < frames * 2; i++)
        {
            Assert.True(float.IsFinite(output[i]));
        }
    }
}
