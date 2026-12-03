import { describe, expect, it } from 'vitest';
import {
  ALL_GAME_PRESETS,
  GAME_PRESET_CATALOG,
  GAME_PROFILE_TEMPLATES,
  createGameProfileFromPreset,
  matchGamePresetByAppId,
  matchGamePresetByExecutable,
  matchGamePresetById,
  searchActiveGamePresets
} from './game-presets';

function normalizeTitle(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[™®©:'’\-–—.,!&+()/\\[\]{}]/g, ' ')
    .replace(/\b(edition|definitive|enhanced|complete|goty|game of the year|remastered|remake|hd|directors cut|director s cut)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('game-presets catalog & calibration', () => {
  it('contains at least 2000 unique games with unique presetIds, normalized names, and steamAppIds', () => {
    expect(GAME_PRESET_CATALOG.length).toBeGreaterThanOrEqual(2000);

    const ids = ALL_GAME_PRESETS.map((p) => p.presetId);
    expect(new Set(ids).size).toBe(ids.length);

    const normalizedNames = GAME_PRESET_CATALOG.map((p) => normalizeTitle(p.name));
    expect(new Set(normalizedNames).size).toBe(normalizedNames.length);

    const appIds = GAME_PRESET_CATALOG.map((p) => p.steamAppId).filter((id): id is string => id !== null);
    expect(new Set(appIds).size).toBe(appIds.length);
  });

  it('calibrates Category A (native DualSense) presets for full triggers and USB audio passthrough', () => {
    const nativePresets = GAME_PRESET_CATALOG.filter((p) => p.supportTier === 'native');
    expect(nativePresets.length).toBeGreaterThanOrEqual(120);

    for (const preset of nativePresets) {
      expect(preset.hostPersonaMode).toBe('dualsense');
      expect(preset.quietMode).toBe(false);
      expect(preset.speakerVolumePercent).toBeGreaterThanOrEqual(80);
      expect(preset.triggerEffectIntensityPercent).toBeGreaterThanOrEqual(90);
      expect(preset.pollingRateMode).toBe('1000');
    }
  });

  it('calibrates Category B presets by genre without parasitic trigger resistance or speaker noise', () => {
    const calibratedPresets = GAME_PRESET_CATALOG.filter((p) => p.supportTier === 'calibrated');
    expect(calibratedPresets.length).toBeGreaterThanOrEqual(1850);

    for (const preset of calibratedPresets) {
      expect(preset.pollingRateMode).toBe('1000');
      expect(preset.leftStickRadialDeadzonePercent).toBeGreaterThanOrEqual(2);
      expect(preset.leftStickRadialDeadzonePercent).toBeLessThanOrEqual(8);
      expect(preset.quietMode).toBe(true);
      expect(preset.speakerVolumePercent).toBe(0);
      expect(preset.triggerEffectIntensityPercent).toBe(0);
    }

    // Competitive FPS should have tight 2% deadzones and zero trigger resistance
    const apex = matchGamePresetByAppId('1172470');
    expect(apex?.quietMode).toBe(true);
    expect(apex?.triggerEffectIntensityPercent).toBe(0);
    expect(apex?.leftStickRadialDeadzonePercent).toBeLessThanOrEqual(3);

    const theFinals = matchGamePresetByAppId('2073850');
    expect(theFinals?.leftStickRadialDeadzonePercent).toBe(2);
    expect(theFinals?.rightStickRadialDeadzonePercent).toBe(2);

    // Xbox / XInput titles should target the xbox host persona
    expect(matchGamePresetByAppId('976730')?.hostPersonaMode).toBe('xbox');
    expect(matchGamePresetByAppId('2461850')?.hostPersonaMode).toBe('xbox');
  });

  it('resolves 10,000 AppID and executable lookups in O(1) time without regression', () => {
    const sampleAppIds = GAME_PRESET_CATALOG.slice(0, 200)
      .map((p) => p.steamAppId)
      .filter((id): id is string => id !== null);
    const sampleExes = GAME_PRESET_CATALOG.slice(-200)
      .flatMap((p) => p.executables)
      .slice(0, 200);

    let hits = 0;
    let misses = 0;
    const start = performance.now();
    for (let i = 0; i < 50; i++) {
      for (const appId of sampleAppIds) {
        if (matchGamePresetByAppId(appId)) hits += 1;
      }
      for (const exe of sampleExes) {
        if (matchGamePresetByExecutable(exe)) hits += 1;
      }
      if (!matchGamePresetByExecutable('nonexistent-random-binary-xyz.exe')) {
        misses += 1;
      }
    }
    const elapsedMs = performance.now() - start;
    expect(hits).toBe(50 * (sampleAppIds.length + sampleExes.length));
    expect(misses).toBe(50);
    expect(elapsedMs).toBeLessThan(100);
  });

  it('matches newly added Category A & B games by AppID and executable', () => {
    expect(matchGamePresetByAppId('2651280')?.name).toBe("Marvel's Spider-Man 2");
    expect(matchGamePresetByAppId('2677660')?.name).toBe('Indiana Jones and the Great Circle');
    expect(matchGamePresetByAppId('264710')?.name).toBe('Subnautica');
    expect(matchGamePresetByAppId('1332010')?.supportTier).toBe('native');
    expect(matchGamePresetByAppId('1493640')?.supportTier).toBe('native');
    expect(matchGamePresetByAppId('1458140')?.presetId).toBe('pacific-drive');
    expect(matchGamePresetByExecutable('AlanWake2.exe')?.presetId).toBe('alan-wake-2');
    expect(matchGamePresetByExecutable('GenshinImpact.exe')?.supportTier).toBe('native');
    expect(matchGamePresetByExecutable('Sifu-Win64-Shipping.exe')?.presetId).toBe('sifu');
    expect(matchGamePresetByExecutable('SHProto-Win64-Shipping.exe')?.presetId).toBe('silent-hill-2');
    expect(matchGamePresetByExecutable('LOP-Win64-Shipping.exe')?.presetId).toBe('lies-of-p');
    expect(matchGamePresetByExecutable('nioh2.exe')?.presetId).toBe('nioh-2');
    expect(matchGamePresetByExecutable('MarvelRivals_Win64_Shipping.exe')?.presetId).toBe('marvel-rivals');
    expect(matchGamePresetByExecutable('SandFall-Win64-Shipping.exe')?.presetId).toBe('clair-obscur-expedition-33');
    expect(matchGamePresetByExecutable('GGST-Win64-Shipping.exe')?.presetId).toBe('guilty-gear-strive');
    expect(matchGamePresetByExecutable('PrinceOfPersia.exe')?.presetId).toBe('prince-of-persia-lost-crown');
    expect(matchGamePresetByAppId('1145350')?.name).toBe('Hades II');
    expect(matchGamePresetByAppId('2669320')?.name).toBe('EA SPORTS FC 25');
    expect(matchGamePresetById('template-native-dualsense')?.supportTier).toBe('native');
    expect(GAME_PROFILE_TEMPLATES).toHaveLength(6);

    const nativeProfile = createGameProfileFromPreset(matchGamePresetById('ghost-of-tsushima')!);
    expect(nativeProfile.supportTier).toBe('native');
    expect(nativeProfile.hostPersonaMode).toBe('dualsense');
  });

  it('searches 2,050+ catalog entries via Map index in under 30 ms', () => {
    const elden = searchActiveGamePresets('elden ring', 50);
    expect(elden.items.some((p) => p.presetId === 'elden-ring')).toBe(true);

    const byAppId = searchActiveGamePresets('2651280', 50);
    expect(byAppId.items[0]?.name).toBe("Marvel's Spider-Man 2");

    const romanOrArabic = searchActiveGamePresets('hades 2', 50);
    expect(romanOrArabic.items.some((p) => p.steamAppId === '1145350')).toBe(true);

    const queries = ['elden', 'spider', 'cyberpunk', 'forza', 'halo', 'final', 'resident', 'dark', 'persona', 'witcher'];
    const start = performance.now();
    for (let i = 0; i < 10; i += 1) {
      for (const q of queries) {
        const res = searchActiveGamePresets(q, 50);
        expect(res.items.length).toBeGreaterThan(0);
      }
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(30);
  });
});
