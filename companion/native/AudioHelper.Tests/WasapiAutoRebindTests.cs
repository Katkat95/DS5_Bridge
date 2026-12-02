using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class WasapiAutoRebindTests
{
    private sealed class DummyDisposable : IDisposable
    {
        public bool Disposed { get; private set; }
        public void Dispose() => Disposed = true;
    }

    [Fact]
    public void StateMachine_ReleasesComBeforeBackoffAndRecoversOnSuccess()
    {
        var sm = new WasapiAutoRebindStateMachine(maxAttempts: 4, baseBackoffMs: 100, maxBackoffMs: 400);
        Assert.Equal(WasapiRebindState.Bound, sm.State);

        var releasedBeforeBackoff = false;
        var ok = sm.BeginRebind(WasapiAutoRebindStateMachine.AudclntEDeviceInvalidated, nowMs: 1000, () =>
        {
            Assert.Equal(WasapiRebindState.ReleasingCom, sm.State);
            releasedBeforeBackoff = true;
        });

        Assert.True(ok);
        Assert.True(releasedBeforeBackoff);
        Assert.Equal(1, sm.ComReleaseCount);
        Assert.Equal(WasapiRebindState.WaitingBackoff, sm.State);
        Assert.Equal(1100, sm.NextAttemptMs);

        // Not ready yet
        Assert.False(sm.TryEnterRebinding(1099));
        Assert.True(sm.TryEnterRebinding(1100));
        Assert.Equal(WasapiRebindState.Rebinding, sm.State);

        // Fail once -> exponential backoff (200ms)
        sm.MarkRebindFailed(WasapiAutoRebindStateMachine.AudclntEServiceNotRunning, nowMs: 1100);
        Assert.Equal(WasapiRebindState.WaitingBackoff, sm.State);
        Assert.Equal(1300, sm.NextAttemptMs);

        Assert.True(sm.TryEnterRebinding(1300));
        sm.MarkRebindSucceeded();
        Assert.Equal(WasapiRebindState.Bound, sm.State);
        Assert.Equal(0, sm.AttemptCount);
    }

    [Fact]
    public void StateMachine_TransitionsToFaultedAfterMaxAttempts()
    {
        var sm = new WasapiAutoRebindStateMachine(maxAttempts: 2, baseBackoffMs: 50, maxBackoffMs: 100);
        Assert.True(sm.BeginRebind(WasapiAutoRebindStateMachine.AudclntEDeviceInvalidated, 0, null));
        Assert.True(sm.TryEnterRebinding(50));
        sm.MarkRebindFailed(WasapiAutoRebindStateMachine.AudclntEDeviceInvalidated, 50);
        Assert.True(sm.TryEnterRebinding(150));
        sm.MarkRebindFailed(WasapiAutoRebindStateMachine.AudclntEDeviceInvalidated, 150);
        Assert.Equal(WasapiRebindState.Faulted, sm.State);
    }

    [Fact]
    public void ReleaseComInterface_DisposesAndNullsReference()
    {
        var obj = new DummyDisposable();
        var refCopy = obj;
        WasapiAutoRebindStateMachine.ReleaseComInterface(ref refCopy);
        Assert.Null(refCopy);
        Assert.True(obj.Disposed);
    }
}
