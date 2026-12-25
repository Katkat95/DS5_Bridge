/**
 * Extended multi-criteria launcher resolution (Steam AppID/ACF, Epic Games,
 * Battle.net, EA App, Riot Client, HoYoverse, GOG) to distinguish real game
 * processes from their launcher/helper processes.
 */

export type LauncherEcosystem =
  | 'steam'
  | 'epic'
  | 'battlenet'
  | 'ea'
  | 'riot'
  | 'hoyoverse'
  | 'gog'
  | 'recomplauncher';

export type LauncherMatchCriterion =
  | 'launcher-process-filtered'
  | 'steam-acf'
  | 'steam-appid-arg'
  | 'epic-manifest'
  | 'gog-manifest'
  | 'install-path'
  | 'command-line'
  | 'executable'
  | 'window-title';

export interface SteamAcfManifest {
  appId: string;
  name: string;
  installDir: string;
}

export interface EpicItemManifest {
  appName: string;
  displayName: string;
  launchExecutable: string;
  installLocation: string;
}

export interface GogGameInfoManifest {
  gameId: string;
  gameName: string;
  launchExecutable: string | null;
}

export interface LauncherResolutionInput {
  executableName?: string | null;
  processPath?: string | null;
  windowTitle?: string | null;
  commandLine?: string | null;
  steamAppId?: string | null;
  steamAcf?: SteamAcfManifest | null;
  epicManifest?: EpicItemManifest | null;
  gogManifest?: GogGameInfoManifest | null;
}

export interface LauncherResolutionResult {
  isLauncherProcess: boolean;
  launcher: LauncherEcosystem | null;
  resolvedAppId: string | null;
  resolvedTitle: string | null;
  resolvedExecutable: string | null;
  confidence: 'high' | 'medium' | 'low';
  criteria: LauncherMatchCriterion[];
}

const LAUNCHER_EXECUTABLES: ReadonlyArray<{ exe: string; launcher: LauncherEcosystem }> = [
  // Steam
  { exe: 'steam.exe', launcher: 'steam' },
  { exe: 'steamwebhelper.exe', launcher: 'steam' },
  { exe: 'steamservice.exe', launcher: 'steam' },
  { exe: 'gameoverlayui.exe', launcher: 'steam' },
  // Epic Games
  { exe: 'epicgameslauncher.exe', launcher: 'epic' },
  { exe: 'epicgamesupdater.exe', launcher: 'epic' },
  { exe: 'epiconlineservices.exe', launcher: 'epic' },
  { exe: 'epiconlineservicesinstallhelper.exe', launcher: 'epic' },
  { exe: 'epicwebhelper.exe', launcher: 'epic' },
  // Battle.net
  { exe: 'battle.net.exe', launcher: 'battlenet' },
  { exe: 'blizzardbrowser.exe', launcher: 'battlenet' },
  // EA App / Origin
  { exe: 'eadesktop.exe', launcher: 'ea' },
  { exe: 'eabackgroundservice.exe', launcher: 'ea' },
  { exe: 'ealocalhostsvc.exe', launcher: 'ea' },
  { exe: 'eaapp.exe', launcher: 'ea' },
  { exe: 'origin.exe', launcher: 'ea' },
  { exe: 'originwebhelperservice.exe', launcher: 'ea' },
  { exe: 'igoproxy64.exe', launcher: 'ea' },
  // Riot Client
  { exe: 'riotclientservices.exe', launcher: 'riot' },
  { exe: 'riotclientux.exe', launcher: 'riot' },
  { exe: 'riotclientuxrender.exe', launcher: 'riot' },
  { exe: 'riotclientcrashhandler.exe', launcher: 'riot' },
  // HoYoverse
  { exe: 'hyp.exe', launcher: 'hoyoverse' },
  { exe: 'hoyolab.exe', launcher: 'hoyoverse' },
  { exe: 'zfgamebrowser.exe', launcher: 'hoyoverse' },
  // GOG Galaxy
  { exe: 'galaxyclient.exe', launcher: 'gog' },
  { exe: 'galaxyclientservice.exe', launcher: 'gog' },
  { exe: 'galaxyclienthelper.exe', launcher: 'gog' },
  { exe: 'gog_galaxy_2.0.exe', launcher: 'gog' },
  // RecompLauncher
  { exe: 'recomplauncher.exe', launcher: 'recomplauncher' }
];

const LAUNCHER_EXE_MAP = new Map<string, LauncherEcosystem>(
  LAUNCHER_EXECUTABLES.map((entry) => [entry.exe, entry.launcher])
);

const LAUNCHER_WINDOW_TITLES: ReadonlyArray<{ pattern: RegExp; launcher: LauncherEcosystem }> = [
  { pattern: /^steam$/i, launcher: 'steam' },
  { pattern: /^epic\s*games\s*launcher$/i, launcher: 'epic' },
  { pattern: /^battle\.net$/i, launcher: 'battlenet' },
  { pattern: /^ea(\s*app|\s*desktop)?$/i, launcher: 'ea' },
  { pattern: /^riot\s*client(\s*main)?$/i, launcher: 'riot' },
  { pattern: /^recomp\s*launcher$/i, launcher: 'recomplauncher' },
  { pattern: /^hoyoplay$/i, launcher: 'hoyoverse' },
  { pattern: /^gog\s*galaxy$/i, launcher: 'gog' }
];

const PATH_ECOSYSTEM_PATTERNS: ReadonlyArray<{ pattern: RegExp; launcher: LauncherEcosystem }> = [
  { pattern: /[\\/](?:steamapps|steam)[\\/]/i, launcher: 'steam' },
  { pattern: /[\\/]epic\s*games[\\/]/i, launcher: 'epic' },
  { pattern: /[\\/]battle\.net[\\/]/i, launcher: 'battlenet' },
  { pattern: /[\\/](?:ea\s*games|ea\s*desktop|electronic\s*arts)[\\/]/i, launcher: 'ea' },
  { pattern: /[\\/]riot\s*games[\\/]/i, launcher: 'riot' },
  { pattern: /[\\/](?:hoyoplay|hoyoverse|mihoyo|genshin\s*impact|honkai|zenless)[\\/]/i, launcher: 'hoyoverse' },
  { pattern: /[\\/]gog\s*(?:galaxy|games)[\\/]/i, launcher: 'gog' }
];

export function detectLauncherEcosystemFromPath(processPath: string | null | undefined): LauncherEcosystem | null {
  if (!processPath) return null;
  for (const { pattern, launcher } of PATH_ECOSYSTEM_PATTERNS) {
    if (pattern.test(processPath)) {
      return launcher;
    }
  }
  return null;
}

export function identifyLauncherProcess(
  executableName: string | null | undefined,
  processPath?: string | null,
  windowTitle?: string | null
): { isLauncher: boolean; launcher: LauncherEcosystem | null } {
  const exe = executableName?.trim().toLowerCase() ?? '';
  if (exe && LAUNCHER_EXE_MAP.has(exe)) {
    return { isLauncher: true, launcher: LAUNCHER_EXE_MAP.get(exe)! };
  }

  const pathLauncher = detectLauncherEcosystemFromPath(processPath);

  // Generic launcher.exe / agent.exe only count as launcher if located inside a known launcher path
  if (exe === 'launcher.exe' || exe === 'agent.exe') {
    if (pathLauncher !== null) {
      return { isLauncher: true, launcher: pathLauncher };
    }
  }

  const title = windowTitle?.trim() ?? '';
  if (title) {
    for (const { pattern, launcher } of LAUNCHER_WINDOW_TITLES) {
      if (pattern.test(title)) {
        return { isLauncher: true, launcher };
      }
    }
  }

  return { isLauncher: false, launcher: pathLauncher };
}

export function extractSteamAppId(
  steamAppId?: string | null,
  commandLine?: string | null,
  steamAcf?: SteamAcfManifest | null
): string | null {
  if (steamAppId && /^\d+$/.test(steamAppId.trim())) {
    return steamAppId.trim();
  }
  if (steamAcf?.appId && /^\d+$/.test(steamAcf.appId.trim())) {
    return steamAcf.appId.trim();
  }
  if (commandLine) {
    const match = /(?:steamappid|applaunchid|-app)\s*[=:]?\s*(\d+)/i.exec(commandLine);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function parseEpicManifestItem(jsonContent: string): EpicItemManifest | null {
  try {
    const parsed = JSON.parse(jsonContent) as Record<string, unknown>;
    const appName = typeof parsed.AppName === 'string' ? parsed.AppName.trim() : '';
    const displayName = typeof parsed.DisplayName === 'string' ? parsed.DisplayName.trim() : '';
    const launchExecutable = typeof parsed.LaunchExecutable === 'string' ? parsed.LaunchExecutable.trim() : '';
    const installLocation = typeof parsed.InstallLocation === 'string' ? parsed.InstallLocation.trim() : '';
    if (!appName && !displayName) return null;
    return { appName, displayName: displayName || appName, launchExecutable, installLocation };
  } catch {
    return null;
  }
}

export function parseGogGameInfo(jsonContent: string): GogGameInfoManifest | null {
  try {
    const parsed = JSON.parse(jsonContent) as Record<string, unknown>;
    const gameId = typeof parsed.gameId === 'string' ? parsed.gameId.trim() : '';
    const gameName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    if (!gameId && !gameName) return null;

    let launchExecutable: string | null = null;
    if (Array.isArray(parsed.playTasks)) {
      for (const task of parsed.playTasks) {
        if (task && typeof task === 'object') {
          const rec = task as Record<string, unknown>;
          if (rec.isPrimary === true && typeof rec.path === 'string' && rec.path.trim()) {
            launchExecutable = rec.path.trim();
            break;
          }
        }
      }
    }

    return { gameId, gameName: gameName || `GOG ${gameId}`, launchExecutable };
  } catch {
    return null;
  }
}

export function resolveLauncherGame(input: LauncherResolutionInput): LauncherResolutionResult {
  const criteria: LauncherMatchCriterion[] = [];
  const exe = input.executableName?.trim() || null;
  const title = input.windowTitle?.trim() || null;
  const launcherCheck = identifyLauncherProcess(exe, input.processPath, title);

  if (launcherCheck.isLauncher) {
    criteria.push('launcher-process-filtered');
    return {
      isLauncherProcess: true,
      launcher: launcherCheck.launcher,
      resolvedAppId: null,
      resolvedTitle: null,
      resolvedExecutable: null,
      confidence: 'high',
      criteria
    };
  }

  let launcher = launcherCheck.launcher;
  let resolvedAppId: string | null = null;
  let resolvedTitle: string | null = null;
  let resolvedExecutable: string | null = exe;

  // 1. Steam AppID / ACF
  const steamAppId = extractSteamAppId(input.steamAppId, input.commandLine, input.steamAcf);
  if (steamAppId) {
    launcher = launcher ?? 'steam';
    resolvedAppId = steamAppId;
    if (input.steamAcf) {
      criteria.push('steam-acf');
      resolvedTitle = input.steamAcf.name || resolvedTitle;
    } else {
      criteria.push('steam-appid-arg');
    }
  }

  // 2. Epic Manifest
  if (input.epicManifest) {
    launcher = launcher ?? 'epic';
    resolvedAppId = resolvedAppId ?? (input.epicManifest.appName || null);
    resolvedTitle = resolvedTitle ?? (input.epicManifest.displayName || null);
    resolvedExecutable = resolvedExecutable ?? (input.epicManifest.launchExecutable || null);
    criteria.push('epic-manifest');
  } else if (input.commandLine) {
    const epicArg = /-epicapp=([^\s"]+)/i.exec(input.commandLine);
    if (epicArg?.[1]) {
      launcher = launcher ?? 'epic';
      resolvedAppId = resolvedAppId ?? epicArg[1];
      criteria.push('command-line');
    }
  }

  // 3. GOG Manifest
  if (input.gogManifest) {
    launcher = launcher ?? 'gog';
    resolvedAppId = resolvedAppId ?? (input.gogManifest.gameId || null);
    resolvedTitle = resolvedTitle ?? (input.gogManifest.gameName || null);
    resolvedExecutable = resolvedExecutable ?? input.gogManifest.launchExecutable;
    criteria.push('gog-manifest');
  }

  // 4. Riot Client command line (--launch-product=valorant / league_of_legends)
  if (input.commandLine && /--launch-product=/i.test(input.commandLine)) {
    const riotArg = /--launch-product=([^\s"]+)/i.exec(input.commandLine);
    if (riotArg?.[1]) {
      launcher = launcher ?? 'riot';
      resolvedAppId = resolvedAppId ?? riotArg[1];
      criteria.push('command-line');
    }
  }

  if (launcher && input.processPath && detectLauncherEcosystemFromPath(input.processPath) === launcher) {
    criteria.push('install-path');
  }

  if (resolvedExecutable) {
    criteria.push('executable');
  }

  if (!resolvedTitle && title) {
    resolvedTitle = title;
    criteria.push('window-title');
  }

  const confidence: 'high' | 'medium' | 'low' =
    criteria.includes('steam-acf') ||
    criteria.includes('epic-manifest') ||
    criteria.includes('gog-manifest') ||
    criteria.includes('steam-appid-arg') ||
    criteria.includes('command-line')
      ? 'high'
      : criteria.includes('install-path') || criteria.includes('executable')
        ? 'medium'
        : 'low';

  return {
    isLauncherProcess: false,
    launcher,
    resolvedAppId,
    resolvedTitle,
    resolvedExecutable,
    confidence,
    criteria
  };
}
