using System;
using System.Text.Json;

namespace DS5Bridge.AudioHelper;

public readonly record struct DspPresetParameters(
    int GainPercent,
    int BassFocus,
    int Response,
    int Attack,
    int Release,
    float CrossoverHz,
    float SubBassGain,
    float MidTextureGain,
    int AcousticDelayMs,
    bool ChassisEqEnabled,
    bool ThermalProtectionEnabled)
{
    public static DspPresetParameters Default => new(
        GainPercent: 100,
        BassFocus: 1,
        Response: 1,
        Attack: 1,
        Release: 1,
        CrossoverHz: HapticsDspPipeline.DefaultCrossoverHz,
        SubBassGain: 1.0f,
        MidTextureGain: 1.0f,
        AcousticDelayMs: 0,
        ChassisEqEnabled: true,
        ThermalProtectionEnabled: true);
}

public readonly record struct DspPresetValidationResult(
    DspPresetParameters Parameters,
    int ClampedFieldCount,
    bool HasInvalidOrNonFiniteValues);

/// <summary>
/// Loads and enforces strict safety bounds on all DSP parameters received
/// from a catalog preset before applying them to the real-time haptics pipeline.
/// </summary>
public static class DspPresetValidator
{
    public const int MinGainPercent = 0;
    public const int MaxGainPercent = 200;
    public const int MinModeIndex = 0;
    public const int MaxBassFocus = 3;
    public const int MaxResponse = 2;
    public const int MaxAttack = 3;
    public const int MaxRelease = 3;
    public const int MinDelayMs = 0;
    public const int MaxDelayMs = 150;

    public static DspPresetValidationResult Validate(in DspPresetParameters raw)
    {
        int clamped = 0;
        bool invalid = false;

        int gain = ClampInt(raw.GainPercent, MinGainPercent, MaxGainPercent, ref clamped);
        int bassFocus = ClampInt(raw.BassFocus, MinModeIndex, MaxBassFocus, ref clamped);
        int response = ClampInt(raw.Response, MinModeIndex, MaxResponse, ref clamped);
        int attack = ClampInt(raw.Attack, MinModeIndex, MaxAttack, ref clamped);
        int release = ClampInt(raw.Release, MinModeIndex, MaxRelease, ref clamped);

        float crossoverHz = ClampFloat(
            raw.CrossoverHz,
            HapticsDspPipeline.MinCrossoverHz,
            HapticsDspPipeline.MaxCrossoverHz,
            HapticsDspPipeline.DefaultCrossoverHz,
            ref clamped,
            ref invalid);

        float subBassGain = ClampFloat(
            raw.SubBassGain,
            0.0f,
            HapticsDspPipeline.MaxBandGain,
            1.0f,
            ref clamped,
            ref invalid);

        float midTextureGain = ClampFloat(
            raw.MidTextureGain,
            0.0f,
            HapticsDspPipeline.MaxBandGain,
            1.0f,
            ref clamped,
            ref invalid);

        int delayMs = ClampInt(raw.AcousticDelayMs, MinDelayMs, MaxDelayMs, ref clamped);

        var validated = new DspPresetParameters(
            GainPercent: gain,
            BassFocus: bassFocus,
            Response: response,
            Attack: attack,
            Release: release,
            CrossoverHz: crossoverHz,
            SubBassGain: subBassGain,
            MidTextureGain: midTextureGain,
            AcousticDelayMs: delayMs,
            ChassisEqEnabled: raw.ChassisEqEnabled,
            ThermalProtectionEnabled: raw.ThermalProtectionEnabled);

        return new DspPresetValidationResult(validated, clamped, invalid);
    }

    public static bool TryLoadFromJson(string json, out DspPresetValidationResult result)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            result = default;
            return false;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                result = default;
                return false;
            }

            var root = doc.RootElement;
            var defaults = DspPresetParameters.Default;

            int gain = ReadInt(root, "gainPercent", defaults.GainPercent);
            int bassFocus = ReadBassFocus(root, defaults.BassFocus);
            int response = ReadResponse(root, defaults.Response);
            int attack = ReadInt(root, "attack", defaults.Attack);
            int release = ReadInt(root, "release", defaults.Release);
            float crossoverHz = ReadFloat(root, "crossoverHz", defaults.CrossoverHz);
            float subBassGain = ReadFloat(root, "subBassGain", defaults.SubBassGain);
            float midTextureGain = ReadFloat(root, "midTextureGain", defaults.MidTextureGain);
            int delayMs = ReadInt(root, "acousticDelayMs", defaults.AcousticDelayMs);
            bool chassisEq = ReadBool(root, "chassisEqEnabled", defaults.ChassisEqEnabled);
            bool thermalProt = ReadBool(root, "thermalProtectionEnabled", defaults.ThermalProtectionEnabled);

            var raw = new DspPresetParameters(
                gain,
                bassFocus,
                response,
                attack,
                release,
                crossoverHz,
                subBassGain,
                midTextureGain,
                delayMs,
                chassisEq,
                thermalProt);

            result = Validate(raw);
            return true;
        }
        catch (JsonException)
        {
            result = default;
            return false;
        }
    }

    private static int ClampInt(int value, int min, int max, ref int clampedCount)
    {
        if (value < min)
        {
            clampedCount++;
            return min;
        }
        if (value > max)
        {
            clampedCount++;
            return max;
        }
        return value;
    }

    private static float ClampFloat(
        float value,
        float min,
        float max,
        float fallback,
        ref int clampedCount,
        ref bool invalid)
    {
        if (!float.IsFinite(value))
        {
            invalid = true;
            clampedCount++;
            return fallback;
        }
        if (value < min)
        {
            clampedCount++;
            return min;
        }
        if (value > max)
        {
            clampedCount++;
            return max;
        }
        return value;
    }

    private static int ReadInt(JsonElement root, string name, int fallback)
    {
        if (TryGetPropertyIgnoreCase(root, name, out var prop) && prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out int val))
        {
            return val;
        }
        return fallback;
    }

    private static float ReadFloat(JsonElement root, string name, float fallback)
    {
        if (TryGetPropertyIgnoreCase(root, name, out var prop) && prop.ValueKind == JsonValueKind.Number && prop.TryGetSingle(out float val))
        {
            return val;
        }
        return fallback;
    }

    private static bool ReadBool(JsonElement root, string name, bool fallback)
    {
        if (TryGetPropertyIgnoreCase(root, name, out var prop))
        {
            if (prop.ValueKind == JsonValueKind.True) return true;
            if (prop.ValueKind == JsonValueKind.False) return false;
        }
        return fallback;
    }

    private static int ReadBassFocus(JsonElement root, int fallback)
    {
        if (TryGetPropertyIgnoreCase(root, "bassFocus", out var prop))
        {
            if (prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out int num))
            {
                return num;
            }
            if (prop.ValueKind == JsonValueKind.String)
            {
                return HelperOptions.ParseHapticsBassFocus(prop.GetString() ?? string.Empty);
            }
        }
        return fallback;
    }

    private static int ReadResponse(JsonElement root, int fallback)
    {
        if (TryGetPropertyIgnoreCase(root, "response", out var prop))
        {
            if (prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out int num))
            {
                return num;
            }
            if (prop.ValueKind == JsonValueKind.String)
            {
                return HelperOptions.ParseHapticsResponse(prop.GetString() ?? string.Empty);
            }
        }
        return fallback;
    }

    private static bool TryGetPropertyIgnoreCase(JsonElement root, string name, out JsonElement value)
    {
        foreach (var prop in root.EnumerateObject())
        {
            if (string.Equals(prop.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                value = prop.Value;
                return true;
            }
        }
        value = default;
        return false;
    }
}
