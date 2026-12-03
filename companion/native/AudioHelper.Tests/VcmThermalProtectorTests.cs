using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class VcmThermalProtectorTests
{
    [Fact]
    public void SustainedHighPower_TriggersThermalThrottlingAndRecoversAfterCooldown()
    {
        // Use a shorter time constant (0.1s) for fast deterministic unit testing
        var protector = new VcmThermalProtector(
            sampleRate: 48000,
            timeConstantSeconds: 0.1f,
            startThrottlePower: 0.25f,
            fullThrottlePower: 0.50f,
            minGain: 0.35f);

        // Feed sustained 0.85 amplitude (power = 0.7225 > 0.50) for 0.5 seconds
        for (int i = 0; i < 24000; i++)
        {
            float l = 0.85f;
            float r = 0.85f;
            protector.ProcessSample(ref l, ref r);
        }

        Assert.True(protector.IsThrottling);
        Assert.Equal(1, protector.ThrottleActivationCount);
        Assert.True(protector.CurrentGain < 0.50f, $"Expected gain < 0.50, got {protector.CurrentGain}");
        Assert.True(protector.CurrentGain >= 0.34f);

        // Cooldown with silence for 1.0 second
        for (int i = 0; i < 48000; i++)
        {
            float l = 0.0f;
            float r = 0.0f;
            protector.ProcessSample(ref l, ref r);
        }

        Assert.False(protector.IsThrottling);
        Assert.True(protector.CurrentGain > 0.95f, $"Expected gain > 0.95 after cooldown, got {protector.CurrentGain}");
    }

    [Fact]
    public void NormalShortTransients_DoNotTriggerThermalThrottling()
    {
        var protector = new VcmThermalProtector(
            sampleRate: 48000,
            timeConstantSeconds: 5.0f);

        // Short 20 ms burst at full scale should not trip 5s thermal integrator
        for (int i = 0; i < 960; i++)
        {
            float l = 1.0f;
            float r = -1.0f;
            protector.ProcessSample(ref l, ref r);
        }

        Assert.False(protector.IsThrottling);
        Assert.Equal(0, protector.ThrottleActivationCount);
        Assert.Equal(1.0f, protector.CurrentGain);
    }

    [Fact]
    public void ProcessStereoInPlace_SteadyState_ZeroAllocations()
    {
        var protector = new VcmThermalProtector();
        float[] buffer = new float[960];
        Array.Fill(buffer, 0.3f);

        protector.ProcessStereoInPlace(buffer);

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 100; i++)
        {
            protector.ProcessStereoInPlace(buffer);
        }
        long after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(0, after - before);
    }
}
