using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class DualSenseChassisEqTests
{
    private static float MeasureRms(ReadOnlySpan<float> stereo, int skipFrames = 960)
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
    public void ChassisEq_AttenuatesPrimaryAndSecondaryResonances()
    {
        var eq = new DualSenseChassisEq();

        float[] at175Hz = GenerateStereoSine(175.0f);
        float in175 = MeasureRms(at175Hz);
        eq.ProcessStereoInPlace(at175Hz);
        float out175 = MeasureRms(at175Hz);

        eq.Reset();
        float[] at340Hz = GenerateStereoSine(340.0f);
        float in340 = MeasureRms(at340Hz);
        eq.ProcessStereoInPlace(at340Hz);
        float out340 = MeasureRms(at340Hz);

        // -4.5 dB ~ 0.595, -3.0 dB ~ 0.708
        Assert.InRange(out175 / in175, 0.50f, 0.70f);
        Assert.InRange(out340 / in340, 0.62f, 0.80f);
    }

    [Fact]
    public void ChassisEq_BypassWhenDisabled_PreservesSignal()
    {
        var eq = new DualSenseChassisEq(enabled: false);
        float[] buf = GenerateStereoSine(175.0f, frames: 240);
        float[] expected = (float[])buf.Clone();

        eq.ProcessStereoInPlace(buf);

        Assert.Equal(expected, buf);
    }

    [Fact]
    public void ChassisEq_SteadyState_ZeroAllocations()
    {
        var eq = new DualSenseChassisEq();
        float[] buf = GenerateStereoSine(175.0f, frames: 480);

        eq.ProcessStereoInPlace(buf);

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 100; i++)
        {
            eq.ProcessStereoInPlace(buf);
        }
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
    }
}
