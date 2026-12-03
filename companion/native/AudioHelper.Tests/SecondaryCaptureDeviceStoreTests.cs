using System;
using System.IO;
using DS5Bridge.AudioHelper;
using Xunit;

namespace AudioHelper.Tests;

public class SecondaryCaptureDeviceStoreTests
{
    [Fact]
    public void SaveLoadClear_PersistsAndClearsSecondaryDeviceSelection()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), $"ds5-sec-cap-{Guid.NewGuid():N}");
        string configPath = Path.Combine(tempDir, "secondary-capture-device.json");
        try
        {
            var store = new SecondaryCaptureDeviceStore(configPath);
            Assert.Null(store.LoadSelection());

            var saved = store.SaveSelection("{0.0.0.00000000}.{11111111-2222-3333-4444-555555555555}", "Game (Arctis Nova Pro)");
            Assert.NotNull(saved);

            var loaded = store.LoadSelection();
            Assert.NotNull(loaded);
            Assert.Equal("{0.0.0.00000000}.{11111111-2222-3333-4444-555555555555}", loaded.DeviceId);
            Assert.Equal("Game (Arctis Nova Pro)", loaded.DeviceName);

            store.ClearSelection();
            Assert.Null(store.LoadSelection());
        }
        finally
        {
            if (Directory.Exists(tempDir))
            {
                Directory.Delete(tempDir, recursive: true);
            }
        }
    }

    [Fact]
    public void ResolveEffectiveSelector_PrefersExplicitOverMemorizedIdOverMemorizedName()
    {
        var memorizedWithId = new SecondaryCaptureDeviceConfig("id-game", "Game Audio", DateTimeOffset.UtcNow);
        Assert.Equal("explicit-chat-split", SecondaryCaptureDeviceStore.ResolveEffectiveSelector("  explicit-chat-split  ", memorizedWithId));
        Assert.Equal("id-game", SecondaryCaptureDeviceStore.ResolveEffectiveSelector(null, memorizedWithId));

        var memorizedNameOnly = new SecondaryCaptureDeviceConfig(null, "Game Audio", DateTimeOffset.UtcNow);
        Assert.Equal("Game Audio", SecondaryCaptureDeviceStore.ResolveEffectiveSelector(null, memorizedNameOnly));
        Assert.Null(SecondaryCaptureDeviceStore.ResolveEffectiveSelector(null, null));
    }

    [Fact]
    public void MatchEndpointNameBySelector_PrefersExactIdThenExactNameThenNonBridgePartial()
    {
        var candidates = new[]
        {
            ("id-1", "Speakers (DS5 Bridge)"),
            ("id-2", "Headphones (Arctis Chat)"),
            ("id-3", "Speakers (Arctis Game)"),
        };

        Assert.Equal("Speakers (Arctis Game)", EndpointManager.MatchEndpointNameBySelector(candidates, "id-3"));
        Assert.Equal("Headphones (Arctis Chat)", EndpointManager.MatchEndpointNameBySelector(candidates, "Headphones (Arctis Chat)"));
        Assert.Equal("Speakers (Arctis Game)", EndpointManager.MatchEndpointNameBySelector(candidates, "Game"));
        Assert.Null(EndpointManager.MatchEndpointNameBySelector(candidates, "DS5 Bridge"));
    }
}
