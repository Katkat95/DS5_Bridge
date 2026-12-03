using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace DS5Bridge.AudioHelper.Tests;

public class TransportDynamicsAdapterTests
{
    [Fact]
    public void UsbMode_PreservesFullBandDynamics()
    {
        var adapter = new TransportDynamicsAdapter(TransportLinkState.Usb);
        Assert.Equal(TransportLinkState.Usb, adapter.ActiveMode);
        Assert.Equal(1.0f, adapter.CurrentGainScale);

        float l = 0.5f;
        float r = -0.5f;
        adapter.ProcessSample(ref l, ref r);

        Assert.Equal(0.5f, l, precision: 5);
        Assert.Equal(-0.5f, r, precision: 5);
    }

    [Fact]
    public void BluetoothMode_ConstrainsCeilingAndSlewRate()
    {
        var adapter = new TransportDynamicsAdapter(TransportLinkState.Bluetooth);
        Assert.Equal(TransportLinkState.Bluetooth, adapter.ActiveMode);
        Assert.True(adapter.CurrentCeiling < TransportDynamicsAdapter.UsbProfile.LimiterCeiling);

        // Large step transient should be slew-rate limited on the first sample.
        float l = 1.0f;
        float r = -1.0f;
        adapter.ProcessSample(ref l, ref r);
        Assert.True(MathF.Abs(l) <= TransportDynamicsAdapter.BluetoothProfile.SlewRateLimitPerSample + 1e-4f);
        Assert.True(MathF.Abs(r) <= TransportDynamicsAdapter.BluetoothProfile.SlewRateLimitPerSample + 1e-4f);

        // Sustained peak must stay below Bluetooth limiter ceiling.
        for (int i = 0; i < 64; i++)
        {
            l = 2.0f;
            r = -2.0f;
            adapter.ProcessSample(ref l, ref r);
        }

        Assert.True(l < TransportDynamicsAdapter.BluetoothProfile.LimiterCeiling);
        Assert.True(r > -TransportDynamicsAdapter.BluetoothProfile.LimiterCeiling);
    }

    [Fact]
    public void ModeTransition_SmoothsWithoutDiscontinuityAndIgnoresDisconnect()
    {
        var adapter = new TransportDynamicsAdapter(TransportLinkState.Usb);
        adapter.SetTransportMode(TransportLinkState.Bluetooth);
        Assert.Equal(TransportLinkState.Bluetooth, adapter.ActiveMode);

        // Disconnected/Suspended must preserve last active transport dynamics profile.
        adapter.SetTransportMode(TransportLinkState.Disconnected);
        Assert.Equal(TransportLinkState.Bluetooth, adapter.ActiveMode);

        float initialGain = adapter.CurrentGainScale;
        for (int i = 0; i < 4800; i++)
        {
            float l = 0.4f;
            float r = 0.4f;
            adapter.ProcessSample(ref l, ref r);
        }

        Assert.True(adapter.CurrentGainScale < initialGain);
        Assert.Equal(TransportDynamicsAdapter.BluetoothProfile.OutputGainScale, adapter.CurrentGainScale, precision: 2);
    }

    [Fact]
    public void ProcessSample_AllocatesZeroBytes()
    {
        var adapter = new TransportDynamicsAdapter(TransportLinkState.Bluetooth);
        float l = 0.3f;
        float r = -0.3f;
        adapter.ProcessSample(ref l, ref r);

        var before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 2000; i++)
        {
            l = 0.6f;
            r = -0.6f;
            adapter.ProcessSample(ref l, ref r);
        }
        var after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(before, after);
    }
}
