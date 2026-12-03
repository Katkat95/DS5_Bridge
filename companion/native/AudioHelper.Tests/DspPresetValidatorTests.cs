using DS5Bridge.AudioHelper;
using Xunit;

namespace DS5Bridge.AudioHelper.Tests;

public class DspPresetValidatorTests
{
    [Fact]
    public void Validate_ClampsOutOfRangeValuesAndReplacesNonFinite()
    {
        var raw = new DspPresetParameters(
            GainPercent: 999,
            BassFocus: -5,
            Response: 99,
            Attack: -1,
            Release: 10,
            CrossoverHz: float.NaN,
            SubBassGain: 10.0f,
            MidTextureGain: -2.0f,
            AcousticDelayMs: 500,
            ChassisEqEnabled: true,
            ThermalProtectionEnabled: false);

        var result = DspPresetValidator.Validate(raw);

        Assert.True(result.HasInvalidOrNonFiniteValues);
        Assert.Equal(9, result.ClampedFieldCount);
        Assert.Equal(DspPresetValidator.MaxGainPercent, result.Parameters.GainPercent);
        Assert.Equal(0, result.Parameters.BassFocus);
        Assert.Equal(DspPresetValidator.MaxResponse, result.Parameters.Response);
        Assert.Equal(0, result.Parameters.Attack);
        Assert.Equal(DspPresetValidator.MaxRelease, result.Parameters.Release);
        Assert.Equal(HapticsDspPipeline.DefaultCrossoverHz, result.Parameters.CrossoverHz);
        Assert.Equal(HapticsDspPipeline.MaxBandGain, result.Parameters.SubBassGain);
        Assert.Equal(0.0f, result.Parameters.MidTextureGain);
        Assert.Equal(DspPresetValidator.MaxDelayMs, result.Parameters.AcousticDelayMs);
        Assert.True(result.Parameters.ChassisEqEnabled);
        Assert.False(result.Parameters.ThermalProtectionEnabled);
    }

    [Fact]
    public void TryLoadFromJson_ValidAndPartialJson_AppliesDefaultsAndSafetyBounds()
    {
        string json = """
            {
              "gainPercent": 150,
              "bassFocus": "deep",
              "response": "strong",
              "acousticDelayMs": 250,
              "crossoverHz": 95.5
            }
            """;

        Assert.True(DspPresetValidator.TryLoadFromJson(json, out var result));
        Assert.Equal(1, result.ClampedFieldCount);
        Assert.False(result.HasInvalidOrNonFiniteValues);
        Assert.Equal(150, result.Parameters.GainPercent);
        Assert.Equal(0, result.Parameters.BassFocus);
        Assert.Equal(2, result.Parameters.Response);
        Assert.Equal(150, result.Parameters.AcousticDelayMs);
        Assert.Equal(95.5f, result.Parameters.CrossoverHz, precision: 2);
        Assert.Equal(1.0f, result.Parameters.SubBassGain);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("[]")]
    public void TryLoadFromJson_MalformedJson_ReturnsFalse(string invalidJson)
    {
        Assert.False(DspPresetValidator.TryLoadFromJson(invalidJson, out _));
    }
}
