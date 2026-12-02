using System;
using System.Runtime.InteropServices;

namespace DS5Bridge.AudioHelper;

public enum WasapiRebindState
{
    Bound = 0,
    ReleasingCom = 1,
    WaitingBackoff = 2,
    Rebinding = 3,
    Faulted = 4,
}

public sealed class WasapiAutoRebindStateMachine
{
    public const int AudclntEDeviceInvalidated = unchecked((int)0x88890004);
    public const int AudclntEServiceNotRunning = unchecked((int)0x88890010);
    public const int AudclntEResourcesInvalidated = unchecked((int)0x88890026);

    private readonly int maxAttempts;
    private readonly long baseBackoffMs;
    private readonly long maxBackoffMs;

    public WasapiAutoRebindStateMachine(int maxAttempts = 12, long baseBackoffMs = 100, long maxBackoffMs = 2000)
    {
        this.maxAttempts = Math.Max(1, maxAttempts);
        this.baseBackoffMs = Math.Max(10, baseBackoffMs);
        this.maxBackoffMs = Math.Max(this.baseBackoffMs, maxBackoffMs);
    }

    public WasapiRebindState State { get; private set; } = WasapiRebindState.Bound;
    public int AttemptCount { get; private set; }
    public int LastHResult { get; private set; }
    public long NextAttemptMs { get; private set; }
    public int ComReleaseCount { get; private set; }

    public static bool IsRebindableHResult(int hresult) =>
        hresult == AudclntEDeviceInvalidated
        || hresult == AudclntEServiceNotRunning
        || hresult == AudclntEResourcesInvalidated
        || hresult == WasapiResilienceGuard.ErrorDeviceNotConnected;

    public bool BeginRebind(int hresult, long nowMs, Action? releaseComInterfaces)
    {
        if (State == WasapiRebindState.Faulted)
        {
            return false;
        }

        LastHResult = hresult;
        State = WasapiRebindState.ReleasingCom;
        try
        {
            releaseComInterfaces?.Invoke();
        }
        finally
        {
            ComReleaseCount++;
        }

        ScheduleNextAttempt(nowMs);
        return State != WasapiRebindState.Faulted;
    }

    public bool TryEnterRebinding(long nowMs)
    {
        if (State != WasapiRebindState.WaitingBackoff || nowMs < NextAttemptMs)
        {
            return false;
        }

        State = WasapiRebindState.Rebinding;
        return true;
    }

    public void MarkRebindSucceeded()
    {
        AttemptCount = 0;
        LastHResult = 0;
        NextAttemptMs = 0;
        State = WasapiRebindState.Bound;
    }

    public void MarkRebindFailed(int hresult, long nowMs)
    {
        LastHResult = hresult;
        ScheduleNextAttempt(nowMs);
    }

    public void Reset()
    {
        State = WasapiRebindState.Bound;
        AttemptCount = 0;
        LastHResult = 0;
        NextAttemptMs = 0;
    }

    public static void ReleaseComInterface<T>(ref T? instance) where T : class
    {
        var current = instance;
        instance = null;
        if (current is null)
        {
            return;
        }

        if (current is IDisposable disposable)
        {
            try
            {
                disposable.Dispose();
            }
            catch
            {
            }
        }

        if (OperatingSystem.IsWindows() && Marshal.IsComObject(current))
        {
            try
            {
                _ = Marshal.FinalReleaseComObject(current);
            }
            catch
            {
            }
        }
    }

    private void ScheduleNextAttempt(long nowMs)
    {
        AttemptCount++;
        if (AttemptCount > maxAttempts)
        {
            State = WasapiRebindState.Faulted;
            return;
        }

        var shift = Math.Min(AttemptCount - 1, 10);
        var delay = Math.Min(maxBackoffMs, baseBackoffMs << shift);
        NextAttemptMs = nowMs + delay;
        State = WasapiRebindState.WaitingBackoff;
    }
}
