using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

namespace DS5Bridge.AudioHelper;

public sealed record ForegroundWindowSnapshot(
    int ProcessId,
    string? ExecutableName,
    string WindowTitle,
    bool IsElevatedOrProtected);

public sealed record RunningProcessExecutable(
    int ProcessId,
    string ExecutableName);

/// <summary>
/// Passive foreground window and process inspector.
/// Uses ONLY PROCESS_QUERY_LIMITED_INFORMATION (zero SetWindowsHookEx, zero DLL injection).
/// Falls back cleanly to window title when an anti-cheat PPL process blocks image path queries.
/// </summary>
public static class ForegroundGameDetector
{
    private const int ProcessQueryLimitedInformation = 0x1000;

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int lpdwProcessId);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool K32EnumProcesses(
        [Out] int[] lpidProcess,
        int cb,
        out int lpcbNeeded);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(int dwDesiredAccess, bool bInheritHandle, int dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(
        IntPtr hProcess,
        int dwFlags,
        StringBuilder lpExeName,
        ref int lpdwSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    private static string? TryQueryExecutableName(int pid, out bool restricted)
    {
        restricted = false;
        if (pid <= 0)
        {
            return null;
        }

        IntPtr handle = OpenProcess(ProcessQueryLimitedInformation, false, pid);
        if (handle == IntPtr.Zero)
        {
            restricted = true;
            return null;
        }

        try
        {
            var pathBuilder = new StringBuilder(1024);
            int size = pathBuilder.Capacity;
            if (QueryFullProcessImageName(handle, 0, pathBuilder, ref size) && size > 0)
            {
                // Never expose full local disk path; extract only the executable filename.
                return Path.GetFileName(pathBuilder.ToString(0, size));
            }
            restricted = true;
            return null;
        }
        finally
        {
            CloseHandle(handle);
        }
    }

    public static ForegroundWindowSnapshot? CaptureForeground()
    {
        var hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero)
        {
            return null;
        }

        _ = GetWindowThreadProcessId(hwnd, out int pid);
        if (pid <= 0)
        {
            return null;
        }

        var titleBuilder = new StringBuilder(512);
        _ = GetWindowText(hwnd, titleBuilder, titleBuilder.Capacity);
        string title = titleBuilder.ToString().Trim();

        string? exeName = TryQueryExecutableName(pid, out bool restricted);
        return new ForegroundWindowSnapshot(pid, exeName, title, restricted);
    }

    public static List<RunningProcessExecutable> ListRunningExecutables()
    {
        var result = new List<RunningProcessExecutable>();
        var pids = new int[4096];
        if (!K32EnumProcesses(pids, pids.Length * sizeof(int), out int bytesNeeded) || bytesNeeded <= 0)
        {
            return result;
        }

        int count = Math.Min(pids.Length, bytesNeeded / sizeof(int));
        for (int i = 0; i < count; i++)
        {
            int pid = pids[i];
            if (pid <= 4)
            {
                continue;
            }
            string? exeName = TryQueryExecutableName(pid, out _);
            if (!string.IsNullOrWhiteSpace(exeName))
            {
                result.Add(new RunningProcessExecutable(pid, exeName));
            }
        }
        return result;
    }

    public static string CaptureProcessSnapshotJson()
    {
        var foreground = CaptureForeground();
        var running = ListRunningExecutables();
        return JsonSerializer.Serialize(new
        {
            foreground = foreground is null ? null : new
            {
                processId = foreground.ProcessId,
                executableName = foreground.ExecutableName,
                windowTitle = foreground.WindowTitle,
                isElevatedOrProtected = foreground.IsElevatedOrProtected
            },
            runningProcesses = running.Select(entry => new
            {
                processId = entry.ProcessId,
                executableName = entry.ExecutableName
            })
        });
    }

    public static bool IsProcessAlive(int processId)
    {
        if (processId <= 0) return false;
        IntPtr handle = OpenProcess(ProcessQueryLimitedInformation, false, processId);
        if (handle == IntPtr.Zero)
        {
            return false;
        }
        CloseHandle(handle);
        return true;
    }
}
