using System;
using System.IO;
using System.Text.Json;

namespace DS5Bridge.AudioHelper;

public sealed record SecondaryCaptureDeviceConfig(
    string? DeviceId,
    string? DeviceName,
    DateTimeOffset UpdatedAtUtc);

/// <summary>
/// Persists and resolves an explicit secondary capture/loopback device selection
/// when the user splits game audio and voice chat across separate endpoints.
/// </summary>
public sealed class SecondaryCaptureDeviceStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true
    };

    private readonly string configPath;

    public SecondaryCaptureDeviceStore(string? configPath = null)
    {
        if (!string.IsNullOrWhiteSpace(configPath))
        {
            this.configPath = configPath;
        }
        else
        {
            var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            this.configPath = Path.Combine(localAppData, "DS5Bridge", "secondary-capture-device.json");
        }
    }

    public string ConfigPath => configPath;

    public SecondaryCaptureDeviceConfig? LoadSelection()
    {
        try
        {
            if (!File.Exists(configPath))
            {
                return null;
            }

            var json = File.ReadAllText(configPath);
            var config = JsonSerializer.Deserialize<SecondaryCaptureDeviceConfig>(json, JsonOptions);
            if (config is null || (string.IsNullOrWhiteSpace(config.DeviceId) && string.IsNullOrWhiteSpace(config.DeviceName)))
            {
                return null;
            }

            return config;
        }
        catch
        {
            return null;
        }
    }

    public SecondaryCaptureDeviceConfig? SaveSelection(string? deviceId, string? deviceName)
    {
        var normalizedId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim();
        var normalizedName = string.IsNullOrWhiteSpace(deviceName) ? null : deviceName.Trim();

        if (normalizedId is null && normalizedName is null)
        {
            ClearSelection();
            return null;
        }

        var config = new SecondaryCaptureDeviceConfig(normalizedId, normalizedName, DateTimeOffset.UtcNow);
        var directory = Path.GetDirectoryName(configPath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        var tempPath = $"{configPath}.tmp.{Guid.NewGuid():N}";
        var json = JsonSerializer.Serialize(config, JsonOptions);
        File.WriteAllText(tempPath, json);
        File.Move(tempPath, configPath, overwrite: true);
        return config;
    }

    public void ClearSelection()
    {
        try
        {
            if (File.Exists(configPath))
            {
                File.Delete(configPath);
            }
        }
        catch
        {
        }
    }

    public static string? ResolveEffectiveSelector(
        string? explicitSelector,
        SecondaryCaptureDeviceConfig? memorized)
    {
        if (!string.IsNullOrWhiteSpace(explicitSelector))
        {
            return explicitSelector.Trim();
        }

        if (memorized is null)
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(memorized.DeviceId))
        {
            return memorized.DeviceId.Trim();
        }

        if (!string.IsNullOrWhiteSpace(memorized.DeviceName))
        {
            return memorized.DeviceName.Trim();
        }

        return null;
    }
}
