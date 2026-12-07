using System;
using System.Runtime.InteropServices;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class V1_1AudioAndDetectionTests
{
    [Fact]
    public void SupportedSampleRates_Include44k1Through384k()
    {
        Assert.True(HapticsDspPipeline.IsSupportedInputSampleRate(44100));
        Assert.True(HapticsDspPipeline.IsSupportedInputSampleRate(48000));
        Assert.True(HapticsDspPipeline.IsSupportedInputSampleRate(96000));
        Assert.True(HapticsDspPipeline.IsSupportedInputSampleRate(192000));
        Assert.True(HapticsDspPipeline.IsSupportedInputSampleRate(384000));
        Assert.False(HapticsDspPipeline.IsSupportedInputSampleRate(8000));
    }

    [Fact]
    public void DownmixToStereoWithLfe_Folds51And71IntoStereo()
    {
        // 5.1: FL, FR, FC, LFE, BL, BR
        float[] input51 = [0.2f, 0.3f, 0.0f, 1.0f, 0.0f, 0.0f];
        Span<float> stereo = stackalloc float[2];
        int frames = HapticsDspPipeline.DownmixToStereoWithLfe(input51, 6, stereo);
        Assert.Equal(1, frames);
        Assert.True(stereo[0] > 0.8f);
        Assert.True(stereo[1] > 0.9f);

        // 7.1: FL, FR, FC, LFE, BL, BR, SL, SR
        float[] input71 = [0.1f, 0.1f, 0.0f, 1.0f, 0.0f, 0.0f, 0.2f, 0.2f];
        frames = HapticsDspPipeline.DownmixToStereoWithLfe(input71, 8, stereo);
        Assert.Equal(1, frames);
        Assert.True(stereo[0] > 0.85f);

        // 7.1.4 (12ch) spatial audio: height channels (8..11) are preserved without saturation.
        float[] input714 = [0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f, 1.0f];
        frames = HapticsDspPipeline.DownmixToStereoWithLfe(input714, 12, stereo);
        Assert.Equal(1, frames);
        Assert.True(stereo[0] > 0.3f);
        Assert.True(stereo[1] > 0.3f);

        // Full-scale 16ch spatial audio burst does not saturate above LimiterCeiling.
        float[] input16 = new float[16];
        Array.Fill(input16, 1.0f);
        frames = HapticsDspPipeline.DownmixToStereoWithLfe(input16, 16, stereo);
        Assert.Equal(1, frames);
        Assert.InRange(stereo[0], -HapticsDspPipeline.LimiterCeiling, HapticsDspPipeline.LimiterCeiling);
        Assert.InRange(stereo[1], -HapticsDspPipeline.LimiterCeiling, HapticsDspPipeline.LimiterCeiling);
    }

    [Fact]
    public void SubsonicFilterAndSoftKneeLimiter_AttenuateDcAndClampPeaks()
    {
        var dsp = new HapticsDspPipeline();
        float[] block = new float[2048];
        for (int i = 0; i < block.Length; i += 2)
        {
            block[i] = 2.5f;
            block[i + 1] = -2.5f;
        }
        dsp.ProcessStereoInPlace(block);
        Assert.InRange(block[^2], -HapticsDspPipeline.LimiterCeiling, HapticsDspPipeline.LimiterCeiling);
        Assert.InRange(block[^1], -HapticsDspPipeline.LimiterCeiling, HapticsDspPipeline.LimiterCeiling);
    }

    [Fact]
    public void BoundedLatencyRingBuffer_DropsOldestSamplesWhenFull()
    {
        var ring = new BoundedLatencyRingBuffer(4);
        ring.WriteDropOldest(new float[] { 1f, 2f, 3f, 4f, 5f, 6f });
        Assert.Equal(2, ring.DroppedSamples);
        Span<float> outBuf = stackalloc float[4];
        int read = ring.Read(outBuf);
        Assert.Equal(4, read);
        Assert.Equal(3f, outBuf[0]);
        Assert.Equal(6f, outBuf[3]);
    }

    [Fact]
    public void WasapiResilienceGuard_DetectsExclusiveModeAndDisplayEndpoints()
    {
        var guard = new WasapiResilienceGuard();
        guard.RecordError(new COMException("In use", WasapiResilienceGuard.AudclntEDeviceInUse));
        Assert.True(guard.ExclusiveModePaused);
        guard.MarkRecovered();
        Assert.False(guard.ExclusiveModePaused);

        Assert.True(WasapiResilienceGuard.IsProtectedDisplayAudioEndpoint("LG ULTRAGEAR (NVIDIA High Definition Audio)"));
        Assert.False(WasapiResilienceGuard.IsProtectedDisplayAudioEndpoint("DS5 Bridge Wireless Controller"));
    }

    [Fact]
    public void MasterVolumeNormalization_CapsAt24dBAndGatesSilenceAndNoiseFloor()
    {
        // Muted or below silence threshold -> 0 gain (silence).
        Assert.Equal(0.0f, HapticsDspPipeline.ComputeMasterVolumeCompensationGain(0.5f, isMuted: true));
        Assert.Equal(0.0f, HapticsDspPipeline.ComputeMasterVolumeCompensationGain(0.005f, isMuted: false));

        // Very low active volume (2%) would be +34 dB uncapped, must be capped at <= +24 dB (~15.849x).
        float cappedGain = HapticsDspPipeline.ComputeMasterVolumeCompensationGain(0.02f, isMuted: false);
        Assert.InRange(cappedGain, 15.8f, HapticsDspPipeline.MaxMasterVolumeCompensationGain + 0.001f);

        // Noise floor below threshold is gated to 0 instead of amplified.
        float[] frame = [0.00005f, 0.05f];
        HapticsDspPipeline.NormalizeStereoWithMasterVolume(frame, 0.10f, isMuted: false);
        Assert.Equal(0.0f, frame[0]);
        Assert.InRange(frame[1], 0.4f, HapticsDspPipeline.LimiterCeiling);
    }

    [Fact]
    public void ForegroundGameDetector_ListsCurrentProcessWithoutFullDiskPaths()
    {
        var json = ForegroundGameDetector.CaptureProcessSnapshotJson();
        using var doc = System.Text.Json.JsonDocument.Parse(json);
        Assert.True(doc.RootElement.TryGetProperty("runningProcesses", out var processes));
        Assert.True(processes.GetArrayLength() > 0);
        foreach (var entry in processes.EnumerateArray())
        {
            var exe = entry.GetProperty("executableName").GetString();
            Assert.False(string.IsNullOrWhiteSpace(exe));
            Assert.DoesNotContain("\\", exe);
            Assert.DoesNotContain("/", exe);
        }
    }
}
