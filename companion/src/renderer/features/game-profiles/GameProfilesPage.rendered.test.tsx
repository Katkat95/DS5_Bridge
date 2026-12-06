// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createGameProfileFromPreset, getActiveGamePresetCatalog, matchGamePresetById } from '@shared/game-presets';
import type { GameProfile } from '@shared/types';
import { loadLocaleCatalog } from '../../common/localization';
import { UI_LOCALE_STORAGE_KEY } from '../../composition/RendererLocalization';
import {
  buttonByText,
  click,
  fixtureSnapshot,
  installBridgeMock,
  installDomStubs,
  openPage,
  renderApp,
  unmountApp
} from '../../test-support/app-harness';

beforeAll(installDomStubs);
afterEach(unmountApp);

function sampleProfiles(): GameProfile[] {
  const nativePreset = matchGamePresetById('returnal')!;
  const calibratedPreset = getActiveGamePresetCatalog().find((p) => p.supportTier === 'calibrated')!;

  const nativeCustomized: GameProfile = {
    ...createGameProfileFromPreset(nativePreset, {
      id: 'profile-native-custom',
      bannerPath: 'returnal.jpg'
    }),
    executableName: 'Returnal.exe',
    steamAppId: '1649240',
    userCustomized: true,
    hapticsGainPercent: 180,
    triggerEffectIntensityPercent: 90
  };

  const calibratedProfile: GameProfile = {
    ...createGameProfileFromPreset(calibratedPreset, {
      id: 'profile-calibrated',
      autoDetected: false,
      bannerPath: null
    }),
    executableName: null,
    steamAppId: null
  };

  return [nativeCustomized, calibratedProfile];
}

describe('GameProfilesPage v1.1.0 features', () => {
  it('filters profiles by status pills', async () => {
    const profiles = sampleProfiles();
    installBridgeMock(fixtureSnapshot({
      settings: {
        gameInitialScanDone: true,
        gameProfiles: profiles
      }
    }));
    const host = await renderApp();
    const page = await openPage(host, 'games');

    expect(page.querySelectorAll('.game-profile-card').length).toBe(2);

    await click(buttonByText(page, 'Installed'));
    expect(page.querySelectorAll('.game-profile-card').length).toBe(1);

    await click(buttonByText(page, 'Genre Calibrated'));
    expect(page.querySelectorAll('.game-profile-card').length).toBe(1);

    await click(buttonByText(page, 'Customized'));
    expect(page.querySelectorAll('.game-profile-card').length).toBe(1);

    await click(buttonByText(page, 'DualSense Native'));
    expect(page.querySelectorAll('.game-profile-card').length).toBe(1);

    await click(buttonByText(page, 'All'));
    expect(page.querySelectorAll('.game-profile-card').length).toBe(2);
  });

  it('resets a customized catalog profile while preserving linked executable, app id, and banner', async () => {
    const profiles = sampleProfiles();
    const bridge = installBridgeMock(fixtureSnapshot({
      settings: {
        gameInitialScanDone: true,
        gameProfiles: profiles
      }
    }));
    const host = await renderApp();
    const page = await openPage(host, 'games');

    const resetBtn = page.querySelector<HTMLButtonElement>('button[aria-label="Reset Returnal to catalog"]');
    expect(resetBtn).not.toBeNull();
    await click(resetBtn);

    const upsertCall = bridge.fn('upsertGameProfile').mock.calls.at(-1)?.[0] as GameProfile;
    const expectedDefault = matchGamePresetById('returnal')!;
    expect(upsertCall.userCustomized).toBe(false);
    expect(upsertCall.hapticsGainPercent).toBe(expectedDefault.hapticsGainPercent);
    expect(upsertCall.executableName).toBe('Returnal.exe');
    expect(upsertCall.steamAppId).toBe('1649240');
    expect(upsertCall.bannerPath).toBe('returnal.jpg');
  });

  it('triggers live triggers & haptics test from the profile editor', async () => {
    const profiles = sampleProfiles();
    const bridge = installBridgeMock(fixtureSnapshot({
      settings: {
        gameInitialScanDone: true,
        gameProfiles: profiles
      }
    }));
    const host = await renderApp();
    const page = await openPage(host, 'games');

    const editBtn = page.querySelector<HTMLButtonElement>('button[aria-label="Edit Returnal"]');
    await click(editBtn);

    const modal = document.querySelector<HTMLElement>('.game-profile-editor-modal')!;
    const testBtn = buttonByText(modal, 'Test Triggers & Haptics');
    await click(testBtn);

    expect(bridge.fn('testProfileFeedback')).toHaveBeenCalledWith(180, 90);
  });

  it('renders localized French guidance for Ed25519 signature verification errors', async () => {
    window.localStorage.setItem(UI_LOCALE_STORAGE_KEY, 'fr');
    await loadLocaleCatalog('fr');
    try {
      const profiles = sampleProfiles();
      installBridgeMock(fixtureSnapshot({
        settings: {
          gameInitialScanDone: true,
          gameProfiles: profiles,
          uiLocale: 'fr'
        },
        presetCatalogStatus: {
          activeVersion: '2026.01.01',
          presetCount: profiles.length,
          source: 'embedded',
          autoCheckEnabled: true,
          checking: false,
          lastCheckedAt: '2026-12-06T00:00:00.000Z',
          lastError: 'Preset catalog signature verification (Ed25519) failed. Please update the application to the latest version and try again.',
          availableVersion: null
        }
      }));
      const host = await renderApp();
      const page = await openPage(host, 'games');

      const feedback = page.querySelector('.game-profiles-catalog-feedback');
      expect(feedback?.textContent).toBe(
        'La vérification de la signature (Ed25519) du catalogue de préréglages a échoué. Veuillez mettre à jour l’application vers la dernière version et réessayer.'
      );
    } finally {
      window.localStorage.removeItem(UI_LOCALE_STORAGE_KEY);
    }
  });
});
