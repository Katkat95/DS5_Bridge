import { describe, expect, it } from 'vitest';
import {
  parseEpicManifestItem,
  parseGogGameInfo,
  resolveLauncherGame
} from './launcher-game-resolver';

describe('launcher-game-resolver', () => {
  it('filters out launcher and helper processes across all ecosystems', () => {
    const launchers = [
      { executableName: 'steamwebhelper.exe', expected: 'steam' },
      { executableName: 'EpicGamesLauncher.exe', expected: 'epic' },
      { executableName: 'Battle.net.exe', expected: 'battlenet' },
      { executableName: 'EADesktop.exe', expected: 'ea' },
      { executableName: 'RiotClientServices.exe', expected: 'riot' },
      { executableName: 'HYP.exe', expected: 'hoyoverse' },
      { executableName: 'launcher.exe', processPath: 'C:\\Program Files\\HoYoPlay\\launcher.exe', expected: 'hoyoverse' },
      { executableName: 'GalaxyClient.exe', expected: 'gog' },
      { executableName: 'recomplauncher.exe', expected: 'recomplauncher' }
    ];

    for (const item of launchers) {
      const res = resolveLauncherGame(item);
      expect(res.isLauncherProcess).toBe(true);
      expect(res.launcher).toBe(item.expected);
      expect(res.criteria).toContain('launcher-process-filtered');
    }
  });

  it('resolves Steam game via ACF manifest and SteamAppId with high confidence', () => {
    const res = resolveLauncherGame({
      executableName: 'eldenring.exe',
      processPath: 'D:\\SteamLibrary\\steamapps\\common\\ELDEN RING\\Game\\eldenring.exe',
      steamAcf: { appId: '1245620', name: 'ELDEN RING', installDir: 'ELDEN RING' }
    });

    expect(res.isLauncherProcess).toBe(false);
    expect(res.launcher).toBe('steam');
    expect(res.resolvedAppId).toBe('1245620');
    expect(res.resolvedTitle).toBe('ELDEN RING');
    expect(res.confidence).toBe('high');
    expect(res.criteria).toContain('steam-acf');
    expect(res.criteria).toContain('install-path');
  });

  it('resolves Epic Games and GOG manifests and Riot/HoYoverse real games', () => {
    const epicManifest = parseEpicManifestItem(
      JSON.stringify({
        AppName: 'Sugar',
        DisplayName: 'Rocket League',
        LaunchExecutable: 'Binaries/Win64/RocketLeague.exe',
        InstallLocation: 'C:\\Program Files\\Epic Games\\rocketleague'
      })
    );
    expect(epicManifest).not.toBeNull();

    const epicRes = resolveLauncherGame({
      executableName: 'RocketLeague.exe',
      processPath: 'C:\\Program Files\\Epic Games\\rocketleague\\Binaries\\Win64\\RocketLeague.exe',
      epicManifest
    });
    expect(epicRes.isLauncherProcess).toBe(false);
    expect(epicRes.launcher).toBe('epic');
    expect(epicRes.resolvedTitle).toBe('Rocket League');
    expect(epicRes.confidence).toBe('high');

    const gogManifest = parseGogGameInfo(
      JSON.stringify({
        gameId: '1207658924',
        name: 'The Witcher 3: Wild Hunt',
        playTasks: [{ isPrimary: true, path: 'bin/x64/witcher3.exe' }]
      })
    );
    expect(gogManifest).not.toBeNull();

    const gogRes = resolveLauncherGame({
      executableName: 'witcher3.exe',
      processPath: 'C:\\GOG Games\\The Witcher 3\\bin\\x64\\witcher3.exe',
      gogManifest
    });
    expect(gogRes.isLauncherProcess).toBe(false);
    expect(gogRes.launcher).toBe('gog');
    expect(gogRes.resolvedAppId).toBe('1207658924');
    expect(gogRes.confidence).toBe('high');

    const riotRes = resolveLauncherGame({
      executableName: 'VALORANT-Win64-Shipping.exe',
      processPath: 'C:\\Riot Games\\VALORANT\\live\\ShooterGame\\Binaries\\Win64\\VALORANT-Win64-Shipping.exe',
      commandLine: '--launch-product=valorant --launch-patchline=live'
    });
    expect(riotRes.isLauncherProcess).toBe(false);
    expect(riotRes.launcher).toBe('riot');
    expect(riotRes.resolvedAppId).toBe('valorant');
    expect(riotRes.confidence).toBe('high');

    const hoyoRes = resolveLauncherGame({
      executableName: 'GenshinImpact.exe',
      processPath: 'C:\\Program Files\\HoYoPlay\\games\\Genshin Impact game\\GenshinImpact.exe',
      windowTitle: 'Genshin Impact'
    });
    expect(hoyoRes.isLauncherProcess).toBe(false);
    expect(hoyoRes.launcher).toBe('hoyoverse');
    expect(hoyoRes.resolvedTitle).toBe('Genshin Impact');
    expect(hoyoRes.confidence).toBe('medium');
  });
});
