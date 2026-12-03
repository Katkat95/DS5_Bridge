using System;
using System.Threading;

namespace DS5Bridge.AudioHelper;

public enum TransportLinkState
{
    Usb = 0,
    Bluetooth = 1,
    Disconnected = 2,
    Suspended = 3,
}

public enum LinkTransitionAction
{
    None = 0,
    StopImmediate = 1,
    ResumeFadeIn = 2,
}

/// <summary>
/// Thread-safe, zero-allocation guard tracking the active transport link state
/// (USB, Bluetooth, Disconnected, Suspended) independently from user pause state.
/// Immediately halts haptic emission on link loss or USB suspend.
/// </summary>
public sealed class HapticsLinkStateGuard
{
    private int linkState = (int)TransportLinkState.Usb;
    private int userPaused;
    private long immediateStopCount;

    public HapticsLinkStateGuard(TransportLinkState initialState = TransportLinkState.Usb)
    {
        linkState = (int)initialState;
    }

    public TransportLinkState CurrentLinkState => (TransportLinkState)Volatile.Read(ref linkState);

    public bool IsUserPaused => Volatile.Read(ref userPaused) != 0;

    public bool IsLinkAvailable => CurrentLinkState is TransportLinkState.Usb or TransportLinkState.Bluetooth;

    public bool ShouldEmitHaptics => IsLinkAvailable && !IsUserPaused;

    public long ImmediateStopCount => Interlocked.Read(ref immediateStopCount);

    public static bool TryParse(ReadOnlySpan<char> value, out TransportLinkState state)
    {
        var trimmed = value.Trim();
        if (trimmed.Equals("usb", StringComparison.OrdinalIgnoreCase))
        {
            state = TransportLinkState.Usb;
            return true;
        }

        if (trimmed.Equals("bluetooth", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("bt", StringComparison.OrdinalIgnoreCase))
        {
            state = TransportLinkState.Bluetooth;
            return true;
        }

        if (trimmed.Equals("disconnected", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("offline", StringComparison.OrdinalIgnoreCase))
        {
            state = TransportLinkState.Disconnected;
            return true;
        }

        if (trimmed.Equals("suspended", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("suspend", StringComparison.OrdinalIgnoreCase))
        {
            state = TransportLinkState.Suspended;
            return true;
        }

        state = default;
        return false;
    }

    public LinkTransitionAction UpdateLinkState(TransportLinkState newState)
    {
        var previous = (TransportLinkState)Interlocked.Exchange(ref linkState, (int)newState);
        var wasAvailable = previous is TransportLinkState.Usb or TransportLinkState.Bluetooth;
        var isNowAvailable = newState is TransportLinkState.Usb or TransportLinkState.Bluetooth;

        if (!isNowAvailable)
        {
            if (wasAvailable)
            {
                Interlocked.Increment(ref immediateStopCount);
            }

            return LinkTransitionAction.StopImmediate;
        }

        if (!wasAvailable && !IsUserPaused)
        {
            return LinkTransitionAction.ResumeFadeIn;
        }

        return LinkTransitionAction.None;
    }

    /// <summary>
    /// Updates the user pause state without clobbering link availability.
    /// Returns true if haptic fade state should transition.
    /// </summary>
    public bool SetUserPaused(bool paused)
    {
        var previous = Interlocked.Exchange(ref userPaused, paused ? 1 : 0) != 0;
        if (previous == paused)
        {
            return false;
        }

        return IsLinkAvailable;
    }
}
