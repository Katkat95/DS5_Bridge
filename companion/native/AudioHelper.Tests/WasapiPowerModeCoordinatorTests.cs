using System.Collections.Generic;
using DS5Bridge.AudioHelper;
using Microsoft.Win32;
using Xunit;

namespace AudioHelper.Tests;

public class WasapiPowerModeCoordinatorTests
{
    [Fact]
    public void SuspendAndResume_InvokesCallbacksInOrderAndIsIdempotent()
    {
        var events = new List<string>();
        using var coordinator = new WasapiPowerModeCoordinator(
            onSuspend: () => events.Add("suspend"),
            onResume: () => events.Add("resume"),
            onEvent: e => events.Add($"log:{e}"));

        // Duplicate resume before suspend should be ignored
        coordinator.HandlePowerModeChanged(PowerModes.Resume);
        Assert.False(coordinator.IsSuspended);
        Assert.Equal(0, coordinator.ResumeCount);

        // Suspend
        coordinator.HandlePowerModeChanged(PowerModes.Suspend);
        Assert.True(coordinator.IsSuspended);
        Assert.Equal(1, coordinator.SuspendCount);

        // Duplicate suspend should be ignored
        coordinator.HandlePowerModeChanged(PowerModes.Suspend);
        Assert.Equal(1, coordinator.SuspendCount);

        // StatusChange should not alter suspend state
        coordinator.HandlePowerModeChanged(PowerModes.StatusChange);
        Assert.True(coordinator.IsSuspended);

        // Resume
        coordinator.HandlePowerModeChanged(PowerModes.Resume);
        Assert.False(coordinator.IsSuspended);
        Assert.Equal(1, coordinator.ResumeCount);

        Assert.Equal(["log:power-suspend", "suspend", "log:power-resume", "resume"], events);
    }

    [Fact]
    public void Dispose_DetachesAndIgnoresSubsequentEvents()
    {
        int suspendCalls = 0;
        var coordinator = new WasapiPowerModeCoordinator(
            onSuspend: () => suspendCalls++,
            onResume: () => { });

        coordinator.Attach();
        Assert.True(coordinator.IsAttached);

        coordinator.Dispose();
        Assert.False(coordinator.IsAttached);

        coordinator.HandlePowerModeChanged(PowerModes.Suspend);
        Assert.Equal(0, suspendCalls);
    }
}
