import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { writeFileAtomicSync } from './atomic-file-writer';
import {
  GAME_PRESET_CATALOG,
  type GamePresetDefinition,
  matchGamePresetByAppId,
  matchGamePresetByExecutable
} from '../shared/game-presets';
import type { GameProfile } from '../shared/types';

const execFileAsync = promisify(execFile);

const BANNER_DOWNLOAD_TIMEOUT_MS = 5000;
export const ALLOWED_BANNER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const MAX_BANNER_FILE_BYTES = 10 * 1024 * 1024;

export function isCanonicalBannerPathInDir(candidatePath: string, allowedBannerDir: string): boolean {
  const trimmed = candidatePath.trim();
  if (!trimmed || !allowedBannerDir.trim()) return false;
  const resolvedBase = path.resolve(allowedBannerDir);
  const resolvedTarget = path.resolve(trimmed);
  const normalizeCmp = (value: string): string => (process.platform === 'win32' ? value.toLowerCase() : value);
  const relative = path.relative(normalizeCmp(resolvedBase), normalizeCmp(resolvedTarget));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

const IGNORED_SYSTEM_EXECUTABLES = new Set([
  'system',
  'system idle process',
  'registry',
  'smss.exe',
  'csrss.exe',
  'wininit.exe',
  'services.exe',
  'lsass.exe',
  'svchost.exe',
  'fontdrvhost.exe',
  'winlogon.exe',
  'dwm.exe',
  'sihost.exe',
  'taskhostw.exe',
  'explorer.exe',
  'ctfmon.exe',
  'conhost.exe',
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
  'tasklist.exe',
  'wmiprvse.exe',
  'searchhost.exe',
  'startmenuexperiencehost.exe',
  'shellexperiencehost.exe',
  'runtimebroker.exe',
  'applicationframehost.exe',
  'dllhost.exe',
  'audiodg.exe',
  'spoolsv.exe',
  'steam.exe',
  'steamwebhelper.exe',
  'steamservice.exe',
  'ds5 bridge.exe',
  'electron.exe',
  'node.exe',
  'audiohelper.exe',
  'code.exe',
  'chrome.exe',
  'msedge.exe',
  'firefox.exe'
]);

export interface SteamManifestInfo {
  appId: string;
  name: string;
  installDir: string;
}

export interface DetectedSteamGame {
  manifest: SteamManifestInfo;
  preset: GamePresetDefinition | null;
  steamRoot: string;
  primaryExecutable: string | null;
}

/**
 * Parses Steam's libraryfolders.vdf to extract all configured library root paths.
 */
export function parseSteamLibraryFoldersVdf(content: string): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  const pathPattern = /"path"\s+"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = pathPattern.exec(content)) !== null) {
    const raw = match[1]?.replace(/\\\\/g, '\\').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      paths.push(raw);
    }
  }
  return paths;
}

/**
 * Parses a Steam appmanifest_<appid>.acf file.
 */
export function parseSteamAppManifestAcf(content: string): SteamManifestInfo | null {
  const appIdMatch = /"appid"\s+"(\d+)"/i.exec(content);
  if (!appIdMatch) return null;
  const nameMatch = /"name"\s+"([^"]+)"/i.exec(content);
  const installDirMatch = /"installdir"\s+"([^"]+)"/i.exec(content);
  return {
    appId: appIdMatch[1]!,
    name: nameMatch?.[1]?.trim() || `Steam App ${appIdMatch[1]}`,
    installDir: installDirMatch?.[1]?.trim() || ''
  };
}

const DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const EXCLUDED_SCAN_DIRECTORIES = new Set([
  'windows',
  'programdata',
  '$recycle.bin',
  'system volume information',
  'appdata',
  '.git',
  'node_modules',
  'recovery',
  'perflogs',
  '$windows.~bt',
  '$windows.~ws',
  'msocache',
  'onedrivetemp'
]);

const IGNORED_HELPER_EXECUTABLES = new Set([
  'unins000.exe',
  'uninstall.exe',
  'dxsetup.exe',
  'crashreportclient.exe',
  'crashreportclienteditor.exe',
  'shadercompileworker.exe',
  'epiconlineservicesinstallhelper.exe',
  'unrealeditor.exe',
  'unrealeditor-win64-debuggame.exe',
  'bootstrappackagedgame-win64-shipping.exe',
  'bootstrappackagedgame.exe',
  'unity.exe',
  'unity hub.exe',
  'epicgameslauncher.exe',
  'epicgamesupdater.exe',
  'steam.exe',
  'steamwebhelper.exe',
  'galaxyclient.exe',
  'upc.exe',
  'ubisoftconnect.exe',
  'eadesktop.exe',
  'ealauncher.exe',
  'battle.net.exe',
  'riotclientservices.exe',
  'playnite.desktopapp.exe',
  'retroarch.exe',
  'ue4prereqsetup_x64.exe',
  'ueprereqsetup_x64.exe',
  'unitycrashhandler64.exe',
  'unitycrashhandler32.exe',
  'vcredist_x64.exe',
  'vcredist_x86.exe',
  'vc_redist.x64.exe',
  'vc_redist.x86.exe',
  'easyanticheat_eos_setup.exe',
  'battleye.exe',
  'cleanup.exe',
  'touchup.exe'
]);

const IGNORED_STEAM_APP_IDS = new Set([
  '228980', // Steamworks Common Redistributables
  '250820', // SteamVR
  '431960', // Wallpaper Engine
  '1070560', // Steam Linux Runtime - Soldier
  '1391110', // Steam Linux Runtime - Sniper
  '1493710', // Proton Experimental
  '1826330', // Steam Linux Runtime - Medic
  '2180100', // Proton Hotfix
  '2805730', // Proton 9.0
  '365670', // Blender
  '1118200', // RetroArch (Steam)
  '404790', // Godot Engine
  '1637320' // RPG Maker MZ
]);

const IGNORED_STEAM_NAME_PATTERNS: readonly RegExp[] = [
  /^proton\b/i,
  /^steam linux runtime/i,
  /^steamworks common redistributables$/i,
  /^steamvr$/i,
  /^wallpaper engine$/i,
  /\bsoundtrack\b/i,
  /\bdedicated server\b/i,
  /\bredistributable/i,
  /\bauthoring tools\b/i,
  /^unreal\s*engine/i,
  /^ue_[45]\.\d+/i,
  /^godot/i,
  /^unity(\s*hub)?$/i,
  /^rpg\s*maker/i,
  /^gamemaker/i,
  /^blender$/i,
  /^visual\s*studio/i,
  /^(jetbrains\s*)?rider$/i,
  /\bsource\s*sdk\b/i,
  /^epic\s*games\s*launcher$/i,
  /^ubisoft\s*connect$/i,
  /^ea\s*(desktop|app)$/i,
  /^gog\s*galaxy$/i,
  /^battle\.net$/i,
  /^riot\s*client$/i,
  /^playnite$/i,
  /^retroarch$/i
];

const IGNORED_GAME_FOLDER_PATTERNS: readonly RegExp[] = [
  /^steamworks/i,
  /^proton/i,
  /^steamvr$/i,
  /^wallpaper_engine$/i,
  /^_?commonredist$/i,
  /^directx$/i,
  /^vcredist/i,
  /^dotnet/i,
  /^easyanticheat/i,
  /^battleye$/i,
  /^ue_[45]\.\d+/i,
  /^unreal\s*engine/i,
  /^godot/i,
  /^unity(\s*hub)?$/i,
  /^rpg\s*maker/i,
  /^gamemaker/i,
  /^blender/i,
  /^visual\s*studio/i,
  /^(jetbrains\s*)?rider$/i,
  /^(source)?sdk$/i,
  /^source\s*sdk/i,
  /^epic\s*games\s*launcher$/i,
  /^epic\s*online\s*services$/i,
  /^gog\s*galaxy$/i,
  /^ubisoft\s*connect$/i,
  /^ea\s*desktop$/i,
  /^battle\.net$/i,
  /^riot\s*client$/i,
  /^playnite$/i,
  /^retroarch$/i,
  /^launchers?$/i,
  /^updater$/i,
  /^redist$/i,
  /^support$/i,
  /^tools$/i,
  /^prereq(uisite)?s$/i
];

const IGNORED_TOP_LEVEL_GAME_FOLDER_PATTERNS: readonly RegExp[] = [
  /^binaries$/i
];

const IGNORED_PATH_SEGMENTS_PATTERN = /(?:^|[\\/])(ue_[45]\.\d+|unreal\s*engine|engine[\\/]binaries|godot|unity(\s*hub)?|rpg\s*maker|gamemaker|blender|visual\s*studio|rider|sourcesdk|sdk)(?:[\\/]|$)/i;

const NON_GAME_EXE_PATTERN = /^(?:.*(?:updater|launcher|installer|setup|bootstrap|helper|redist|crashreport|webview|overlay|battleye|anticheat|dxsetup|vcredist).*|.*(?:^|[^a-z0-9])eac(?:[^a-z0-9]|$).*|unins\d*|uninstall|ue\d*prereq.*|dotnet.*|easyanticheat.*|beclient.*|beservice.*|cefprocess.*|qtwebengine.*|patcher|repair|activation|touchup|cleanup|godot.*|unrealeditor.*|shadercompileworker.*|epiconlineservices.*)\.exe$/i;

function isIgnoredSteamApp(appId: string, name: string): boolean {
  if (IGNORED_STEAM_APP_IDS.has(appId)) return true;
  return IGNORED_STEAM_NAME_PATTERNS.some((pattern) => pattern.test(name.trim()));
}

function isIgnoredGameFolder(folderName: string): boolean {
  const trimmed = folderName.trim();
  return IGNORED_GAME_FOLDER_PATTERNS.some((pattern) => pattern.test(trimmed))
    || IGNORED_STEAM_NAME_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function isIgnoredTopLevelGameName(folderName: string): boolean {
  const trimmed = folderName.trim();
  return isIgnoredGameFolder(trimmed)
    || IGNORED_TOP_LEVEL_GAME_FOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function isIgnoredGamePath(dirPath: string): boolean {
  return IGNORED_PATH_SEGMENTS_PATTERN.test(dirPath);
}

function isNonGameExecutable(exeName: string): boolean {
  const lower = exeName.toLowerCase();
  if (IGNORED_HELPER_EXECUTABLES.has(lower) || IGNORED_SYSTEM_EXECUTABLES.has(lower)) {
    return true;
  }
  return NON_GAME_EXE_PATTERN.test(lower);
}

/**
 * Returns true if an auto-detected profile belongs to a game engine, dev tool,
 * or storefront launcher and should be pruned during library rescans.
 * Manual user profiles (`autoDetected === false`) are never excluded.
 */
export function isExcludedAutoDetectedProfile(
  profile: Pick<GameProfile, 'name' | 'executableName' | 'steamAppId' | 'autoDetected'>
): boolean {
  if (!profile.autoDetected) return false;
  if (profile.steamAppId && isIgnoredSteamApp(profile.steamAppId, profile.name)) {
    return true;
  }
  if (isIgnoredTopLevelGameName(profile.name)) {
    return true;
  }
  if (profile.executableName && isNonGameExecutable(profile.executableName)) {
    return true;
  }
  return false;
}

function findPrimaryGameExecutableSync(installPath: string, gameName: string): string | null {
  if (!installPath || !fs.existsSync(installPath)) return null;
  const candidates: Array<{ name: string; depth: number; size: number }> = [];
  const queue: Array<{ dir: string; depth: number }> = [{ dir: installPath, depth: 0 }];
  while (queue.length > 0 && candidates.length < 40) {
    const current = queue.shift()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (current.depth < 2) {
          const lower = entry.name.toLowerCase();
          const childDir = path.join(current.dir, entry.name);
          if (!EXCLUDED_SCAN_DIRECTORIES.has(lower) && !isIgnoredGameFolder(entry.name) && !isIgnoredGamePath(childDir)) {
            queue.push({ dir: childDir, depth: current.depth + 1 });
          }
        }
        continue;
      }
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.exe')) continue;
      if (isNonGameExecutable(entry.name)) continue;
      let size = 0;
      try {
        size = fs.statSync(path.join(current.dir, entry.name)).size;
      } catch {
        size = 0;
      }
      candidates.push({ name: entry.name, depth: current.depth, size });
    }
  }
  if (candidates.length === 0) return null;
  const normalizedGame = normalizeAlphaNumeric(gameName);
  candidates.sort((a, b) => {
    const aStem = normalizeAlphaNumeric(a.name.replace(/\.exe$/i, ''));
    const bStem = normalizeAlphaNumeric(b.name.replace(/\.exe$/i, ''));
    const aNameMatch = normalizedGame.length >= 3 && (aStem.includes(normalizedGame) || normalizedGame.includes(aStem)) ? 1 : 0;
    const bNameMatch = normalizedGame.length >= 3 && (bStem.includes(normalizedGame) || normalizedGame.includes(bStem)) ? 1 : 0;
    if (aNameMatch !== bNameMatch) return bNameMatch - aNameMatch;
    const aShipping = /-win64-shipping\.exe$/i.test(a.name) ? 1 : 0;
    const bShipping = /-win64-shipping\.exe$/i.test(b.name) ? 1 : 0;
    if (aShipping !== bShipping) return bShipping - aShipping;
    if (a.depth !== b.depth) return a.depth - b.depth;
    return b.size - a.size;
  });
  return candidates[0]?.name ?? null;
}

export interface DriveGameMatch {
  executableName: string;
  fullPath: string;
  preset: GamePresetDefinition | null;
  matchedProfileId: string | null;
  discoveredGameName?: string | null;
}

export interface DriveGameScanResult {
  matches: DriveGameMatch[];
  scannedDrives: string[];
  directoriesVisited: number;
  timedOut: boolean;
}

function getSyncAvailableDriveRoots(): string[] {
  if (process.platform !== 'win32') return [];
  const drives: string[] = [];
  for (const letter of DRIVE_LETTERS) {
    const root = `${letter}:\\`;
    try {
      if (fs.existsSync(root)) {
        drives.push(root);
      }
    } catch {
      // Ignore inaccessible drive letters.
    }
  }
  return drives;
}

export async function getMountedWindowsDrives(drivesOverride?: readonly string[]): Promise<string[]> {
  if (drivesOverride) {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const drive of drivesOverride) {
      const normalized = path.normalize(drive);
      const key = normalized.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(normalized);
      }
    }
    return result;
  }
  if (process.platform !== 'win32') {
    return [];
  }
  const checks = DRIVE_LETTERS.map(async (letter) => {
    const root = `${letter}:\\`;
    try {
      await Promise.race([
        fs.promises.stat(root),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 250))
      ]);
      return root;
    } catch {
      return null;
    }
  });
  const results = await Promise.all(checks);
  return results.filter((drive): drive is string => drive !== null);
}

export function findDefaultSteamRootPaths(drives?: readonly string[]): string[] {
  const driveRoots = drives ? [...drives] : getSyncAvailableDriveRoots();
  const candidates: string[] = [];
  if (process.env['PROGRAMFILES(X86)']) {
    candidates.push(path.join(process.env['PROGRAMFILES(X86)'], 'Steam'));
  }
  if (process.env.PROGRAMFILES) {
    candidates.push(path.join(process.env.PROGRAMFILES, 'Steam'));
  }
  for (const drive of driveRoots) {
    candidates.push(
      path.join(drive, 'Program Files (x86)', 'Steam'),
      path.join(drive, 'Program Files', 'Steam'),
      path.join(drive, 'Steam'),
      path.join(drive, 'SteamLibrary'),
      path.join(drive, 'Games', 'Steam'),
      path.join(drive, 'Games', 'SteamLibrary')
    );
  }

  const seen = new Set<string>();
  const existing: string[] = [];
  for (const candidate of candidates) {
    const normalized = path.normalize(candidate);
    const key = normalized.toLowerCase();
    if (!seen.has(key) && fs.existsSync(normalized)) {
      seen.add(key);
      existing.push(normalized);
    }
  }
  return existing;
}

/**
 * Scans local Steam libraries for games matching the built-in DS5 Bridge preset catalog.
 */
export function scanInstalledSteamGames(
  steamRoots: string[] = findDefaultSteamRootPaths()
): DetectedSteamGame[] {
  const libraryRoots: string[] = [];
  const seenLibraries = new Set<string>();

  const addLibraryRoot = (dir: string) => {
    const normalized = path.normalize(dir);
    const key = normalized.toLowerCase();
    if (!seenLibraries.has(key) && fs.existsSync(normalized)) {
      seenLibraries.add(key);
      libraryRoots.push(normalized);
    }
  };

  for (const root of steamRoots) {
    addLibraryRoot(root);
    const vdfPath = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(vdfPath)) {
      try {
        const vdfContent = fs.readFileSync(vdfPath, 'utf8');
        for (const libPath of parseSteamLibraryFoldersVdf(vdfContent)) {
          addLibraryRoot(libPath);
        }
      } catch {
        // Ignore unreadable VDF files.
      }
    }
  }

  const detected: DetectedSteamGame[] = [];
  const seenAppIds = new Set<string>();

  for (const libRoot of libraryRoots) {
    const steamAppsDir = path.join(libRoot, 'steamapps');
    if (!fs.existsSync(steamAppsDir)) continue;
    let entries: string[];
    try {
      entries = fs.readdirSync(steamAppsDir);
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!/^appmanifest_\d+\.acf$/i.test(entry)) continue;
      try {
        const acfContent = fs.readFileSync(path.join(steamAppsDir, entry), 'utf8');
        const manifest = parseSteamAppManifestAcf(acfContent);
        if (!manifest || seenAppIds.has(manifest.appId)) continue;
        if (isIgnoredSteamApp(manifest.appId, manifest.name)) continue;
        const preset = matchGamePresetByAppId(manifest.appId) ?? null;
        const installPath = manifest.installDir
          ? path.join(steamAppsDir, 'common', manifest.installDir)
          : '';
        const primaryExecutable = preset?.executables[0]
          ?? findPrimaryGameExecutableSync(installPath, manifest.name);
        seenAppIds.add(manifest.appId);
        detected.push({
          manifest,
          preset,
          steamRoot: steamRoots[0] ?? libRoot,
          primaryExecutable
        });
      } catch {
        // Ignore unreadable manifest files.
      }
    }
  }

  return detected;
}

export function resolveLocalSteamBanner(steamRoots: string[], steamAppId: string): string | null {
  const appId = steamAppId.trim();
  if (!/^\d+$/.test(appId)) return null;
  for (const root of steamRoots) {
    const cacheDir = path.join(root, 'appcache', 'librarycache');
    const candidates = [
      path.join(cacheDir, `${appId}_header.jpg`),
      path.join(cacheDir, appId, 'header.jpg'),
      path.join(cacheDir, `${appId}_library_600x900.jpg`),
      path.join(cacheDir, appId, 'library_600x900.jpg')
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

export async function ensureGameBanner(
  steamAppId: string,
  bannerDir: string,
  options: {
    steamRoots?: string[];
    fetchImpl?: typeof fetch;
  } = {}
): Promise<string | null> {
  const appId = steamAppId.trim();
  if (!/^\d+$/.test(appId)) return null;

  fs.mkdirSync(bannerDir, { recursive: true });
  const targetPath = path.join(bannerDir, `${appId}.jpg`);
  if (fs.existsSync(targetPath)) {
    return targetPath;
  }

  const steamRoots = options.steamRoots ?? findDefaultSteamRootPaths();
  const localCache = resolveLocalSteamBanner(steamRoots, appId);
  if (localCache) {
    try {
      fs.copyFileSync(localCache, targetPath);
      return targetPath;
    } catch {
      // Fall through to CDN fetch.
    }
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return null;
  }

  const url = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BANNER_DOWNLOAD_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0) return null;
    writeFileAtomicSync(targetPath, Buffer.from(arrayBuffer));
    return targetPath;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function importCustomGameBanner(
  sourceFilePath: string,
  profileId: string,
  bannerDir: string
): string | null {
  if (!sourceFilePath || !fs.existsSync(sourceFilePath)) return null;
  const ext = path.extname(sourceFilePath).toLowerCase();
  if (!ALLOWED_BANNER_EXTENSIONS.has(ext)) return null;
  fs.mkdirSync(bannerDir, { recursive: true });
  const safeId = profileId.replace(/[^a-z0-9_-]/gi, '_');
  const destPath = path.join(bannerDir, `custom-${safeId}${ext}`);
  fs.copyFileSync(sourceFilePath, destPath);
  return destPath;
}

export function readBannerAsDataUrl(
  bannerPath: string | null | undefined,
  allowedBannerDir: string
): string | null {
  if (!bannerPath || !allowedBannerDir) return null;
  const resolvedBase = path.resolve(allowedBannerDir);
  const resolvedTarget = path.resolve(bannerPath);
  if (!isCanonicalBannerPathInDir(resolvedTarget, resolvedBase)) return null;
  const ext = path.extname(resolvedTarget).toLowerCase();
  if (!ALLOWED_BANNER_EXTENSIONS.has(ext)) return null;
  if (!fs.existsSync(resolvedBase) || !fs.existsSync(resolvedTarget)) return null;
  try {
    const realBase = fs.realpathSync(resolvedBase);
    const realTarget = fs.realpathSync(resolvedTarget);
    if (!isCanonicalBannerPathInDir(realTarget, realBase)) return null;
    const stat = fs.statSync(realTarget);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_BANNER_FILE_BYTES) {
      return null;
    }
    const mime = ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg';
    const data = fs.readFileSync(realTarget);
    return `data:${mime};base64,${data.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Parses `tasklist /NH /FO CSV` output into a lowercase Set of executable names.
 */
export function parseTasklistCsv(csvText: string): Set<string> {
  const executables = new Set<string>();
  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('"')) continue;
    const closingQuote = line.indexOf('"', 1);
    if (closingQuote <= 1) continue;
    const exeName = line.slice(1, closingQuote).trim().toLowerCase();
    if (exeName.endsWith('.exe')) {
      executables.add(exeName);
    }
  }
  return executables;
}

export async function listRunningProcessExecutables(): Promise<Set<string>> {
  if (process.platform !== 'win32') {
    return new Set();
  }
  try {
    const { stdout } = await execFileAsync('tasklist', ['/NH', '/FO', 'CSV'], {
      windowsHide: true,
      timeout: 2500,
      maxBuffer: 2 * 1024 * 1024
    });
    return parseTasklistCsv(stdout);
  } catch {
    return new Set();
  }
}

/**
 * Finds a newly started user `.exe` compared to a baseline snapshot, ignoring
 * Windows system/background processes. Used for one-click `.exe` learning.
 */
export function detectNewUserExecutable(
  baseline: ReadonlySet<string>,
  current: ReadonlySet<string>
): string | null {
  for (const exe of current) {
    if (baseline.has(exe)) continue;
    if (isNonGameExecutable(exe)) continue;
    return exe;
  }
  return null;
}

function normalizeAlphaNumeric(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildGameLibraryRootsForDrive(driveRoot: string): string[] {
  return [
    path.join(driveRoot, 'Games'),
    path.join(driveRoot, 'Jeux'),
    path.join(driveRoot, 'XboxGames'),
    path.join(driveRoot, 'Epic Games'),
    path.join(driveRoot, 'GOG Games'),
    path.join(driveRoot, 'Riot Games'),
    path.join(driveRoot, 'Ubisoft'),
    path.join(driveRoot, 'Ubisoft Game Launcher', 'games'),
    path.join(driveRoot, 'EA Games'),
    path.join(driveRoot, 'Origin Games'),
    path.join(driveRoot, 'Steam', 'steamapps', 'common'),
    path.join(driveRoot, 'SteamLibrary', 'steamapps', 'common'),
    path.join(driveRoot, 'Program Files', 'Steam', 'steamapps', 'common'),
    path.join(driveRoot, 'Program Files (x86)', 'Steam', 'steamapps', 'common'),
    path.join(driveRoot, 'Program Files', 'Epic Games'),
    path.join(driveRoot, 'Program Files (x86)', 'Epic Games')
  ];
}

function buildPriorityRootsForDrive(driveRoot: string): string[] {
  return [
    ...buildGameLibraryRootsForDrive(driveRoot),
    path.join(driveRoot, 'Program Files'),
    path.join(driveRoot, 'Program Files (x86)')
  ];
}

function matchProfileForExecutable(
  exeName: string,
  targetProfiles: readonly Pick<GameProfile, 'id' | 'name' | 'executableName' | 'steamAppId' | 'presetId'>[]
): string | null {
  const lowerExe = exeName.toLowerCase();
  for (const profile of targetProfiles) {
    if (profile.executableName && profile.executableName.toLowerCase() === lowerExe) {
      return profile.id;
    }
  }
  if (isNonGameExecutable(lowerExe)) {
    return null;
  }
  const stem = normalizeAlphaNumeric(exeName.replace(/\.exe$/i, ''));
  if (stem.length < 4) return null;
  for (const profile of targetProfiles) {
    const normalizedName = normalizeAlphaNumeric(profile.name);
    if (normalizedName.length < 4) continue;
    if (stem.includes(normalizedName) || normalizedName.includes(stem)) {
      return profile.id;
    }
  }
  return null;
}

/**
 * Asynchronously scans all mounted Windows drives (common game folders first, then
 * shallow top-level directories) with strict depth, directory count, and time guardrails.
 */
export async function scanDrivesForGames(options: {
  drives?: readonly string[];
  targetProfiles?: readonly Pick<GameProfile, 'id' | 'name' | 'executableName' | 'steamAppId' | 'presetId'>[];
  discoverNonCatalogGames?: boolean;
  maxDepth?: number;
  timeoutMs?: number;
  maxDirectories?: number;
  yieldEvery?: number;
} = {}): Promise<DriveGameScanResult> {
  const drives = await getMountedWindowsDrives(options.drives);
  const targetProfiles = options.targetProfiles ?? [];
  const discoverNonCatalogGames = options.discoverNonCatalogGames ?? true;
  const maxDepth = options.maxDepth ?? 4;
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxDirectories = options.maxDirectories ?? 15000;
  const yieldEvery = options.yieldEvery ?? 40;
  const deadline = Date.now() + timeoutMs;

  const queue: Array<{
    dir: string;
    depth: number;
    remainingMaxDepth: number;
    isGameLibraryRoot?: boolean;
    gameFolderName?: string | null;
  }> = [];
  const visitedDirs = new Set<string>();
  const seenMatches = new Set<string>();
  const discoveredBestByFolder = new Map<string, {
    executableName: string;
    fullPath: string;
    discoveredGameName: string;
    depth: number;
    size: number;
  }>();
  const matches: DriveGameMatch[] = [];

  const enqueue = (
    dir: string,
    depth: number,
    remainingMaxDepth: number,
    isGameLibraryRoot = false,
    gameFolderName: string | null = null
  ) => {
    const normalized = path.normalize(dir);
    const key = normalized.toLowerCase();
    if (visitedDirs.has(key)) return;
    const base = path.basename(normalized).toLowerCase();
    if (base && EXCLUDED_SCAN_DIRECTORIES.has(base)) return;
    visitedDirs.add(key);
    queue.push({ dir: normalized, depth, remainingMaxDepth, isGameLibraryRoot, gameFolderName });
  };

  for (const drive of drives) {
    const librarySet = new Set(buildGameLibraryRootsForDrive(drive).map((d) => path.normalize(d).toLowerCase()));
    for (const priorityDir of buildPriorityRootsForDrive(drive)) {
      try {
        if (fs.existsSync(priorityDir)) {
          const isLib = librarySet.has(path.normalize(priorityDir).toLowerCase());
          enqueue(priorityDir, 0, maxDepth, isLib, null);
        }
      } catch {
        // Ignore inaccessible directories.
      }
    }
    enqueue(drive, 0, Math.min(maxDepth, 3), false, null);
  }

  let directoriesVisited = 0;
  let timedOut = false;

  while (queue.length > 0) {
    if (Date.now() >= deadline || directoriesVisited >= maxDirectories) {
      timedOut = true;
      break;
    }

    const current = queue.shift()!;
    directoriesVisited += 1;
    if (directoriesVisited % yieldEvery === 0) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(current.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (current.depth < current.remainingMaxDepth) {
          const nameLower = entry.name.toLowerCase();
          const childDir = path.join(current.dir, entry.name);
          if (
            !EXCLUDED_SCAN_DIRECTORIES.has(nameLower)
            && !nameLower.startsWith('.')
            && !isIgnoredGameFolder(entry.name)
            && !isIgnoredGamePath(childDir)
          ) {
            const nextFolderName = current.isGameLibraryRoot
              ? entry.name
              : (current.gameFolderName ?? null);
            enqueue(
              childDir,
              current.depth + 1,
              current.remainingMaxDepth,
              false,
              nextFolderName
            );
          }
        }
        continue;
      }

      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.exe')) {
        continue;
      }

      const preset = matchGamePresetByExecutable(entry.name) ?? null;
      const matchedProfileId = matchProfileForExecutable(entry.name, targetProfiles);
      const canDiscoverNonCatalog = Boolean(
        discoverNonCatalogGames
        && !preset
        && !matchedProfileId
        && current.gameFolderName
        && !isIgnoredTopLevelGameName(current.gameFolderName)
        && !isIgnoredGamePath(current.dir)
        && !isNonGameExecutable(entry.name)
      );

      if (!preset && !matchedProfileId && !canDiscoverNonCatalog) {
        continue;
      }

      const fullPath = path.join(current.dir, entry.name);
      if (canDiscoverNonCatalog && current.gameFolderName) {
        const folderKey = current.gameFolderName.toLowerCase();
        let fileSize = 0;
        try {
          fileSize = (await fs.promises.stat(fullPath)).size;
        } catch {
          fileSize = 0;
        }
        const candidate = {
          executableName: entry.name,
          fullPath,
          discoveredGameName: current.gameFolderName,
          depth: current.depth,
          size: fileSize
        };
        const previous = discoveredBestByFolder.get(folderKey);
        if (!previous || compareNonCatalogExeCandidate(candidate, previous) < 0) {
          discoveredBestByFolder.set(folderKey, candidate);
        }
        continue;
      }

      const dedupeKey = `${entry.name.toLowerCase()}::${matchedProfileId ?? preset?.presetId ?? ''}`;
      if (!seenMatches.has(dedupeKey)) {
        seenMatches.add(dedupeKey);
        matches.push({
          executableName: entry.name,
          fullPath,
          preset,
          matchedProfileId,
          discoveredGameName: null
        });
      }
    }
  }

  for (const discovered of discoveredBestByFolder.values()) {
    matches.push({
      executableName: discovered.executableName,
      fullPath: discovered.fullPath,
      preset: null,
      matchedProfileId: null,
      discoveredGameName: discovered.discoveredGameName
    });
  }

  return {
    matches,
    scannedDrives: drives,
    directoriesVisited,
    timedOut
  };
}

function compareNonCatalogExeCandidate(
  a: { executableName: string; discoveredGameName: string; depth: number; size: number },
  b: { executableName: string; discoveredGameName: string; depth: number; size: number }
): number {
  const normFolder = normalizeAlphaNumeric(a.discoveredGameName);
  const aStem = normalizeAlphaNumeric(a.executableName.replace(/\.exe$/i, ''));
  const bStem = normalizeAlphaNumeric(b.executableName.replace(/\.exe$/i, ''));
  const aNameMatch = normFolder.length >= 3 && (aStem.includes(normFolder) || normFolder.includes(aStem)) ? 1 : 0;
  const bNameMatch = normFolder.length >= 3 && (bStem.includes(normFolder) || normFolder.includes(bStem)) ? 1 : 0;
  if (aNameMatch !== bNameMatch) return bNameMatch - aNameMatch;
  const aShipping = /-win64-shipping\.exe$/i.test(a.executableName) ? 1 : 0;
  const bShipping = /-win64-shipping\.exe$/i.test(b.executableName) ? 1 : 0;
  if (aShipping !== bShipping) return bShipping - aShipping;
  if (a.depth !== b.depth) return a.depth - b.depth;
  return b.size - a.size;
}

export { GAME_PRESET_CATALOG };
