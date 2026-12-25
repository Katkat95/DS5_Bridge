import type { GamePresetMatchLogEntry } from './types';

/**
 * Game Detection Rules, Emulator ROM Title Parsing, Streaming Prefix Cleanup,
 * Overlay/Utility Filtering, Focus Retention (anti-Focus Flicker), and
 * Unicode-Tolerant Search (FormD, accents, Roman <-> Arabic numerals).
 */

const EMULATOR_EXECUTABLES = new Set([
  'retroarch.exe',
  'pcsx2.exe',
  'pcsx2-qt.exe',
  'dolphin.exe',
  'duckstation-qt-x64-releaseltcg.exe',
  'duckstation.exe',
  'ppssppwindows64.exe',
  'ppssppwindows.exe',
  'rpcs3.exe',
  'cemu.exe',
  'xenia.exe',
  'xenia_canary.exe',
  'shadps4.exe',
  'ryujinx.exe',
  'azahar.exe',
  'azahar-qt.exe',
  'lime3ds.exe',
  'citra-qt.exe',
  'citra.exe',
  'flycast.exe',
  'vita3k.exe',
  'melonds.exe',
  'mgba.exe',
  'ares.exe',
  'xemu.exe'
]);

const EMULATOR_TITLE_PATTERN = /retroarch|pcsx2|dolphin|duckstation|ppsspp|rpcs3|cemu|xenia|shadps4|ryujinx|azahar|lime3ds|citra|flycast|vita3k|melonds|mgba|ares|xemu/i;

const IGNORED_OVERLAY_OR_UTILITY_EXECUTABLES = new Set([
  'losslessscaling.exe',
  'borderlessgaming.exe',
  'msedgewebview2.exe',
  'cefsharp.browsersubprocess.exe',
  'crashhandler.exe',
  'crashpad_handler.exe',
  'nvcontainer.exe',
  'nvidia overlay.exe',
  'radeonsoftware.exe',
  'rtss.exe',
  'rtsshooksloader64.exe',
  'applicationframehost.exe'
]);

const STREAMING_TITLE_PREFIXES = [
  /^\s*moonlight\s*[-–:|]\s*/i,
  /^\s*parsec\s*[-–:|]\s*/i,
  /^\s*steam\s+link\s*[-–:|]\s*/i
];

export function isIgnoredOverlayOrUtility(executableName: string | null | undefined): boolean {
  if (!executableName) return false;
  return IGNORED_OVERLAY_OR_UTILITY_EXECUTABLES.has(executableName.trim().toLowerCase());
}

export function isEmulatorExecutable(executableName: string | null | undefined): boolean {
  if (!executableName) return false;
  return EMULATOR_EXECUTABLES.has(executableName.trim().toLowerCase());
}

export function cleanStreamingWindowTitle(title: string): string {
  let cleaned = title.trim();
  for (const pattern of STREAMING_TITLE_PREFIXES) {
    cleaned = cleaned.replace(pattern, '');
  }
  return cleaned.trim();
}

/**
 * Extracts a clean ROM/game title from an emulator window title
 * (e.g. "RetroArch Beetle PSX HW - Metal Gear Solid (USA)" -> "Metal Gear Solid").
 */
export function extractEmulatorRomTitle(windowTitle: string): string | null {
  const cleaned = cleanStreamingWindowTitle(windowTitle);
  if (!cleaned) return null;

  // Common emulator title formats: "Emulator Core | Game Title [Region]" or "Game Title - PCSX2"
  const parts = cleaned.split(/\s+[-|]\s+/).map((p) => p.trim()).filter(Boolean);
  let candidate = cleaned;
  if (parts.length >= 2) {
    const firstIsEmu = EMULATOR_TITLE_PATTERN.test(parts[0]);
    const lastIsEmu = EMULATOR_TITLE_PATTERN.test(parts[parts.length - 1]);
    if (firstIsEmu) {
      candidate = parts.slice(1).join(' - ');
    } else if (lastIsEmu) {
      candidate = parts.slice(0, -1).join(' - ');
    }
  }

  // Strip region/disc tags like "(USA)", "(Disc 1)", "[SLUS-00594]"
  const stripped = candidate
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();

  return stripped.length > 0 ? stripped : null;
}

export interface ForegroundGameResolution {
  ignored: boolean;
  matchBy: 'title-first' | 'executable' | 'none';
  queryTitle: string | null;
  executableName: string | null;
}

export function resolveForegroundGameTarget(
  executableName: string | null | undefined,
  windowTitle: string | null | undefined
): ForegroundGameResolution {
  const exe = executableName?.trim() || null;
  const rawTitle = windowTitle?.trim() || '';
  const cleanTitle = cleanStreamingWindowTitle(rawTitle);

  if (exe && exe.toLowerCase() === 'applicationframehost.exe') {
    // UWP / Game Pass: rely on window title instead of generic ApplicationFrameHost.exe
    return {
      ignored: cleanTitle.length === 0,
      matchBy: cleanTitle.length > 0 ? 'title-first' : 'none',
      queryTitle: cleanTitle || null,
      executableName: null
    };
  }

  if (isIgnoredOverlayOrUtility(exe)) {
    return { ignored: true, matchBy: 'none', queryTitle: null, executableName: exe };
  }

  if (isEmulatorExecutable(exe)) {
    const romTitle = extractEmulatorRomTitle(cleanTitle);
    return {
      ignored: false,
      matchBy: romTitle ? 'title-first' : 'executable',
      queryTitle: romTitle,
      executableName: exe
    };
  }

  return {
    ignored: false,
    matchBy: exe ? 'executable' : (cleanTitle ? 'title-first' : 'none'),
    queryTitle: cleanTitle || null,
    executableName: exe
  };
}

/**
 * Anti-Focus-Flicker tracker:
 * Retains the active game profile on temporary focus loss (Alt+Tab, HDR/display switch)
 * for a short grace period or indefinitely while the game process remains alive.
 */
export class FocusRetentionTracker {
  private activeProfileId: string | null = null;
  private activeProcessId: number | null = null;
  private focusLostAtMs: number | null = null;

  constructor(private readonly gracePeriodMs = 3000) {}

  onGameFocused(profileId: string, processId: number | null): void {
    this.activeProfileId = profileId;
    this.activeProcessId = processId;
    this.focusLostAtMs = null;
  }

  shouldRetainActiveProfile(
    nowMs: number,
    retainWhileProcessAlive: boolean,
    isProcessAlive: (pid: number) => boolean
  ): boolean {
    if (!this.activeProfileId) return false;

    if (retainWhileProcessAlive && this.activeProcessId !== null && isProcessAlive(this.activeProcessId)) {
      return true;
    }

    if (this.focusLostAtMs === null) {
      this.focusLostAtMs = nowMs;
      return true;
    }

    return nowMs - this.focusLostAtMs < this.gracePeriodMs;
  }

  clear(): void {
    this.activeProfileId = null;
    this.activeProcessId = null;
    this.focusLostAtMs = null;
  }
}

const ROMAN_TO_ARABIC: ReadonlyArray<[RegExp, string]> = [
  [/\bviii\b/gi, '8'],
  [/\bvii\b/gi, '7'],
  [/\bvi\b/gi, '6'],
  [/\biv\b/gi, '4'],
  [/\bix\b/gi, '9'],
  [/\biii\b/gi, '3'],
  [/\bii\b/gi, '2'],
  [/\bx\b/gi, '10'],
  [/\bv\b/gi, '5'],
  [/\bi\b/gi, '1']
];

/**
 * Unicode-tolerant search normalization:
 * - FormD decomposition + combining diacritics removal
 * - Case folding
 * - Roman <-> Arabic numeral normalization
 */
export function normalizeSearchText(input: string): string {
  let normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´^¨~]/g, '')
    .trim();

  for (const [pattern, digit] of ROMAN_TO_ARABIC) {
    normalized = normalized.replace(pattern, digit);
  }

  return normalized.replace(/\s+/g, ' ');
}

/**
 * Formats an exact, human-readable log line describing which rule triggered
 * a game-to-preset (or profile) association.
 */
export function formatGamePresetMatchLogLine(entry: GamePresetMatchLogEntry): string {
  const presetLabel = entry.presetId ? `preset=${entry.presetId}` : 'preset=generic';
  return `[GameMatch] source=${entry.source} rule=${entry.rule} value="${entry.matchedValue}" -> profile="${entry.profileName}" (${entry.profileId}) ${presetLabel}`;
}
