import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EMBEDDED_CATALOG_VERSION,
  GAME_PRESET_CATALOG,
  type GamePresetDefinition,
  matchGamePresetByAppId,
  matchGamePresetByExecutable,
  resetActiveGamePresetCatalog
} from '../shared/game-presets';
import type { GameProfile } from '../shared/types';
import { ProfileSelectionCoordinator } from '../shared/profile-selection-coordinator';
import {
  buildManifestSignaturePayload,
  PresetCatalogUpdater,
  reconcileAutoDetectedProfiles,
  validateRemotePresetEntry,
  verifyManifestSignature
} from './preset-catalog-updater';

const TEST_KEYPAIR = crypto.generateKeyPairSync('ed25519');
const TEST_PUBLIC_KEY_PEM = TEST_KEYPAIR.publicKey.export({ type: 'spki', format: 'pem' }).toString();

function signManifest<T extends {
  schemaVersion: number;
  catalogVersion: string;
  generatedAt: string;
  presetCount: number;
  sha256: string;
  catalogUrl: string;
}>(manifest: T): T & { signatureEd25519: string } {
  const payload = buildManifestSignaturePayload(manifest);
  const signatureEd25519 = crypto
    .sign(null, Buffer.from(payload, 'utf8'), TEST_KEYPAIR.privateKey)
    .toString('base64');
  return { ...manifest, signatureEd25519 };
}

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-preset-updater-'));
  tempDirs.push(dir);
  return dir;
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function makeValidRemotePreset(overrides: Partial<GamePresetDefinition> = {}): GamePresetDefinition {
  return {
    presetId: 'remote-test-game',
    name: 'Remote Test Game',
    category: 'game',
    supportTier: 'native',
    steamAppId: '987654321',
    executables: ['RemoteTestGame.exe'],
    lightbarColor: '#38bdf8',
    lightbarBrightnessPercent: 85,
    speakerVolumePercent: 85,
    quietMode: false,
    hapticsGainPercent: 115,
    triggerEffectIntensityPercent: 100,
    leftStickRadialDeadzonePercent: 3,
    rightStickRadialDeadzonePercent: 3,
    pollingRateMode: '1000',
    hostPersonaMode: 'dualsense',
    ...overrides
  };
}

afterEach(() => {
  resetActiveGamePresetCatalog();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('preset-catalog-updater', () => {
  it('skips download when remote catalogVersion matches or is older than active version', async () => {
    const cacheDir = createTempDir();
    const manifest = signManifest({
      schemaVersion: 1,
      catalogVersion: EMBEDDED_CATALOG_VERSION,
      generatedAt: new Date().toISOString(),
      presetCount: GAME_PRESET_CATALOG.length,
      sha256: 'a'.repeat(64),
      catalogUrl: 'presets-catalog.json'
    });

    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify(manifest), { status: 200 });
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      fetchImpl: fetchMock
    });
    updater.initialize();

    const status = await updater.checkForUpdates();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(status.source).toBe('embedded');
    expect(status.activeVersion).toBe(EMBEDDED_CATALOG_VERSION);
    expect(status.lastError).toBeNull();
  });

  it('downloads, verifies SHA-256, caches atomically, and hot-reloads a newer remote catalog', async () => {
    const cacheDir = createTempDir();
    const remotePreset = makeValidRemotePreset();
    const catalogJson = JSON.stringify([remotePreset]);
    const manifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.01.01',
      generatedAt: '2099-01-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(catalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith('presets-manifest.json')) {
        return new Response(JSON.stringify(manifest), {
          status: 200,
          headers: { etag: '"v2099"' }
        });
      }
      return new Response(catalogJson, { status: 200 });
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      fetchImpl: fetchMock
    });
    updater.initialize();

    const status = await updater.checkForUpdates();
    expect(status.source).toBe('cache-up-to-date');
    expect(status.activeVersion).toBe('2099.01.01');
    expect(status.lastError).toBeNull();
    expect(matchGamePresetByAppId('987654321')?.presetId).toBe('remote-test-game');
    expect(matchGamePresetByExecutable('RemoteTestGame.exe')?.name).toBe('Remote Test Game');

    // Verify atomic cache files exist and survive restart
    expect(fs.existsSync(path.join(cacheDir, 'presets-cache.json'))).toBe(true);
    expect(fs.existsSync(path.join(cacheDir, 'presets-cache-meta.json'))).toBe(true);

    resetActiveGamePresetCatalog();
    expect(matchGamePresetByAppId('987654321')).toBeUndefined();

    const restartedUpdater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      fetchImpl: fetchMock
    });
    const restoredStatus = restartedUpdater.initialize();
    expect(restoredStatus.source).toBe('cache-up-to-date');
    expect(restoredStatus.activeVersion).toBe('2099.01.01');
    expect(matchGamePresetByAppId('987654321')?.presetId).toBe('remote-test-game');
  });

  it('rejects corrupted SHA-256 hash and out-of-bounds entries, falling back to embedded catalog', async () => {
    const cacheDir = createTempDir();

    // Unit validation checks for out-of-bounds hardware values
    expect(validateRemotePresetEntry(makeValidRemotePreset({ speakerVolumePercent: 101 }))).toBeNull();
    expect(validateRemotePresetEntry(makeValidRemotePreset({ triggerEffectIntensityPercent: -1 }))).toBeNull();
    expect(validateRemotePresetEntry(makeValidRemotePreset({ leftStickRadialDeadzonePercent: 51 }))).toBeNull();
    expect(validateRemotePresetEntry({ ...makeValidRemotePreset(), pollingRateMode: '2000' })).toBeNull();
    expect(validateRemotePresetEntry({ ...makeValidRemotePreset(), hostPersonaMode: 'switch' })).toBeNull();

    const badHashCatalog = JSON.stringify([makeValidRemotePreset()]);
    const manifestBadHash = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.02.01',
      generatedAt: '2099-02-01T00:00:00.000Z',
      presetCount: 1,
      sha256: '0'.repeat(64),
      catalogUrl: 'presets-catalog.json'
    });

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith('presets-manifest.json')) {
        return new Response(JSON.stringify(manifestBadHash), { status: 200 });
      }
      return new Response(badHashCatalog, { status: 200 });
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      fetchImpl: fetchMock
    });
    updater.initialize();

    const status = await updater.checkForUpdates();
    expect(status.source).toBe('embedded');
    expect(status.activeVersion).toBe(EMBEDDED_CATALOG_VERSION);
    expect(status.lastError).toContain('SHA-256');
    expect(status.lastError).toContain('internet connection');
    expect(matchGamePresetByAppId('987654321')).toBeUndefined();
  });

  it('preserves user custom/modified profiles over remote updates (Level 1 priority)', async () => {
    const cacheDir = createTempDir();
    const remotePreset = makeValidRemotePreset({
      presetId: 'elden-ring',
      name: 'Elden Ring',
      steamAppId: '1245620',
      executables: ['eldenring.exe'],
      leftStickRadialDeadzonePercent: 8,
      hapticsGainPercent: 90
    });
    const catalogJson = JSON.stringify([remotePreset]);
    const manifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.03.01',
      generatedAt: '2099-03-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(catalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    const userCustomProfile: GameProfile = {
      id: 'game-elden-ring',
      presetId: 'elden-ring',
      name: 'Elden Ring (User Tuned)',
      steamAppId: '1245620',
      executableName: 'eldenring.exe',
      autoDetected: false,
      lightbarColor: '#ffffff',
      lightbarBrightnessPercent: 50,
      speakerVolumePercent: 0,
      quietMode: true,
      hapticsGainPercent: 145,
      triggerEffectIntensityPercent: 0,
      leftStickRadialDeadzonePercent: 2,
      rightStickRadialDeadzonePercent: 2,
      pollingRateMode: '1000',
      hostPersonaMode: 'dualsense'
    };

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      getUserProfiles: () => [userCustomProfile],
      fetchImpl: async (input) => {
        if (String(input).endsWith('presets-manifest.json')) {
          return new Response(JSON.stringify(manifest), { status: 200 });
        }
        return new Response(catalogJson, { status: 200 });
      }
    });
    updater.initialize();
    await updater.checkForUpdates();

    const active = matchGamePresetByAppId('1245620');
    expect(active?.name).toBe('Elden Ring (User Tuned)');
    expect(active?.hapticsGainPercent).toBe(145);
    expect(active?.leftStickRadialDeadzonePercent).toBe(2);
  });

  it('handles offline / timeout network errors gracefully without crashing', async () => {
    const cacheDir = createTempDir();
    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      timeoutMs: 25,
      fetchImpl: async (_input, init) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
    });
    updater.initialize();

    const status = await updater.checkForUpdates();
    expect(status.source).toBe('embedded');
    expect(status.activeVersion).toBe(EMBEDDED_CATALOG_VERSION);
    expect(status.presetCount).toBe(GAME_PRESET_CATALOG.length);
    expect(status.lastError).toContain('timed out');
    expect(status.checking).toBe(false);
  });

  it('auto-upgrades non-customized autoDetected profiles on catalog update while preserving linked exe and userCustomized profiles', async () => {
    const cacheDir = createTempDir();
    const newlyAddedRemote = makeValidRemotePreset({
      presetId: 'new-native-title',
      name: 'New Native Title',
      supportTier: 'native',
      steamAppId: '777888999',
      executables: ['NewNativeTitle.exe'],
      speakerVolumePercent: 85,
      quietMode: false,
      triggerEffectIntensityPercent: 100,
      leftStickRadialDeadzonePercent: 3,
      rightStickRadialDeadzonePercent: 3,
      hostPersonaMode: 'dualsense'
    });
    const catalogJson = JSON.stringify([newlyAddedRemote]);
    const manifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.04.01',
      generatedAt: '2099-04-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(catalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      fetchImpl: async (input) => {
        if (String(input).endsWith('presets-manifest.json')) {
          return new Response(JSON.stringify(manifest), { status: 200 });
        }
        return new Response(catalogJson, { status: 200 });
      }
    });
    updater.initialize();
    await updater.checkForUpdates();

    const genericAutoProfile: GameProfile = {
      id: 'game-777888999',
      name: 'New Native Title',
      presetId: null,
      supportTier: 'calibrated',
      steamAppId: '777888999',
      executableName: 'CustomLinked.exe',
      bannerPath: 'C:/banners/777888999.jpg',
      autoDetected: true,
      userCustomized: false,
      lightbarColor: '#3b82f6',
      lightbarBrightnessPercent: 80,
      speakerVolumePercent: 0,
      quietMode: true,
      hapticsGainPercent: 100,
      triggerEffectIntensityPercent: 0,
      leftStickRadialDeadzonePercent: 4,
      rightStickRadialDeadzonePercent: 4,
      pollingRateMode: '1000',
      hostPersonaMode: null
    };

    const customizedAutoProfile: GameProfile = {
      ...genericAutoProfile,
      id: 'game-custom-auto',
      userCustomized: true,
      leftStickRadialDeadzonePercent: 2,
      rightStickRadialDeadzonePercent: 2
    };

    const { profiles, upgradedCount, matches } = reconcileAutoDetectedProfiles([
      genericAutoProfile,
      customizedAutoProfile
    ]);

    expect(upgradedCount).toBe(1);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      rule: 'steam-app-id',
      matchedValue: '777888999',
      profileId: 'game-777888999',
      presetId: 'new-native-title',
      source: 'catalog-reconcile'
    });
    expect(profiles[0]?.presetId).toBe('new-native-title');
    expect(profiles[0]?.supportTier).toBe('native');
    expect(profiles[0]?.quietMode).toBe(false);
    expect(profiles[0]?.speakerVolumePercent).toBe(85);
    expect(profiles[0]?.triggerEffectIntensityPercent).toBe(100);
    expect(profiles[0]?.executableName).toBe('CustomLinked.exe');
    expect(profiles[0]?.bannerPath).toBe('C:/banners/777888999.jpg');

    // User-customized profile must remain untouched
    expect(profiles[1]?.presetId).toBeNull();
    expect(profiles[1]?.leftStickRadialDeadzonePercent).toBe(2);
    expect(profiles[1]?.quietMode).toBe(true);
  });

  it('verifies Ed25519 manifest signature before applying remote or local catalog updates', async () => {
    const cacheDir = createTempDir();
    const remotePreset = makeValidRemotePreset({
      presetId: 'signed-title',
      name: 'Signed Title',
      steamAppId: '555666777',
      executables: ['SignedTitle.exe']
    });
    const catalogJson = JSON.stringify([remotePreset]);
    const validManifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.05.01',
      generatedAt: '2099-05-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(catalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    expect(verifyManifestSignature(validManifest, TEST_PUBLIC_KEY_PEM)).toBe(true);
    expect(verifyManifestSignature({ ...validManifest, catalogVersion: '2099.05.02' }, TEST_PUBLIC_KEY_PEM)).toBe(false);

    // 1. Remote manifest without signature must be rejected before fetching catalog
    const unsignedFetch = vi.fn<typeof fetch>(async () => {
      const { signatureEd25519: _omit, ...unsigned } = validManifest;
      return new Response(JSON.stringify(unsigned), { status: 200 });
    });
    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      fetchImpl: unsignedFetch
    });
    updater.initialize();

    const rejectedRemote = await updater.checkForUpdates();
    expect(unsignedFetch).toHaveBeenCalledTimes(1);
    expect(rejectedRemote.lastError).toContain('Ed25519');
    expect(rejectedRemote.lastError).toContain('update the application');
    expect(rejectedRemote.source).toBe('embedded');

    // 2. Local update with tampered signature must be rejected
    const tamperedLocal = updater.applyLocalCatalogUpdate(
      JSON.stringify({ ...validManifest, signatureEd25519: Buffer.alloc(64, 1).toString('base64') }),
      catalogJson
    );
    expect(tamperedLocal.lastError).toContain('Ed25519');
    expect(tamperedLocal.lastError).toContain('update the application');
    expect(matchGamePresetByAppId('555666777')).toBeUndefined();

    // 3. Local update with valid Ed25519 + SHA-256 must succeed
    const acceptedLocal = updater.applyLocalCatalogUpdate(JSON.stringify(validManifest), catalogJson);
    expect(acceptedLocal.lastError).toBeNull();
    expect(acceptedLocal.activeVersion).toBe('2099.05.01');
    expect(matchGamePresetByAppId('555666777')?.presetId).toBe('signed-title');
  });

  it('atomically rolls back to last-known-good catalog on signature failure, invalid schema, incomplete archive, or cache corruption', () => {
    const cacheDir = createTempDir();
    const lkgPreset = makeValidRemotePreset({
      presetId: 'lkg-game',
      name: 'LKG Game',
      steamAppId: '111222333',
      executables: ['LkgGame.exe']
    });
    const lkgCatalogJson = JSON.stringify([lkgPreset]);
    const lkgManifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.06.01',
      generatedAt: '2099-06-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(lkgCatalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM
    });
    updater.initialize();

    // Establish last-known-good catalog (2099.06.01)
    const lkgStatus = updater.applyLocalCatalogUpdate(JSON.stringify(lkgManifest), lkgCatalogJson);
    expect(lkgStatus.activeVersion).toBe('2099.06.01');
    expect(lkgStatus.lastError).toBeNull();
    expect(fs.existsSync(path.join(cacheDir, 'presets-cache.lkg.json'))).toBe(true);

    // 1. Incomplete archive (presetCount=2, actual=1) must be rejected and keep LKG active
    const incompleteCatalogJson = JSON.stringify([makeValidRemotePreset({ presetId: 'new-game', steamAppId: '444555666' })]);
    const incompleteManifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.07.01',
      generatedAt: '2099-07-01T00:00:00.000Z',
      presetCount: 2,
      sha256: sha256(incompleteCatalogJson),
      catalogUrl: 'presets-catalog.json'
    });
    const incompleteResult = updater.applyLocalCatalogUpdate(JSON.stringify(incompleteManifest), incompleteCatalogJson);
    expect(incompleteResult.lastError).toContain('incomplete');
    expect(incompleteResult.activeVersion).toBe('2099.06.01');
    expect(matchGamePresetByAppId('111222333')?.presetId).toBe('lkg-game');

    // 2. Invalid schema must be rejected and keep LKG active
    const invalidSchemaCatalog = JSON.stringify([{ presetId: 'broken' }]);
    const invalidSchemaManifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.08.01',
      generatedAt: '2099-08-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(invalidSchemaCatalog),
      catalogUrl: 'presets-catalog.json'
    });
    const invalidSchemaResult = updater.applyLocalCatalogUpdate(JSON.stringify(invalidSchemaManifest), invalidSchemaCatalog);
    expect(invalidSchemaResult.lastError).toContain('no valid entries');
    expect(invalidSchemaResult.activeVersion).toBe('2099.06.01');

    // 3. Corrupt primary cache on disk -> restart must atomically roll back to LKG
    fs.writeFileSync(path.join(cacheDir, 'presets-cache.json'), '{corrupted', 'utf8');
    resetActiveGamePresetCatalog();

    const restarted = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM
    });
    const restored = restarted.initialize();
    expect(restored.source).toBe('cache-up-to-date');
    expect(restored.activeVersion).toBe('2099.06.01');
    expect(matchGamePresetByAppId('111222333')?.presetId).toBe('lkg-game');
    expect(fs.readFileSync(path.join(cacheDir, 'presets-cache.json'), 'utf8')).toBe(lkgCatalogJson);
  });

  it('pins the active profile during an active game session across hot catalog updates and reconciles after unpinning', async () => {
    const cacheDir = createTempDir();
    const coordinator = new ProfileSelectionCoordinator<GameProfile>();
    const activeSessionProfile: GameProfile = {
      id: 'game-777888999',
      name: 'Session Game',
      presetId: null,
      supportTier: 'calibrated',
      steamAppId: '777888999',
      executableName: 'SessionGame.exe',
      autoDetected: true,
      userCustomized: false,
      lightbarColor: '#3b82f6',
      lightbarBrightnessPercent: 80,
      speakerVolumePercent: 0,
      quietMode: true,
      hapticsGainPercent: 100,
      triggerEffectIntensityPercent: 0,
      leftStickRadialDeadzonePercent: 5,
      rightStickRadialDeadzonePercent: 5,
      pollingRateMode: '1000',
      hostPersonaMode: null
    };

    coordinator.setActiveAppliedProfile(activeSessionProfile.id);
    coordinator.pinActiveProfileForSession(activeSessionProfile.id);
    expect(coordinator.getState().catalogUpdatePinnedProfileId).toBe(activeSessionProfile.id);
    expect(coordinator.canAutoSwitchTo('other-game')).toBe(false);

    const updatedPreset = makeValidRemotePreset({
      presetId: 'session-game-native',
      name: 'Session Game',
      steamAppId: '777888999',
      executables: ['SessionGame.exe'],
      speakerVolumePercent: 90,
      quietMode: false,
      triggerEffectIntensityPercent: 100
    });
    const catalogJson = JSON.stringify([updatedPreset]);
    const manifest = signManifest({
      schemaVersion: 1,
      catalogVersion: '2099.09.01',
      generatedAt: '2099-09-01T00:00:00.000Z',
      presetCount: 1,
      sha256: sha256(catalogJson),
      catalogUrl: 'presets-catalog.json'
    });

    const updater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      publicKeyPem: TEST_PUBLIC_KEY_PEM,
      getUserProfiles: () => [activeSessionProfile],
      getPinnedActiveProfileId: () => coordinator.getState().catalogUpdatePinnedProfileId,
      onDeferredCatalogReload: () => coordinator.markPendingCatalogReload()
    });
    updater.initialize();

    // Hot update arrives while session profile is pinned
    const updateStatus = updater.applyLocalCatalogUpdate(JSON.stringify(manifest), catalogJson);
    expect(updateStatus.lastError).toBeNull();
    expect(coordinator.getState().pendingCatalogReload).toBe(true);

    // Pinned profile must NOT be upgraded mid-session
    const duringSession = reconcileAutoDetectedProfiles([activeSessionProfile], {
      pinnedProfileId: coordinator.getState().catalogUpdatePinnedProfileId
    });
    expect(duringSession.upgradedCount).toBe(0);
    expect(duringSession.profiles[0]?.quietMode).toBe(true);

    // Session ends -> unpin and reconcile deferred update
    const { hadPendingCatalogReload } = coordinator.unpinActiveProfileForSession();
    expect(hadPendingCatalogReload).toBe(true);
    expect(coordinator.getState().catalogUpdatePinnedProfileId).toBeNull();

    const afterSession = reconcileAutoDetectedProfiles([activeSessionProfile], {
      pinnedProfileId: coordinator.getState().catalogUpdatePinnedProfileId
    });
    expect(afterSession.upgradedCount).toBe(1);
    expect(afterSession.profiles[0]?.presetId).toBe('session-game-native');
    expect(afterSession.profiles[0]?.quietMode).toBe(false);
  });

  it('normalizes HTTP, network, and invalid manifest errors into actionable user messages', async () => {
    const cacheDir = createTempDir();

    const httpUpdater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      fetchImpl: async () => new Response('Service Unavailable', { status: 503 })
    });
    httpUpdater.initialize();
    const httpStatus = await httpUpdater.checkForUpdates();
    expect(httpStatus.lastError).toBe(
      'Could not download the preset catalog (HTTP 503). Check your internet connection and try again.'
    );

    const networkUpdater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      }
    });
    networkUpdater.initialize();
    const networkStatus = await networkUpdater.checkForUpdates();
    expect(networkStatus.lastError).toBe(
      'Could not download the preset catalog. Check your internet connection and try again.'
    );

    const badJsonUpdater = new PresetCatalogUpdater({
      cacheDir,
      manifestUrl: 'https://example.com/presets-manifest.json',
      fetchImpl: async () => new Response('{not-json', { status: 200 })
    });
    badJsonUpdater.initialize();
    const badJsonStatus = await badJsonUpdater.checkForUpdates();
    expect(badJsonStatus.lastError).toBe(
      'The remote preset catalog manifest is invalid. Please update the application or try again later.'
    );
  });
});
