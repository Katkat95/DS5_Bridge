import { describe, expect, it, vi } from 'vitest';
import {
  fetchPCGamingWikiDualSenseAppIds,
  fetchPCGamingWikiDualSenseTitles,
  normalizeTitle,
  promoteExistingCalibratedPresets
} from '../../scripts/sync-new-games.mjs';

function makeJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

describe('sync-new-games', () => {
  it('promotes matching calibrated presets by steamAppId or normalized title without touching others', () => {
    const sampleCatalog = [
      'export const GAME_PRESET_CATALOG: readonly GamePresetDefinition[] = [',
      '  {',
      "    presetId: 'crimson-desert',",
      "    name: 'Crimson Desert',",
      "    category: 'game',",
      "    supportTier: 'calibrated',",
      "    steamAppId: '3321460',",
      "    executables: ['CrimsonDesert.exe'],",
      "    lightbarColor: '#d91c38',",
      '    lightbarBrightnessPercent: 85,',
      '    speakerVolumePercent: 0,',
      '    quietMode: true,',
      '    hapticsGainPercent: 115,',
      '    triggerEffectIntensityPercent: 0,',
      '    leftStickRadialDeadzonePercent: 5,',
      '    rightStickRadialDeadzonePercent: 5,',
      "    pollingRateMode: '1000',",
      '    hostPersonaMode: null',
      '  },',
      '  {',
      "    presetId: 'alan-wake-2',",
      "    name: 'Alan Wake II',",
      "    category: 'game',",
      "    supportTier: 'calibrated',",
      "    steamAppId: '9999999',",
      "    executables: ['AlanWake2.exe'],",
      "    lightbarColor: '#111111',",
      '    lightbarBrightnessPercent: 80,',
      '    speakerVolumePercent: 0,',
      '    quietMode: true,',
      '    hapticsGainPercent: 105,',
      '    triggerEffectIntensityPercent: 0,',
      '    leftStickRadialDeadzonePercent: 5,',
      '    rightStickRadialDeadzonePercent: 5,',
      "    pollingRateMode: '1000',",
      "    hostPersonaMode: 'xbox'",
      '  },',
      '  {',
      "    presetId: 'elden-ring',",
      "    name: 'Elden Ring',",
      "    category: 'game',",
      "    supportTier: 'calibrated',",
      "    steamAppId: '1245620',",
      "    executables: ['eldenring.exe'],",
      "    lightbarColor: '#d4af37',",
      '    lightbarBrightnessPercent: 80,',
      '    speakerVolumePercent: 0,',
      '    quietMode: true,',
      '    hapticsGainPercent: 110,',
      '    triggerEffectIntensityPercent: 0,',
      '    leftStickRadialDeadzonePercent: 4,',
      '    rightStickRadialDeadzonePercent: 4,',
      "    pollingRateMode: '1000',",
      '    hostPersonaMode: null',
      '  }',
      '];',
      '',
      'export const GAME_PROFILE_TEMPLATES: readonly GamePresetDefinition[] = [];'
    ].join('\r\n');

    const { src, promoted } = promoteExistingCalibratedPresets(
      sampleCatalog,
      new Set(['3321460']),
      new Set([normalizeTitle('Alan Wake II')])
    );

    expect(promoted).toEqual([
      { presetId: 'crimson-desert', name: 'Crimson Desert', steamAppId: '3321460' },
      { presetId: 'alan-wake-2', name: 'Alan Wake II', steamAppId: '9999999' }
    ]);

    expect(src).toContain("presetId: 'crimson-desert'");
    expect(src).not.toContain("steamAppId: '3321460',\r\n    executables: ['CrimsonDesert.exe'],\r\n    lightbarColor: '#d91c38',\r\n    lightbarBrightnessPercent: 85,\r\n    speakerVolumePercent: 0");
    expect(src.match(/supportTier: 'native'/g)).toHaveLength(2);
    expect(src.match(/speakerVolumePercent: 85/g)).toHaveLength(2);
    expect(src.match(/quietMode: false/g)).toHaveLength(2);
    expect(src.match(/triggerEffectIntensityPercent: 100/g)).toHaveLength(2);
    expect(src.match(/hostPersonaMode: 'dualsense'/g)).toHaveLength(2);

    // Elden Ring must remain calibrated
    expect(src).toContain("presetId: 'elden-ring',\r\n    name: 'Elden Ring',\r\n    category: 'game',\r\n    supportTier: 'calibrated'");
  });

  it('handles PCGamingWiki Cargo permissiondenied gracefully without throwing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockFetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        error: {
          code: 'permissiondenied',
          info: "You don't have permission to run arbitrary Cargo queries."
        }
      })
    );

    const appIds = await fetchPCGamingWikiDualSenseAppIds(mockFetch as unknown as typeof fetch);

    expect(appIds.size).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      'PCGamingWiki Cargo API error (falling back to wiki list):',
      "You don't have permission to run arbitrary Cargo queries."
    );
    warnSpy.mockRestore();
  });

  it('parses PCGamingWiki DualSense haptic feedback list and decodes HTML entities', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        parse: {
          text: {
            '*': [
              '<table>',
              '<tr><th>Game</th></tr>',
              '<tr><td class="title">\n  <a href="/wiki/Ratchet_%26_Clank" title="Ratchet &amp; Clank: Rift Apart">Ratchet &amp; Clank: Rift Apart</a>\n</td></tr>',
              '<tr><td><a href="/wiki/Marvel" title="Marvel&#039;s Spider-Man">Marvel&#039;s Spider-Man</a></td></tr>',
              '</table>'
            ].join('')
          }
        }
      })
    );

    const titles = await fetchPCGamingWikiDualSenseTitles(mockFetch as unknown as typeof fetch);

    expect(titles.has(normalizeTitle('Ratchet & Clank: Rift Apart'))).toBe(true);
    expect(titles.has(normalizeTitle("Marvel's Spider-Man"))).toBe(true);
  });

  it('returns an empty title set when PCGamingWiki parse API fails or returns an error', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockFetchError = vi.fn().mockResolvedValue(
      makeJsonResponse({ error: { code: 'missingtitle', info: 'Page does not exist.' } })
    );
    const titlesFromError = await fetchPCGamingWikiDualSenseTitles(mockFetchError as unknown as typeof fetch);
    expect(titlesFromError.size).toBe(0);

    const mockFetchNetworkFail = vi.fn().mockRejectedValue(new Error('network down'));
    const titlesFromNetworkFail = await fetchPCGamingWikiDualSenseTitles(mockFetchNetworkFail as unknown as typeof fetch);
    expect(titlesFromNetworkFail.size).toBe(0);

    warnSpy.mockRestore();
  });
});
