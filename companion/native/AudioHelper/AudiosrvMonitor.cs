using System;
using System.Runtime.InteropServices;

namespace DS5Bridge.AudioHelper;

public enum AudiosrvState
{
    Running = 0,
    Stopped = 1,
    RestartedPendingResume = 2,
}

public sealed class AudiosrvMonitor
{
    public const int AudclntEServiceNotRunning = unchecked((int)0x88890010);
    public const int RpcSServerUnavailable = unchecked((int)0x800706BA);

    private const uint ScManagerConnect = 0x0001;
    private const uint ServiceQueryStatus = 0x0004;
    private const uint ServiceRunning = 0x00000004;

    private readonly Func<bool> probeServiceRunning;

    public AudiosrvMonitor(Func<bool>? probeServiceRunning = null)
    {
        this.probeServiceRunning = probeServiceRunning ?? ProbeWindowsAudiosrvRunning;
    }

    public AudiosrvState State { get; private set; } = AudiosrvState.Running;
    public int OutageCount { get; private set; }
    public int ResumeCount { get; private set; }

    public static bool IsServiceUnavailableHResult(int hresult) =>
        hresult == AudclntEServiceNotRunning || hresult == RpcSServerUnavailable;

    public bool NotifyHResult(int hresult)
    {
        if (!IsServiceUnavailableHResult(hresult))
        {
            return false;
        }

        if (State != AudiosrvState.Stopped)
        {
            State = AudiosrvState.Stopped;
            OutageCount++;
        }
        return true;
    }

    public AudiosrvState Poll()
    {
        var running = probeServiceRunning();
        if (State == AudiosrvState.Running && !running)
        {
            State = AudiosrvState.Stopped;
            OutageCount++;
        }
        else if (State == AudiosrvState.Stopped && running)
        {
            State = AudiosrvState.RestartedPendingResume;
        }
        return State;
    }

    public void AcknowledgeResume()
    {
        if (State == AudiosrvState.RestartedPendingResume)
        {
            State = AudiosrvState.Running;
            ResumeCount++;
        }
        else
        {
            State = AudiosrvState.Running;
        }
    }

    public static bool ProbeWindowsAudiosrvRunning()
    {
        if (!OperatingSystem.IsWindows())
        {
            return false;
        }

        var scm = OpenSCManagerW(null, null, ScManagerConnect);
        if (scm == IntPtr.Zero)
        {
            return false;
        }

        try
        {
            var svc = OpenServiceW(scm, "Audiosrv", ServiceQueryStatus);
            if (svc == IntPtr.Zero)
            {
                return false;
            }

            try
            {
                return QueryServiceStatus(svc, out var status) && status.dwCurrentState == ServiceRunning;
            }
            finally
            {
                _ = CloseServiceHandle(svc);
            }
        }
        finally
        {
            _ = CloseServiceHandle(scm);
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SERVICE_STATUS
    {
        public uint dwServiceType;
        public uint dwCurrentState;
        public uint dwControlsAccepted;
        public uint dwWin32ExitCode;
        public uint dwServiceSpecificExitCode;
        public uint dwCheckPoint;
        public uint dwWaitHint;
    }

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr OpenSCManagerW(string? lpMachineName, string? lpDatabaseName, uint dwDesiredAccess);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr OpenServiceW(IntPtr hSCManager, string lpServiceName, uint dwDesiredAccess);

    [DllImport("advapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool QueryServiceStatus(IntPtr hService, out SERVICE_STATUS lpServiceStatus);

    [DllImport("advapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CloseServiceHandle(IntPtr hSCObject);
}
