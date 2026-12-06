import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GAME_PRESET_CATALOG,
  GAME_PROFILE_TEMPLATES,
  createGameProfileFromPreset,
  matchGamePresetByAppId,
  matchGamePresetByExecutable,
  matchGamePresetById
} from '../shared/game-presets';
import {
  detectNewUserExecutable,
  ensureGameBanner,
  isExcludedAutoDetectedProfile,
  parseSteamAppManifestAcf,
  parseSteamLibraryFoldersVdf,
  parseTasklistCsv,
  readBannerAsDataUrl,
  scanDrivesForGames,
  scanInstalledSteamGames
} from './game-library-scanner';
import { SettingsStore } from './settings-store';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-game-scanner-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('game-presets', () => {
  it('includes 2000+ major games across categories and 6 generic templates', () => {
    expect(GAME_PRESET_CATALOG.length).toBeGreaterThanOrEqual(2000);
    expect(GAME_PROFILE_TEMPLATES).toHaveLength(6);
    expect(matchGamePresetByAppId('3321460')?.name).toBe('Crimson Desert');
    expect(matchGamePresetByExecutable('CrimsonDesert-Win64-Shipping.exe')?.presetId).toBe('crimson-desert');
    expect(matchGamePresetByExecutable('ffxiv_dx11.exe')?.steamAppId).toBe('39210');
    expect(matchGamePresetByExecutable('RDR2.exe')?.steamAppId).toBe('1174180');
    expect(matchGamePresetByExecutable('eldenring.exe')?.steamAppId).toBe('1245620');
    expect(matchGamePresetByExecutable('Cyberpunk2077.exe')?.steamAppId).toBe('1091500');
    expect(matchGamePresetByExecutable('helldivers2.exe')?.steamAppId).toBe('553850');
    expect(matchGamePresetByExecutable('ForzaHorizon5.exe')?.steamAppId).toBe('1551360');

    const calibratedPreset = matchGamePresetById('elden-ring')!;
    const calibratedProfile = createGameProfileFromPreset(calibratedPreset, { autoDetected: true });
    expect(calibratedProfile.autoDetected).toBe(true);
    expect(calibratedProfile.hostPersonaMode).toBeNull();
    expect(calibratedProfile.supportTier).toBe('calibrated');
    expect(calibratedProfile.quietMode).toBe(true);
    expect(calibratedProfile.speakerVolumePercent).toBe(0);
    expect(calibratedProfile.triggerEffectIntensityPercent).toBe(0);
    expect(calibratedProfile.executableName).toBe('eldenring.exe');

    const nativePreset = matchGamePresetById('crimson-desert')!;
    const nativeProfile = createGameProfileFromPreset(nativePreset, { autoDetected: true });
    expect(nativeProfile.autoDetected).toBe(true);
    expect(nativeProfile.hostPersonaMode).toBe('dualsense');
    expect(nativeProfile.supportTier).toBe('native');
    expect(nativeProfile.quietMode).toBe(false);
    expect(nativeProfile.speakerVolumePercent).toBe(85);
    expect(nativeProfile.triggerEffectIntensityPercent).toBe(100);
    expect(nativeProfile.executableName).toBe('CrimsonDesert.exe');
    expect(nativeProfile.executableAliases).toContain('CrimsonDesert-Win64-Shipping.exe');
  });
});

describe('game-library-scanner', () => {
  it('parses Steam libraryfolders.vdf and appmanifest_*.acf', () => {
    const vdf = `
      "libraryfolders"
      {
        "0" { "path" "C:\\\\Program Files (x86)\\\\Steam" }
        "1" { "path" "D:\\\\SteamLibrary" }
      }
    `;
    expect(parseSteamLibraryFoldersVdf(vdf)).toEqual([
      'C:\\Program Files (x86)\\Steam',
      'D:\\SteamLibrary'
    ]);

    const acf = `
      "AppState"
      {
        "appid" "3321460"
        "name" "Crimson Desert"
        "installdir" "Crimson Desert"
      }
    `;
    expect(parseSteamAppManifestAcf(acf)).toEqual({
      appId: '3321460',
      name: 'Crimson Desert',
      installDir: 'Crimson Desert'
    });
  });

  it('scans local Steam libraries and matches both catalog and non-catalog games while skipping redistributables', () => {
    const steamRoot = createTempDir();
    const secondLib = createTempDir();
    fs.mkdirSync(path.join(steamRoot, 'steamapps'), { recursive: true });
    fs.mkdirSync(path.join(secondLib, 'steamapps', 'common', 'HomebrewGame'), { recursive: true });

    fs.writeFileSync(
      path.join(steamRoot, 'steamapps', 'libraryfolders.vdf'),
      `"libraryfolders" { "0" { "path" "${steamRoot.replace(/\\/g, '\\\\')}" } "1" { "path" "${secondLib.replace(/\\/g, '\\\\')}" } }`,
      'utf8'
    );
    fs.writeFileSync(
      path.join(secondLib, 'steamapps', 'appmanifest_2358720.acf'),
      `"AppState" { "appid" "2358720" "name" "Black Myth: Wukong" "installdir" "BlackMythWukong" }`,
      'utf8'
    );
    fs.writeFileSync(
      path.join(secondLib, 'steamapps', 'appmanifest_999999999.acf'),
      `"AppState" { "appid" "999999999" "name" "Unlisted Homebrew Game" "installdir" "HomebrewGame" }`,
      'utf8'
    );
    fs.writeFileSync(
      path.join(secondLib, 'steamapps', 'common', 'HomebrewGame', 'homebrew_game.exe'),
      'exe'
    );
    fs.writeFileSync(
      path.join(secondLib, 'steamapps', 'appmanifest_228980.acf'),
      `"AppState" { "appid" "228980" "name" "Steamworks Common Redistributables" "installdir" "Steamworks Shared" }`,
      'utf8'
    );

    const detected = scanInstalledSteamGames([steamRoot]);
    expect(detected).toHaveLength(2);
    expect(detected.find((d) => d.manifest.appId === '2358720')?.preset?.presetId).toBe('black-myth-wukong');
    const homebrew = detected.find((d) => d.manifest.appId === '999999999');
    expect(homebrew?.preset).toBeNull();
    expect(homebrew?.primaryExecutable).toBe('homebrew_game.exe');
  });

  it('resolves banners from Steam local cache before falling back to CDN download', async () => {
    const steamRoot = createTempDir();
    const bannerDir = path.join(createTempDir(), 'game-banners');
    const cacheDir = path.join(steamRoot, 'appcache', 'librarycache');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, '3321460_header.jpg'), Buffer.from('local-jpg'));

    const fetchSpy = vi.fn();
    const localResult = await ensureGameBanner('3321460', bannerDir, {
      steamRoots: [steamRoot],
      fetchImpl: fetchSpy as unknown as typeof fetch
    });
    expect(localResult).toBe(path.join(bannerDir, '3321460.jpg'));
    expect(fetchSpy).not.toHaveBeenCalled();

    const cdnFetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => Buffer.from('cdn-jpg')
    }));
    const cdnResult = await ensureGameBanner('2909400', bannerDir, {
      steamRoots: [steamRoot],
      fetchImpl: cdnFetch as unknown as typeof fetch
    });
    expect(cdnResult).toBe(path.join(bannerDir, '2909400.jpg'));
    expect(cdnFetch).toHaveBeenCalledOnce();
    expect(fs.readFileSync(cdnResult!, 'utf8')).toBe('cdn-jpg');
  });

  it('parses tasklist CSV and detects newly launched user executables', () => {
    const csv = [
      '"System Idle Process","0","Services","0","8 K"',
      '"svchost.exe","912","Services","0","12 000 K"',
      '"CrimsonDesert.exe","1234","Console","1","2 400 000 K"'
    ].join('\n');
    const running = parseTasklistCsv(csv);
    expect(running.has('crimsondesert.exe')).toBe(true);

    const baseline = new Set(['svchost.exe', 'explorer.exe']);
    expect(detectNewUserExecutable(baseline, running)).toBe('crimsondesert.exe');
  });

  it('persists and normalizes gameProfiles across SettingsStore restarts and restoreDefaults', () => {
    const userDataPath = createTempDir();
    const store = new SettingsStore(userDataPath);
    const profile = createGameProfileFromPreset(matchGamePresetById('crimson-desert')!, { autoDetected: true });

    const updated = store.update({
      gameProfiles: [profile],
      activeGameProfileId: profile.id,
      gameInitialScanDone: true
    });
    expect(updated.gameProfiles).toHaveLength(1);
    expect(updated.activeGameProfileId).toBe(profile.id);

    const reloaded = new SettingsStore(userDataPath).get();
    expect(reloaded.gameProfiles[0]?.name).toBe('Crimson Desert');
    expect(reloaded.gameProfiles[0]?.supportTier).toBe('native');

    const restored = store.restoreDefaults();
    expect(restored.gameProfiles).toHaveLength(1);
    expect(restored.gameInitialScanDone).toBe(true);
  });

  it('scans multiple drives asynchronously, excludes system/dev directories, and matches catalog + user profiles', async () => {
    const driveC = createTempDir();
    const driveD = createTempDir();

    // Excluded directories on C: should be skipped even if they contain matching .exe names.
    fs.mkdirSync(path.join(driveC, 'Windows', 'System32'), { recursive: true });
    fs.writeFileSync(path.join(driveC, 'Windows', 'System32', 'CrimsonDesert.exe'), '');
    fs.mkdirSync(path.join(driveC, 'node_modules', 'pkg'), { recursive: true });
    fs.writeFileSync(path.join(driveC, 'node_modules', 'pkg', 'RDR2.exe'), '');

    // Common game directory on D: should match catalog preset & user profile.
    fs.mkdirSync(path.join(driveD, 'Games', 'Crimson Desert', 'Binaries', 'Win64'), { recursive: true });
    fs.writeFileSync(
      path.join(driveD, 'Games', 'Crimson Desert', 'Binaries', 'Win64', 'CrimsonDesert-Win64-Shipping.exe'),
      ''
    );

    fs.mkdirSync(path.join(driveD, 'Jeux', 'MyCustomRPG'), { recursive: true });
    fs.writeFileSync(path.join(driveD, 'Jeux', 'MyCustomRPG', 'MyCustomRPG.exe'), '');

    fs.mkdirSync(path.join(driveD, 'Games', 'IndieQuest'), { recursive: true });
    fs.writeFileSync(path.join(driveD, 'Games', 'IndieQuest', 'unins000.exe'), '');
    fs.writeFileSync(path.join(driveD, 'Games', 'IndieQuest', 'IndieQuest.exe'), '');

    const result = await scanDrivesForGames({
      drives: [driveC, driveD],
      targetProfiles: [
        {
          id: 'custom-rpg-1',
          name: 'MyCustomRPG',
          executableName: null,
          steamAppId: null,
          presetId: null
        }
      ],
      maxDepth: 4,
      timeoutMs: 5000
    });

    expect(result.scannedDrives).toEqual([driveC, driveD]);
    expect(result.timedOut).toBe(false);
    expect(result.matches.some((m) => m.executableName === 'RDR2.exe')).toBe(false);
    expect(
      result.matches.some(
        (m) => m.executableName === 'CrimsonDesert-Win64-Shipping.exe' && m.preset?.presetId === 'crimson-desert'
      )
    ).toBe(true);
    expect(
      result.matches.some(
        (m) => m.executableName === 'MyCustomRPG.exe' && m.matchedProfileId === 'custom-rpg-1'
      )
    ).toBe(true);
    expect(
      result.matches.some(
        (m) => m.executableName === 'IndieQuest.exe' && m.discoveredGameName === 'IndieQuest'
      )
    ).toBe(true);
    expect(result.matches.some((m) => m.executableName === 'unins000.exe')).toBe(false);
  });

  it('excludes game engines (UE_5.9), dev tools, and launchers while preserving manual profiles', async () => {
    const driveE = createTempDir();

    // Unreal Engine 5.9 + BootstrapPackagedGame + EpicOnlineServicesInstallHelper
    fs.mkdirSync(path.join(driveE, 'Games', 'UE_5.9', 'Engine', 'Binaries', 'Win64'), { recursive: true });
    fs.writeFileSync(
      path.join(driveE, 'Games', 'UE_5.9', 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe'),
      ''
    );
    fs.writeFileSync(
      path.join(driveE, 'Games', 'UE_5.9', 'BootstrapPackagedGame-Win64-Shipping.exe'),
      ''
    );

    // Storefront launchers & helpers inside Games/
    fs.mkdirSync(path.join(driveE, 'Games', 'Epic Games Launcher'), { recursive: true });
    fs.writeFileSync(path.join(driveE, 'Games', 'Epic Games Launcher', 'EpicGamesLauncher.exe'), '');
    fs.writeFileSync(
      path.join(driveE, 'Games', 'Epic Games Launcher', 'EpicOnlineServicesInstallHelper.exe'),
      ''
    );

    fs.mkdirSync(path.join(driveE, 'Games', 'Godot'), { recursive: true });
    fs.writeFileSync(path.join(driveE, 'Games', 'Godot', 'Godot_v4.3-stable_win64.exe'), '');

    fs.mkdirSync(path.join(driveE, 'Games', 'Launcher'), { recursive: true });
    fs.writeFileSync(path.join(driveE, 'Games', 'Launcher', 'EpicGamesUpdater.exe'), '');
    fs.writeFileSync(path.join(driveE, 'Games', 'Launcher', 'GameOverlayHelper.exe'), '');

    // Real game alongside them
    fs.mkdirSync(path.join(driveE, 'Games', 'ClairObscur'), { recursive: true });
    fs.writeFileSync(path.join(driveE, 'Games', 'ClairObscur', 'ClairObscur.exe'), '');

    const result = await scanDrivesForGames({
      drives: [driveE],
      maxDepth: 5,
      timeoutMs: 5000
    });

    const exes = result.matches.map((m) => m.executableName);
    expect(exes).toContain('ClairObscur.exe');
    expect(exes).not.toContain('UnrealEditor.exe');
    expect(exes).not.toContain('BootstrapPackagedGame-Win64-Shipping.exe');
    expect(exes).not.toContain('EpicGamesLauncher.exe');
    expect(exes).not.toContain('EpicGamesUpdater.exe');
    expect(exes).not.toContain('GameOverlayHelper.exe');
    expect(exes).not.toContain('EpicOnlineServicesInstallHelper.exe');
    expect(exes).not.toContain('Godot_v4.3-stable_win64.exe');

    // Auto-detected parasitic profiles are flagged for cleanup; manual ones are preserved.
    expect(
      isExcludedAutoDetectedProfile({
        name: 'Launcher',
        executableName: 'EpicGamesUpdater.exe',
        steamAppId: null,
        autoDetected: true
      })
    ).toBe(true);
    expect(
      isExcludedAutoDetectedProfile({
        name: 'UE_5.9',
        executableName: 'BootstrapPackagedGame-Win64-Shipping.exe',
        steamAppId: null,
        autoDetected: true
      })
    ).toBe(true);
    expect(
      isExcludedAutoDetectedProfile({
        name: 'Epic Games Launcher',
        executableName: 'EpicGamesLauncher.exe',
        steamAppId: null,
        autoDetected: true
      })
    ).toBe(true);
    expect(
      isExcludedAutoDetectedProfile({
        name: 'RetroArch',
        executableName: 'RetroArch.exe',
        steamAppId: null,
        autoDetected: false
      })
    ).toBe(false);
  });

  it('restricts readBannerAsDataUrl and SettingsStore bannerPath to game-banners with allowed extensions', () => {
    const userData = createTempDir();
    const bannerDir = path.join(userData, 'game-banners');
    const siblingDir = path.join(userData, 'game-banners-evil');
    fs.mkdirSync(bannerDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });

    const validBanner = path.join(bannerDir, '12345.png');
    const invalidExt = path.join(bannerDir, 'notes.txt');
    const outsideBanner = path.join(userData, 'secret.png');
    const prefixEscapeBanner = path.join(siblingDir, 'escape.png');
    fs.writeFileSync(validBanner, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    fs.writeFileSync(invalidExt, 'not-an-image');
    fs.writeFileSync(outsideBanner, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    fs.writeFileSync(prefixEscapeBanner, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    expect(readBannerAsDataUrl(validBanner, bannerDir)).toMatch(/^data:image\/png;base64,/);
    expect(readBannerAsDataUrl(invalidExt, bannerDir)).toBeNull();
    expect(readBannerAsDataUrl(outsideBanner, bannerDir)).toBeNull();
    expect(readBannerAsDataUrl(prefixEscapeBanner, bannerDir)).toBeNull();
    expect(readBannerAsDataUrl(path.join(bannerDir, '..', 'secret.png'), bannerDir)).toBeNull();

    const store = new SettingsStore(userData);
    const baseProfile = createGameProfileFromPreset(GAME_PRESET_CATALOG[0]!);
    const updated = store.update({
      gameProfiles: [
        { ...baseProfile, id: 'valid-banner', bannerPath: validBanner },
        { ...baseProfile, id: 'escaped-banner', bannerPath: outsideBanner },
        { ...baseProfile, id: 'bad-ext', bannerPath: invalidExt }
      ]
    });
    expect(updated.gameProfiles[0]?.bannerPath).toBe(path.resolve(validBanner));
    expect(updated.gameProfiles[1]?.bannerPath).toBeNull();
    expect(updated.gameProfiles[2]?.bannerPath).toBeNull();
  });

  it('filters helper/updater executables in detectNewUserExecutable and fuzzy drive profile matching', async () => {
    const baseline = new Set(['svchost.exe']);
    const withHelpersOnly = new Set([
      'svchost.exe',
      'epicgameslauncher.exe',
      'unitycrashhandler64.exe',
      'mygameupdater.exe'
    ]);
    expect(detectNewUserExecutable(baseline, withHelpersOnly)).toBeNull();

    const withRealGame = new Set([...withHelpersOnly, 'realgame.exe']);
    expect(detectNewUserExecutable(baseline, withRealGame)).toBe('realgame.exe');

    const drive = createTempDir();
    fs.mkdirSync(path.join(drive, 'Games', 'AlphaQuest'), { recursive: true });
    fs.writeFileSync(path.join(drive, 'Games', 'AlphaQuest', 'AlphaQuestUpdater.exe'), '');

    const result = await scanDrivesForGames({
      drives: [drive],
      maxDepth: 4,
      timeoutMs: 5000,
      targetProfiles: [{
        id: 'alpha-quest',
        name: 'Alpha Quest',
        executableName: null,
        steamAppId: null,
        presetId: null
      }]
    });
    expect(result.matches.some((m) => m.executableName === 'AlphaQuestUpdater.exe')).toBe(false);
  });
});
