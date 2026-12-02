using DS5Bridge.AudioHelper;
using NAudio.Wave;
using Xunit;

namespace AudioHelper.Tests;

public class MixFormatTransitionTrackerTests
{
    [Fact]
    public void ObserveFormat_Detects44100To48000To96000Transitions()
    {
        var tracker = new MixFormatTransitionTracker();
        var transitions = 0;

        var f44 = WaveFormat.CreateIeeeFloatWaveFormat(44100, 2);
        var f48 = WaveFormat.CreateIeeeFloatWaveFormat(48000, 2);
        var f96 = WaveFormat.CreateIeeeFloatWaveFormat(96000, 2);
        var f96Pcm16 = new WaveFormat(96000, 16, 2);

        // Initial latch is not a transition
        Assert.False(tracker.ObserveFormat(f44, (_, _) => transitions++));
        Assert.Equal(0, transitions);
        Assert.Equal(44100, tracker.CurrentFormat.SampleRate);

        // Same format does not trigger transition
        Assert.False(tracker.ObserveFormat(f44, (_, _) => transitions++));
        Assert.Equal(0, transitions);

        // 44.1 -> 48 kHz
        Assert.True(tracker.ObserveFormat(f48, (prev, next) =>
        {
            Assert.Equal(44100, prev.SampleRate);
            Assert.Equal(48000, next.SampleRate);
            transitions++;
        }));
        Assert.Equal(1, transitions);
        Assert.Equal(1, tracker.TransitionCount);

        // 48 -> 96 kHz
        Assert.True(tracker.ObserveFormat(f96, (prev, next) =>
        {
            Assert.Equal(48000, prev.SampleRate);
            Assert.Equal(96000, next.SampleRate);
            transitions++;
        }));
        Assert.Equal(2, transitions);

        // Encoding / bit-depth change at same sample rate
        Assert.True(tracker.ObserveFormat(f96Pcm16, (prev, next) =>
        {
            Assert.Equal(32, prev.BitsPerSample);
            Assert.Equal(16, next.BitsPerSample);
            transitions++;
        }));
        Assert.Equal(3, tracker.TransitionCount);
    }
}
