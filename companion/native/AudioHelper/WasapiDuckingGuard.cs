using System;
using System.Runtime.InteropServices;
using NAudio.CoreAudioApi;

namespace DS5Bridge.AudioHelper;

public enum SessionDirection
{
    Render,
    LoopbackCapture
}

public enum DuckingOptOutStatus
{
    Applied,
    SkippedLoopbackCapture,
    Unavailable,
    Failed
}

/// <summary>
/// Opts AudioHelper WASAPI render sessions out of Windows Communication Ducking
/// via IAudioSessionControl2::SetDuckingPreference(TRUE), while respecting the
/// native limitation that loopback capture sessions have no render session ducking control.
/// </summary>
public static class WasapiDuckingGuard
{
    private static readonly Guid IidIAudioSessionControl2 = new("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d");

    [ComImport]
    [Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioSessionControl2Com
    {
        // IAudioSessionControl (9 methods)
        [PreserveSig] int GetState(out int state);
        [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string displayName);
        [PreserveSig] int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
        [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string iconPath);
        [PreserveSig] int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
        [PreserveSig] int GetGroupingParam(out Guid groupingId);
        [PreserveSig] int SetGroupingParam(ref Guid groupingId, ref Guid eventContext);
        [PreserveSig] int RegisterAudioSessionNotification(IntPtr client);
        [PreserveSig] int UnregisterAudioSessionNotification(IntPtr client);

        // IAudioSessionControl2 (5 methods)
        [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetProcessId(out uint pid);
        [PreserveSig] int IsSystemSoundsSession();
        [PreserveSig] int SetDuckingPreference([MarshalAs(UnmanagedType.Bool)] bool optOut);
    }

    public static DuckingOptOutStatus TryDisableCommunicationDucking(
        MMDevice? device,
        SessionDirection direction)
    {
        if (direction == SessionDirection.LoopbackCapture)
        {
            return DuckingOptOutStatus.SkippedLoopbackCapture;
        }

        if (device is null)
        {
            return DuckingOptOutStatus.Unavailable;
        }

        try
        {
            var sessionControl = device.AudioSessionManager?.AudioSessionControl;
            if (sessionControl is null)
            {
                return DuckingOptOutStatus.Unavailable;
            }

            return TrySetDuckingPreferenceOnControl(sessionControl);
        }
        catch
        {
            return DuckingOptOutStatus.Failed;
        }
    }

    public static DuckingOptOutStatus TryApplyDuckingOptOut(
        SessionDirection direction,
        Func<bool>? applyOptOut)
    {
        if (direction == SessionDirection.LoopbackCapture)
        {
            return DuckingOptOutStatus.SkippedLoopbackCapture;
        }

        if (applyOptOut is null)
        {
            return DuckingOptOutStatus.Unavailable;
        }

        try
        {
            return applyOptOut() ? DuckingOptOutStatus.Applied : DuckingOptOutStatus.Failed;
        }
        catch
        {
            return DuckingOptOutStatus.Failed;
        }
    }

    private static DuckingOptOutStatus TrySetDuckingPreferenceOnControl(AudioSessionControl sessionControl)
    {
        IntPtr unk = IntPtr.Zero;
        IntPtr control2Ptr = IntPtr.Zero;
        try
        {
            unk = Marshal.GetIUnknownForObject(sessionControl);
            Guid iid = IidIAudioSessionControl2;
            int hr = Marshal.QueryInterface(unk, ref iid, out control2Ptr);
            if (hr != 0 || control2Ptr == IntPtr.Zero)
            {
                return DuckingOptOutStatus.Unavailable;
            }

            var control2 = (IAudioSessionControl2Com)Marshal.GetObjectForIUnknown(control2Ptr);
            int duckHr = control2.SetDuckingPreference(true);
            return duckHr == 0 ? DuckingOptOutStatus.Applied : DuckingOptOutStatus.Failed;
        }
        finally
        {
            if (control2Ptr != IntPtr.Zero)
            {
                Marshal.Release(control2Ptr);
            }
            if (unk != IntPtr.Zero)
            {
                Marshal.Release(unk);
            }
        }
    }
}
