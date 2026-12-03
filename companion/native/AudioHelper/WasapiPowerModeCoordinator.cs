using System;
using Microsoft.Win32;

namespace DS5Bridge.AudioHelper;

/// <summary>
/// Coordinates clean WASAPI session teardown on Windows sleep/suspend
/// and deterministic rebind on resume via SystemEvents.PowerModeChanged.
/// </summary>
public sealed class WasapiPowerModeCoordinator : IDisposable
{
    private readonly Action onSuspend;
    private readonly Action onResume;
    private readonly Action<string>? onEvent;
    private readonly object gate = new();

    private bool attached;
    private bool disposed;
    private bool isSuspended;

    public WasapiPowerModeCoordinator(
        Action onSuspend,
        Action onResume,
        Action<string>? onEvent = null)
    {
        this.onSuspend = onSuspend ?? throw new ArgumentNullException(nameof(onSuspend));
        this.onResume = onResume ?? throw new ArgumentNullException(nameof(onResume));
        this.onEvent = onEvent;
    }

    public bool IsSuspended
    {
        get
        {
            lock (gate)
            {
                return isSuspended;
            }
        }
    }

    public int SuspendCount { get; private set; }
    public int ResumeCount { get; private set; }
    public PowerModes? LastPowerMode { get; private set; }
    public bool IsAttached => attached;

    public void Attach()
    {
        lock (gate)
        {
            if (disposed || attached || !OperatingSystem.IsWindows())
            {
                return;
            }

            SystemEvents.PowerModeChanged += OnSystemPowerModeChanged;
            attached = true;
        }
    }

    public void HandlePowerModeChanged(PowerModes mode)
    {
        Action? callback = null;
        lock (gate)
        {
            if (disposed)
            {
                return;
            }

            LastPowerMode = mode;
            switch (mode)
            {
                case PowerModes.Suspend:
                    if (isSuspended)
                    {
                        return;
                    }

                    isSuspended = true;
                    SuspendCount++;
                    callback = onSuspend;
                    onEvent?.Invoke("power-suspend");
                    break;

                case PowerModes.Resume:
                    if (!isSuspended)
                    {
                        return;
                    }

                    isSuspended = false;
                    ResumeCount++;
                    callback = onResume;
                    onEvent?.Invoke("power-resume");
                    break;

                case PowerModes.StatusChange:
                default:
                    return;
            }
        }

        callback?.Invoke();
    }

    private void OnSystemPowerModeChanged(object? sender, PowerModeChangedEventArgs e)
    {
        HandlePowerModeChanged(e.Mode);
    }

    public void Dispose()
    {
        lock (gate)
        {
            if (disposed)
            {
                return;
            }

            disposed = true;
            if (attached && OperatingSystem.IsWindows())
            {
                SystemEvents.PowerModeChanged -= OnSystemPowerModeChanged;
                attached = false;
            }
        }
    }
}
