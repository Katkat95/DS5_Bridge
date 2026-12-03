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

    private readonly float[] buffer;
    private readonly int sampleRate;
    private int writeFrameIndex;
    private int delayFrames;
    private float delayMs;

    public AcousticDelayBuffer(int sampleRate = HapticsDspPipeline.TargetSampleRate, float initialDelayMs = 0.0f)
    {
        this.sampleRate = Math.Max(8000, sampleRate);
        buffer = new float[FrameCapacity * 2];
        SetDelayMs(initialDelayMs);
    }

    public int BufferSizeBytes => buffer.Length * sizeof(float);
    public float DelayMs => Volatile.Read(ref delayMs);
    public int DelayFrames => Volatile.Read(ref delayFrames);

    public void SetDelayMs(float valueMs)
    {
        float clampedMs = float.IsFinite(valueMs) ? Math.Clamp(valueMs, 0.0f, MaxDelayMs) : 0.0f;
        int frames = Math.Clamp((int)MathF.Round(clampedMs * sampleRate / 1000.0f), 0, MaxDelayFrames);
        Volatile.Write(ref delayMs, clampedMs);
        Volatile.Write(ref delayFrames, frames);
    }

    public void Reset()
    {
        Array.Clear(buffer, 0, buffer.Length);
        writeFrameIndex = 0;
    }

    public void ProcessSample(ref float left, ref float right)
    {
        float inL = HapticsDspPipeline.SanitizeSample(left);
        float inR = HapticsDspPipeline.SanitizeSample(right);

        int writeOffset = writeFrameIndex * 2;
        buffer[writeOffset] = inL;
        buffer[writeOffset + 1] = inR;

        int currentDelayFrames = Volatile.Read(ref delayFrames);
        if (currentDelayFrames <= 0)
        {
            left = inL;
            right = inR;
        }
        else
        {
            int readFrameIndex = writeFrameIndex - currentDelayFrames;
            if (readFrameIndex < 0)
            {
                readFrameIndex += FrameCapacity;
            }

            int readOffset = readFrameIndex * 2;
            left = buffer[readOffset];
            right = buffer[readOffset + 1];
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
