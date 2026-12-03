using System;
using DS5Bridge.AudioHelper;
using Xunit;

namespace DS5Bridge.AudioHelper.Tests;

public class HapticsLinkStateGuardTests
{
    [Theory]
    [InlineData("usb", TransportLinkState.Usb)]
    [InlineData("USB", TransportLinkState.Usb)]
    [InlineData(" bluetooth ", TransportLinkState.Bluetooth)]
    [InlineData("bt", TransportLinkState.Bluetooth)]
    [InlineData("disconnected", TransportLinkState.Disconnected)]
    [InlineData("offline", TransportLinkState.Disconnected)]
    [InlineData("suspended", TransportLinkState.Suspended)]
    [InlineData("suspend", TransportLinkState.Suspended)]
    public void TryParse_ValidStates_ReturnsExpectedState(string input, TransportLinkState expected)
    {
        Assert.True(HapticsLinkStateGuard.TryParse(input, out var actual));
        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("unknown")]
    [InlineData("wifi")]
    public void TryParse_InvalidStates_ReturnsFalse(string input)
    {
        Assert.False(HapticsLinkStateGuard.TryParse(input, out _));
    }

    [Fact]
    public void UpdateLinkState_DisconnectOrSuspend_ImmediatelyStopsHaptics()
    {
        var guard = new HapticsLinkStateGuard(TransportLinkState.Usb);
        Assert.True(guard.IsLinkAvailable);
        Assert.True(guard.ShouldEmitHaptics);

        var disconnectAction = guard.UpdateLinkState(TransportLinkState.Disconnected);
        Assert.Equal(LinkTransitionAction.StopImmediate, disconnectAction);
        Assert.False(guard.IsLinkAvailable);
        Assert.False(guard.ShouldEmitHaptics);
        Assert.Equal(1, guard.ImmediateStopCount);

        var reconnectAction = guard.UpdateLinkState(TransportLinkState.Bluetooth);
        Assert.Equal(LinkTransitionAction.ResumeFadeIn, reconnectAction);
        Assert.True(guard.IsLinkAvailable);
        Assert.True(guard.ShouldEmitHaptics);

        var suspendAction = guard.UpdateLinkState(TransportLinkState.Suspended);
        Assert.Equal(LinkTransitionAction.StopImmediate, suspendAction);
        Assert.False(guard.IsLinkAvailable);
        Assert.False(guard.ShouldEmitHaptics);
        Assert.Equal(2, guard.ImmediateStopCount);
    }

    [Fact]
    public void UserPause_IsIndependentFromLinkAvailability()
    {
        var guard = new HapticsLinkStateGuard(TransportLinkState.Usb);

        Assert.True(guard.SetUserPaused(true));
        Assert.True(guard.IsLinkAvailable);
        Assert.False(guard.ShouldEmitHaptics);

        // Link disconnect while user-paused still triggers StopImmediate.
        Assert.Equal(LinkTransitionAction.StopImmediate, guard.UpdateLinkState(TransportLinkState.Disconnected));
        Assert.False(guard.ShouldEmitHaptics);

        // Link reconnect while user-paused must NOT auto-resume haptics.
        Assert.Equal(LinkTransitionAction.None, guard.UpdateLinkState(TransportLinkState.Usb));
        Assert.True(guard.IsLinkAvailable);
        Assert.False(guard.ShouldEmitHaptics);

        // Disconnected link ignores user resume fade-in until link returns.
        Assert.Equal(LinkTransitionAction.StopImmediate, guard.UpdateLinkState(TransportLinkState.Suspended));
        Assert.False(guard.SetUserPaused(false));
        Assert.False(guard.ShouldEmitHaptics);

        Assert.Equal(LinkTransitionAction.ResumeFadeIn, guard.UpdateLinkState(TransportLinkState.Usb));
        Assert.True(guard.ShouldEmitHaptics);
    }

    [Fact]
    public void UpdateLinkState_And_TryParse_AllocateZeroBytes()
    {
        var guard = new HapticsLinkStateGuard(TransportLinkState.Usb);
        ReadOnlySpan<char> usb = "usb".AsSpan();
        ReadOnlySpan<char> suspended = "suspended".AsSpan();

        // Warmup
        HapticsLinkStateGuard.TryParse(usb, out var state);
        guard.UpdateLinkState(state);

        var before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 1000; i++)
        {
            HapticsLinkStateGuard.TryParse(suspended, out var s1);
            guard.UpdateLinkState(s1);
            HapticsLinkStateGuard.TryParse(usb, out var s2);
            guard.UpdateLinkState(s2);
        }
        var after = GC.GetAllocatedBytesForCurrentThread();

        Assert.Equal(before, after);
    }
}
