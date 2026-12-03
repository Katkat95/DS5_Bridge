using System;
using System.Text.Json;
using System.Threading;

namespace DS5Bridge.AudioHelper;

public enum AudioSessionHealthState
{
    Idle = 0,
    Starting = 1,
    Active = 2,
    Silent = 3,
    Suspended = 4,
    Rebinding = 5,
    Stopped = 6,
    Faulted = 7,
}

public readonly record struct AudioHealthSnapshot(
    AudioSessionHealthState SessionState,
    int SampleRate,
    int Channels,
    int BitsPerSample,
    string Encoding,
    int CurrentPaddingFrames,
    int BufferFrames,
    double PaddingMs,
    long Discontinuities,
    bool IsSilent,
    long UnderrunRisks,
    long HighLatencyEvents);

/// <summary>
/// Tracks real-time WASAPI audio health indicators (active format, CurrentPadding,
/// discontinuities, and session state) for low-overhead exposure to Companion.
/// </summary>
public sealed class AudioHealthTelemetry
{
    private int sessionState = (int)AudioSessionHealthState.Idle;
    private int sampleRate;
    private int channels;
    private int bitsPerSample;
    private string encoding = "Unknown";
    private int currentPaddingFrames;
    private int bufferFrames;
    private long discontinuities;
    private int isSilent;
    private long underrunRisks;
    private long highLatencyEvents;

    public void SetSessionState(AudioSessionHealthState state)
    {
        Interlocked.Exchange(ref sessionState, (int)state);
    }

    public void SetFormat(int sampleRate, int channels, int bitsPerSample, string encoding)
    {
        Volatile.Write(ref this.sampleRate, Math.Max(0, sampleRate));
        Volatile.Write(ref this.channels, Math.Max(0, channels));
        Volatile.Write(ref this.bitsPerSample, Math.Max(0, bitsPerSample));
        Volatile.Write(ref this.encoding, string.IsNullOrWhiteSpace(encoding) ? "Unknown" : encoding);
    }

    public void SetPadding(int currentPaddingFrames, int bufferFrames, long underrunRisks, long highLatencyEvents)
    {
        Volatile.Write(ref this.currentPaddingFrames, Math.Max(0, currentPaddingFrames));
        Volatile.Write(ref this.bufferFrames, Math.Max(0, bufferFrames));
        Volatile.Write(ref this.underrunRisks, Math.Max(0, underrunRisks));
        Volatile.Write(ref this.highLatencyEvents, Math.Max(0, highLatencyEvents));
    }

    public void SetSilent(bool silent)
    {
        Interlocked.Exchange(ref isSilent, silent ? 1 : 0);
    }

    public long RecordDiscontinuity()
    {
        return Interlocked.Increment(ref discontinuities);
    }

    public void Reset()
    {
        Interlocked.Exchange(ref sessionState, (int)AudioSessionHealthState.Idle);
        Volatile.Write(ref sampleRate, 0);
        Volatile.Write(ref channels, 0);
        Volatile.Write(ref bitsPerSample, 0);
        Volatile.Write(ref encoding, "Unknown");
        Volatile.Write(ref currentPaddingFrames, 0);
        Volatile.Write(ref bufferFrames, 0);
        Interlocked.Exchange(ref discontinuities, 0);
        Interlocked.Exchange(ref isSilent, 0);
        Volatile.Write(ref underrunRisks, 0);
        Volatile.Write(ref highLatencyEvents, 0);
    }

    public AudioHealthSnapshot Snapshot()
    {
        int sr = Volatile.Read(ref sampleRate);
        int pad = Volatile.Read(ref currentPaddingFrames);
        double padMs = sr > 0 ? Math.Round(pad * 1000.0 / sr, 2) : 0.0;

        return new AudioHealthSnapshot(
            SessionState: (AudioSessionHealthState)Volatile.Read(ref sessionState),
            SampleRate: sr,
            Channels: Volatile.Read(ref channels),
            BitsPerSample: Volatile.Read(ref bitsPerSample),
            Encoding: Volatile.Read(ref encoding),
            CurrentPaddingFrames: pad,
            BufferFrames: Volatile.Read(ref bufferFrames),
            PaddingMs: padMs,
            Discontinuities: Interlocked.Read(ref discontinuities),
            IsSilent: Volatile.Read(ref isSilent) != 0,
            UnderrunRisks: Volatile.Read(ref underrunRisks),
            HighLatencyEvents: Volatile.Read(ref highLatencyEvents));
    }

    public string FormatCompanionStatusLine()
    {
        return FormatCompanionStatusLine(Snapshot());
    }

    public static string FormatCompanionStatusLine(AudioHealthSnapshot snapshot)
    {
        var payload = JsonSerializer.Serialize(new
        {
            sessionState = snapshot.SessionState.ToString().ToLowerInvariant(),
            sampleRate = snapshot.SampleRate,
            channels = snapshot.Channels,
            bitsPerSample = snapshot.BitsPerSample,
            encoding = snapshot.Encoding,
            currentPaddingFrames = snapshot.CurrentPaddingFrames,
            bufferFrames = snapshot.BufferFrames,
            paddingMs = snapshot.PaddingMs,
            discontinuities = snapshot.Discontinuities,
            isSilent = snapshot.IsSilent,
            underrunRisks = snapshot.UnderrunRisks,
            highLatencyEvents = snapshot.HighLatencyEvents,
        });

        return $"status: audio-health {payload}";
    }
}
