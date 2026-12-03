using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class HapticsDspCrossoverTests
{
    private static float MeasureRms(ReadOnlySpan<float> stereo, int skipFrames = 480)
    {
        double sumSq = 0;
        int start = skipFrames * 2;
        int count = 0;
        for (int i = start; i < stereo.Length; i += 2)
        {
            sumSq += stereo[i] * stereo[i];
            count++;
        }
        return count > 0 ? MathF.Sqrt((float)(sumSq / count)) : 0f;
    }

    private static float[] GenerateStereoSine(float freqHz, int frames = 4800, float amp = 0.5f)
    {
        float[] buf = new float[frames * 2];
        for (int i = 0; i < frames; i++)
        {
            float s = amp * MathF.Sin(2.0f * MathF.PI * freqHz * i / HapticsDspPipeline.TargetSampleRate);
            buf[i * 2] = s;
            buf[i * 2 + 1] = -s;
        }
        return buf;
    }

    [Fact]
    public void SubBassOnlyGain_Passes40HzAndAttenuates500Hz()
    {
        var pipeline = new HapticsDspPipeline();
        pipeline.ConfigureCrossover(crossoverHz: 100.0f, subBassGain: 1.0f, midTextureGain: 0.0f);

        float[] low = GenerateStereoSine(40.0f);
        pipeline.ProcessStereoCrossoverInPlace(low);
        float lowRms = MeasureRms(low);

        pipeline.Reset();
        float[] high = GenerateStereoSine(500.0f);
        pipeline.ProcessStereoCrossoverInPlace(high);
        float highRms = MeasureRms(high);

        Assert.True(lowRms > 0.30f, $"Expected 40 Hz RMS > 0.30, got {lowRms}");
        Assert.True(highRms < 0.02f, $"Expected 500 Hz RMS < 0.02, got {highRms}");
    }

    [Fact]
    public void MidTextureOnlyGain_Passes500HzAndAttenuates40Hz()
    {
        var pipeline = new HapticsDspPipeline();
        pipeline.ConfigureCrossover(crossoverHz: 100.0f, subBassGain: 0.0f, midTextureGain: 1.0f);

        float[] low = GenerateStereoSine(40.0f);
        pipeline.ProcessStereoCrossoverInPlace(low);
        float lowRms = MeasureRms(low);

        pipeline.Reset();
        float[] high = GenerateStereoSine(500.0f);
        pipeline.ProcessStereoCrossoverInPlace(high);
        float highRms = MeasureRms(high);

        Assert.True(lowRms < 0.06f, $"Expected 40 Hz RMS < 0.06, got {lowRms}");
        Assert.True(highRms > 0.30f, $"Expected 500 Hz RMS > 0.30, got {highRms}");
    }

    [Fact]
    public void UnityGains_PreserveMagnitudeAcrossCrossoverFrequency()
    {
        var pipeline = new HapticsDspPipeline();
        pipeline.ConfigureCrossover(crossoverHz: 100.0f, subBassGain: 1.0f, midTextureGain: 1.0f);

        float[] atCrossover = GenerateStereoSine(100.0f, amp: 0.4f);
        float inputRms = MeasureRms(atCrossover);
        pipeline.ProcessStereoCrossoverInPlace(atCrossover);
        float outputRms = MeasureRms(atCrossover);

        Assert.InRange(outputRms / inputRms, 0.90f, 1.10f);
    }

    [Fact]
    public void ProcessStereoCrossoverInPlace_SteadyState_ZeroAllocations()
    {
        var pipeline = new HapticsDspPipeline();
        pipeline.ConfigureCrossover(95.0f, 1.2f, 0.8f);
        float[] buf = GenerateStereoSine(80.0f, frames: 480, amp: 0.3f);

        pipeline.ProcessStereoCrossoverInPlace(buf);

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 100; i++)
        {
            pipeline.ProcessStereoCrossoverInPlace(buf);
        }
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
    }

    [Fact]
    public void LiveCrossoverEdit_SmoothlyInterpolatesCoefficientsAndGainsWithoutAllocations()
    {
        var pipeline = new HapticsDspPipeline();
        pipeline.ConfigureCrossover(crossoverHz: 80.0f, subBassGain: 0.5f, midTextureGain: 0.5f);

        // Trigger a live slider edit with smoothTransition: true
        pipeline.ConfigureCrossover(crossoverHz: 120.0f, subBassGain: 1.5f, midTextureGain: 1.2f, smoothTransition: true);
        Assert.True(pipeline.IsSmoothing);
        Assert.Equal(0.5f, pipeline.SubBassGain); // Has not jumped immediately
        Assert.Equal(1.5f, pipeline.TargetSubBassGain);

        // Process 10 ms (480 frames) -> gains should advance smoothly partway toward target
        float[] step1 = GenerateStereoSine(60.0f, frames: 480, amp: 0.3f);
        long before = GC.GetAllocatedBytesForCurrentThread();
        pipeline.ProcessStereoCrossoverInPlace(step1);
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
        Assert.InRange(pipeline.SubBassGain, 0.9f, 1.4f);
        Assert.InRange(pipeline.MidTextureGain, 0.75f, 1.15f);

        // Process ~100 ms more -> should converge to exact targets and finish smoothing
        float[] settle = GenerateStereoSine(60.0f, frames: 4800, amp: 0.3f);
        pipeline.ProcessStereoCrossoverInPlace(settle);

        Assert.False(pipeline.IsSmoothing);
        Assert.Equal(1.5f, pipeline.SubBassGain, 4);
        Assert.Equal(1.2f, pipeline.MidTextureGain, 4);
    }
}
