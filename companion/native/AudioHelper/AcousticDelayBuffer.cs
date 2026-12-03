using System;
using System.Globalization;
using System.Threading;

namespace DS5Bridge.AudioHelper;

/// <summary>
/// Pre-allocated (~58 KB) stereo acoustic delay line (0 to 150 ms, 0 ms default)
/// to align DualSense haptics with TV or wireless headset audio latency without
/// heap allocations on the audio hot path.
/// </summary>
public sealed class AcousticDelayBuffer
{
    public const float MaxDelayMs = 150.0f;
    public const int MaxDelayFrames = HapticsDspPipeline.TargetSampleRate * 150 / 1000; // 7200 frames @ 48 kHz
    public const int FrameCapacity = MaxDelayFrames + 1; // 7201 stereo frames = 14402 floats (~57.6 KB)
    public const int DefaultCrossfadeMs = 5;

    private readonly float[] buffer;
    private readonly int sampleRate;
    private readonly int crossfadeDurationFrames;
    private int writeFrameIndex;
    private int targetDelayFrames;
    private int activeDelayFrames;
    private int previousDelayFrames;
    private int crossfadeRemaining;
    private float delayMs;

    public AcousticDelayBuffer(int sampleRate = HapticsDspPipeline.TargetSampleRate, float initialDelayMs = 0.0f)
    {
        this.sampleRate = Math.Max(8000, sampleRate);
        crossfadeDurationFrames = Math.Clamp(this.sampleRate * DefaultCrossfadeMs / 1000, 1, 480);
        buffer = new float[FrameCapacity * 2];
        SetDelayMs(initialDelayMs);
        activeDelayFrames = targetDelayFrames;
        previousDelayFrames = targetDelayFrames;
        crossfadeRemaining = 0;
    }

    public int BufferSizeBytes => buffer.Length * sizeof(float);
    public float DelayMs => Volatile.Read(ref delayMs);
    public int DelayFrames => Volatile.Read(ref targetDelayFrames);
    public int ActiveDelayFrames => activeDelayFrames;
    public bool IsCrossfading => crossfadeRemaining > 0;

    public void SetDelayMs(float valueMs)
    {
        float clampedMs = float.IsFinite(valueMs) ? Math.Clamp(valueMs, 0.0f, MaxDelayMs) : 0.0f;
        int frames = Math.Clamp((int)MathF.Round(clampedMs * sampleRate / 1000.0f), 0, MaxDelayFrames);
        Volatile.Write(ref delayMs, clampedMs);
        Volatile.Write(ref targetDelayFrames, frames);
    }

    public void Reset()
    {
        Array.Clear(buffer, 0, buffer.Length);
        writeFrameIndex = 0;
        int target = Volatile.Read(ref targetDelayFrames);
        activeDelayFrames = target;
        previousDelayFrames = target;
        crossfadeRemaining = 0;
    }

    private void ReadDelayedFrame(int delayInFrames, float inL, float inR, out float outL, out float outR)
    {
        if (delayInFrames <= 0)
        {
            outL = inL;
            outR = inR;
            return;
        }

        int readFrameIndex = writeFrameIndex - delayInFrames;
        if (readFrameIndex < 0)
        {
            readFrameIndex += FrameCapacity;
        }

        int readOffset = readFrameIndex * 2;
        outL = buffer[readOffset];
        outR = buffer[readOffset + 1];
    }

    public void ProcessSample(ref float left, ref float right)
    {
        float inL = HapticsDspPipeline.SanitizeSample(left);
        float inR = HapticsDspPipeline.SanitizeSample(right);

        int writeOffset = writeFrameIndex * 2;
        buffer[writeOffset] = inL;
        buffer[writeOffset + 1] = inR;

        int target = Volatile.Read(ref targetDelayFrames);
        if (crossfadeRemaining == 0 && target != activeDelayFrames)
        {
            previousDelayFrames = activeDelayFrames;
            activeDelayFrames = target;
            crossfadeRemaining = crossfadeDurationFrames;
        }

        if (crossfadeRemaining > 0)
        {
            ReadDelayedFrame(previousDelayFrames, inL, inR, out float prevL, out float prevR);
            ReadDelayedFrame(activeDelayFrames, inL, inR, out float nextL, out float nextR);

            int step = crossfadeDurationFrames - crossfadeRemaining + 1;
            float alpha = (float)step / crossfadeDurationFrames;
            left = prevL + (nextL - prevL) * alpha;
            right = prevR + (nextR - prevR) * alpha;
            crossfadeRemaining--;
        }
        else
        {
            ReadDelayedFrame(activeDelayFrames, inL, inR, out left, out right);
        }

        writeFrameIndex++;
        if (writeFrameIndex >= FrameCapacity)
        {
            writeFrameIndex = 0;
        }
    }

    public void ProcessStereoInPlace(Span<float> stereoFrames)
    {
        int frames = stereoFrames.Length / 2;
        for (int i = 0; i < frames; i++)
        {
            int idx = i * 2;
            float l = stereoFrames[idx];
            float r = stereoFrames[idx + 1];
            ProcessSample(ref l, ref r);
            stereoFrames[idx] = l;
            stereoFrames[idx + 1] = r;
        }
    }

    public static bool TryParseDelayMs(string raw, out float delayMs)
    {
        if (float.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed)
            && float.IsFinite(parsed))
        {
            delayMs = Math.Clamp(parsed, 0.0f, MaxDelayMs);
            return true;
        }

        delayMs = 0.0f;
        return false;
    }
}
