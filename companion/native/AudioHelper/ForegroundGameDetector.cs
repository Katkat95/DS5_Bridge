using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace DS5Bridge.AudioHelper;

public sealed record ForegroundWindowSnapshot(
    int ProcessId,
    string? ExecutableName,
    string WindowTitle,
    bool IsElevatedOrProtected);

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
    private static extern IntPtr OpenProcess(int dwDesiredAccess, bool bInheritHandle, int dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(
        IntPtr hProcess,
        int dwFlags,
        StringBuilder lpExeName,
        ref int lpdwSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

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

        string? exeName = null;
        bool restricted = false;
        IntPtr handle = OpenProcess(ProcessQueryLimitedInformation, false, pid);
        if (handle == IntPtr.Zero)
        {
            restricted = true;
        }
        else
        {
            try
            {
                var pathBuilder = new StringBuilder(1024);
                int size = pathBuilder.Capacity;
                if (QueryFullProcessImageName(handle, 0, pathBuilder, ref size) && size > 0)
                {
                    // Never expose full local disk path; extract only the executable filename.
                    exeName = Path.GetFileName(pathBuilder.ToString(0, size));
                }
                else
                {
                    restricted = true;
                }
            }
            finally
            {
                CloseHandle(handle);
            }
        }

        return new ForegroundWindowSnapshot(pid, exeName, title, restricted);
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
