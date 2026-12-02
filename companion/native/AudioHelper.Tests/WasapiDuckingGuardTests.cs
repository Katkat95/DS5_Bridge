using DS5Bridge.AudioHelper;
using Xunit;

namespace DS5Bridge.AudioHelper.Tests;

public sealed class WasapiDuckingGuardTests
{
    [Fact]
    public void TryDisableCommunicationDucking_SkipsLoopbackCaptureSessions()
    {
        var status = WasapiDuckingGuard.TryDisableCommunicationDucking(
            device: null,
            SessionDirection.LoopbackCapture);

        Assert.Equal(DuckingOptOutStatus.SkippedLoopbackCapture, status);
    }

    [Fact]
    public void TryApplyDuckingOptOut_RespectsLoopbackLimitAndAppliesOnRender()
    {
        bool invoked = false;
        var loopbackStatus = WasapiDuckingGuard.TryApplyDuckingOptOut(
            SessionDirection.LoopbackCapture,
            () =>
            {
                invoked = true;
                return true;
            });

        Assert.Equal(DuckingOptOutStatus.SkippedLoopbackCapture, loopbackStatus);
        Assert.False(invoked);

        var renderStatus = WasapiDuckingGuard.TryApplyDuckingOptOut(
            SessionDirection.Render,
            () =>
            {
                invoked = true;
                return true;
            });

        Assert.Equal(DuckingOptOutStatus.Applied, renderStatus);
        Assert.True(invoked);
    }
}
