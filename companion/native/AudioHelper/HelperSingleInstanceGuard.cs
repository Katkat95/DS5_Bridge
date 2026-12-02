using System.Security.Cryptography;
using System.Text;

internal sealed class HelperSingleInstanceGuard : IDisposable
{
    private readonly Mutex _mutex;
    private bool _disposed;

    public string MutexName { get; }

    private HelperSingleInstanceGuard(string mutexName, Mutex mutex)
    {
        MutexName = mutexName;
        _mutex = mutex;
    }

    /// <summary>
    /// Builds a deterministic, Windows-safe local Mutex name scoped by helper role and bridge target.
    /// </summary>
    public static string BuildMutexName(string role, string? bridgeContainer, string? devicePath)
    {
        var normalizedRole = string.IsNullOrWhiteSpace(role)
            ? "unknown"
            : role.Trim().ToLowerInvariant();
        var rawTarget = !string.IsNullOrWhiteSpace(bridgeContainer)
            ? $"container:{bridgeContainer.Trim().ToLowerInvariant()}"
            : !string.IsNullOrWhiteSpace(devicePath)
                ? $"path:{devicePath.Trim().ToLowerInvariant()}"
                : "default";

        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawTarget));
        var targetHash = Convert.ToHexString(hashBytes.AsSpan(0, 8)).ToLowerInvariant();
        return $@"Local\DS5Bridge.AudioHelper.{normalizedRole}.{targetHash}";
    }

    /// <summary>
    /// Attempts to acquire an exclusive named Mutex for the given helper role and bridge target.
    /// Handles AbandonedMutexException cleanly so a prior crash does not block relaunch.
    /// </summary>
    public static bool TryAcquire(
        string role,
        string? bridgeContainer,
        string? devicePath,
        out HelperSingleInstanceGuard? guard)
    {
        var mutexName = BuildMutexName(role, bridgeContainer, devicePath);
        return TryAcquireByName(mutexName, out guard);
    }

    public static bool TryAcquireByName(string mutexName, out HelperSingleInstanceGuard? guard)
    {
        var mutex = new Mutex(initiallyOwned: false, name: mutexName);
        var acquired = false;
        try
        {
            try
            {
                acquired = mutex.WaitOne(0, false);
            }
            catch (AbandonedMutexException)
            {
                acquired = true;
            }

            if (!acquired)
            {
                mutex.Dispose();
                guard = null;
                return false;
            }

            guard = new HelperSingleInstanceGuard(mutexName, mutex);
            return true;
        }
        catch
        {
            if (!acquired)
            {
                mutex.Dispose();
            }
            throw;
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }
        _disposed = true;
        try
        {
            _mutex.ReleaseMutex();
        }
        catch (ApplicationException)
        {
            // Ignore if mutex ownership was already lost.
        }
        finally
        {
            _mutex.Dispose();
        }
    }
}
