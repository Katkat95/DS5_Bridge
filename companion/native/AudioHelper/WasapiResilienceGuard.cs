using System;

namespace DS5Bridge.AudioHelper;

/// <summary>
/// Tracks WASAPI Exclusive Mode / ASIO contention and physical unplug errors
/// (ERROR_DEVICE_NOT_CONNECTED) to pause cleanly without log spam and auto-recover.
/// </summary>
public sealed class WasapiResilienceGuard
{
    public const int AudclntEDeviceInUse = unchecked((int)0x8889000A);
    public const int AudclntEExclusiveModeNotAllowed = unchecked((int)0x8889000E);
    public const int ErrorDeviceNotConnected = unchecked((int)0x8007048F);

    public bool ExclusiveModePaused { get; private set; }
    public bool DeviceDisconnected { get; private set; }

    public static bool IsExclusiveModeHResult(int hresult) =>
        hresult == AudclntEDeviceInUse || hresult == AudclntEExclusiveModeNotAllowed;

    public static bool IsDeviceDisconnectedHResult(int hresult) =>
        hresult == ErrorDeviceNotConnected;

    public void RecordError(Exception error)
    {
        if (IsExclusiveModeHResult(error.HResult))
        {
            ExclusiveModePaused = true;
        }
        else if (IsDeviceDisconnectedHResult(error.HResult))
        {
            DeviceDisconnected = true;
        }
    }

    public void MarkRecovered()
    {
        ExclusiveModePaused = false;
        DeviceDisconnected = false;
    }

    /// <summary>
    /// Detects whether a device name belongs to an external HDMI / DisplayPort / USB-C DP Alt Mode
    /// display audio sink that must be protected from accidental default-device hijacking.
    /// </summary>
    public static bool IsProtectedDisplayAudioEndpoint(string? friendlyName)
    {
        if (string.IsNullOrWhiteSpace(friendlyName)) return false;
        return friendlyName.Contains("HDMI", StringComparison.OrdinalIgnoreCase)
            || friendlyName.Contains("DisplayPort", StringComparison.OrdinalIgnoreCase)
            || friendlyName.Contains("NVIDIA High Definition", StringComparison.OrdinalIgnoreCase)
            || friendlyName.Contains("AMD High Definition", StringComparison.OrdinalIgnoreCase)
            || friendlyName.Contains("Intel(R) Display Audio", StringComparison.OrdinalIgnoreCase);
    }
}
