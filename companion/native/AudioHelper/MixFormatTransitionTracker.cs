using System;
using NAudio.Wave;

namespace DS5Bridge.AudioHelper;

public readonly record struct AudioMixFormatKey(
    int SampleRate,
    int Channels,
    int BitsPerSample,
    WaveFormatEncoding Encoding)
{
    public static AudioMixFormatKey FromWaveFormat(WaveFormat format)
    {
        ArgumentNullException.ThrowIfNull(format);
        return new AudioMixFormatKey(
            format.SampleRate,
            format.Channels,
            format.BitsPerSample,
            format.Encoding);
    }

    public static bool IsStandardMixRate(int sampleRate) =>
        sampleRate is 44100 or 48000 or 88200 or 96000 or 192000;
}

public sealed class MixFormatTransitionTracker
{
    private bool initialized;

    public AudioMixFormatKey CurrentFormat { get; private set; }
    public int TransitionCount { get; private set; }

    public bool ObserveFormat(
        WaveFormat format,
        Action<AudioMixFormatKey, AudioMixFormatKey>? onFormatChanged = null)
    {
        var next = AudioMixFormatKey.FromWaveFormat(format);
        if (!initialized)
        {
            CurrentFormat = next;
            initialized = true;
            return false;
        }

        if (next == CurrentFormat)
        {
            return false;
        }

        var previous = CurrentFormat;
        CurrentFormat = next;
        TransitionCount++;
        onFormatChanged?.Invoke(previous, next);
        return true;
    }

    public void Reset()
    {
        initialized = false;
        CurrentFormat = default;
        TransitionCount = 0;
    }
}
