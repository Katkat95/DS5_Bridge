using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class AudiosrvMonitorTests
{
    [Fact]
    public void Monitor_DetectsOutageViaHResultAndRestartViaProbe()
    {
        var simulatedRunning = true;
        var monitor = new AudiosrvMonitor(() => simulatedRunning);

        Assert.Equal(AudiosrvState.Running, monitor.Poll());
        Assert.Equal(0, monitor.OutageCount);

        // Service stops (detected via WASAPI HResult)
        Assert.True(monitor.NotifyHResult(AudiosrvMonitor.AudclntEServiceNotRunning));
        Assert.Equal(AudiosrvState.Stopped, monitor.State);
        Assert.Equal(1, monitor.OutageCount);

        // Still stopped on poll
        simulatedRunning = false;
        Assert.Equal(AudiosrvState.Stopped, monitor.Poll());

        // Service restarts -> RestartedPendingResume
        simulatedRunning = true;
        Assert.Equal(AudiosrvState.RestartedPendingResume, monitor.Poll());

        // Acknowledge resume -> Running
        monitor.AcknowledgeResume();
        Assert.Equal(AudiosrvState.Running, monitor.State);
        Assert.Equal(1, monitor.ResumeCount);
    }

    [Fact]
    public void Monitor_DetectsStopAndRestartPurelyThroughPolling()
    {
        var simulatedRunning = true;
        var monitor = new AudiosrvMonitor(() => simulatedRunning);

        simulatedRunning = false;
        Assert.Equal(AudiosrvState.Stopped, monitor.Poll());
        Assert.Equal(1, monitor.OutageCount);

        simulatedRunning = true;
        Assert.Equal(AudiosrvState.RestartedPendingResume, monitor.Poll());
        monitor.AcknowledgeResume();
        Assert.Equal(AudiosrvState.Running, monitor.State);
        Assert.Equal(1, monitor.ResumeCount);
    }

    [Fact]
    public void NotifyHResult_IgnoresUnrelatedErrors()
    {
        var monitor = new AudiosrvMonitor(() => true);
        Assert.False(monitor.NotifyHResult(unchecked((int)0x80070005)));
        Assert.Equal(AudiosrvState.Running, monitor.State);
        Assert.Equal(0, monitor.OutageCount);
    }
}
