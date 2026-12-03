using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class HapticsDspSanitizationTests
{
    [Theory]
    [InlineData(float.NaN)]
    [InlineData(float.PositiveInfinity)]
    [InlineData(float.NegativeInfinity)]
    [InlineData(1e-30f)]
    [InlineData(-1e-25f)]
    [InlineData(0.0f)]
    public void SanitizeSample_ReplacesAnomalousAndDenormalValuesWithZero(float input)
    {
        float result = HapticsDspPipeline.SanitizeSample(input);
        Assert.Equal(0.0f, result);
        Assert.True(float.IsFinite(result));
    }

    [Theory]
    [InlineData(0.5f)]
    [InlineData(-0.75f)]
    [InlineData(1.0f)]
    [InlineData(-1.0f)]
    public void SanitizeSample_PreservesValidFiniteValues(float input)
    {
        Assert.Equal(input, HapticsDspPipeline.SanitizeSample(input));
    }

    [Fact]
    public void SanitizeInPlace_SanitizesNonFiniteAndDenormalsWithoutAllocations()
    {
        float[] buffer = [0.25f, float.NaN, float.PositiveInfinity, 1e-32f, float.NegativeInfinity, -0.5f, 0.0f];

        var before = GC.GetAllocatedBytesForCurrentThread();
        int count = HapticsDspPipeline.SanitizeInPlace(buffer);
        var after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
        Assert.Equal(4, count);
        Assert.Equal([0.25f, 0.0f, 0.0f, 0.0f, 0.0f, -0.5f, 0.0f], buffer);
    }

    [Fact]
    public void SoftKneeLimit_ReturnsZeroForNonFiniteInputs()
    {
        Assert.Equal(0.0f, HapticsDspPipeline.SoftKneeLimit(float.NaN));
        Assert.Equal(0.0f, HapticsDspPipeline.SoftKneeLimit(float.PositiveInfinity));
        Assert.Equal(0.0f, HapticsDspPipeline.SoftKneeLimit(float.NegativeInfinity));
    }

    [Fact]
    public void DownmixToStereoWithLfe_DoesNotPoisonFiniteChannelsWhenOneChannelIsNonFinite()
    {
        // 5.1: FL, FR, FC, LFE, BL, BR
        float[] input = [float.NaN, 0.4f, 0.0f, 0.5f, float.PositiveInfinity, -1e-30f];
        float[] stereoOut = new float[2];

        int frames = HapticsDspPipeline.DownmixToStereoWithLfe(input, 6, stereoOut);

        Assert.Equal(1, frames);
        Assert.True(float.IsFinite(stereoOut[0]));
        Assert.True(float.IsFinite(stereoOut[1]));
        Assert.Equal(0.5f * 0.7071f, stereoOut[0], precision: 4);
        Assert.Equal(0.4f + 0.5f * 0.7071f, stereoOut[1], precision: 4);
    }

    [Fact]
    public void ProcessStereoInPlace_RecoversCleanlyAfterNonFiniteSamples()
    {
        var pipeline = new HapticsDspPipeline();
        float[] buffer = [float.NaN, float.PositiveInfinity, float.NegativeInfinity, 1e-35f, 0.5f, -0.5f];

        pipeline.ProcessStereoInPlace(buffer);

        for (int i = 0; i < buffer.Length; i++)
        {
            Assert.True(float.IsFinite(buffer[i]));
        }

        Assert.NotEqual(0.0f, buffer[4]);
        Assert.NotEqual(0.0f, buffer[5]);
    }
}
