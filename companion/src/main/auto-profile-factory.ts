import { isEmulatorExecutable, normalizeSearchText } from '../shared/game-detection-rules';
import type { GameProfile, GameProfileSourceKind } from '../shared/types';

const BARE_EMULATOR_NAMES = new Set([
  'retroarch',
  'pcsx2',
  'dolphin',
  'duckstation',
  'ppsspp',
  'rpcs3',
  'cemu',
  'xenia',
  'xenia canary',
  'shadps4',
  'ryujinx',
  'azahar',
  'lime3ds',
  'citra',
  'flycast',
  'vita3k',
  'melonds',
  'mgba',
  'ares',
  'xemu'
]);

const DEFAULT_AUTO_PROFILE_SETTINGS: Pick<
  GameProfile,
  | 'lightbarColor'
  | 'lightbarBrightnessPercent'
  | 'speakerVolumePercent'
  | 'quietMode'
  | 'hapticsGainPercent'
  | 'triggerEffectIntensityPercent'
  | 'leftStickRadialDeadzonePercent'
  | 'rightStickRadialDeadzonePercent'
  | 'pollingRateMode'
  | 'hostPersonaMode'
> = {
  lightbarColor: '#2563eb',
  lightbarBrightnessPercent: 60,
  speakerVolumePercent: 75,
  quietMode: true,
  hapticsGainPercent: 100,
  triggerEffectIntensityPercent: 100,
  leftStickRadialDeadzonePercent: 0,
  rightStickRadialDeadzonePercent: 0,
  pollingRateMode: '1000',
  hostPersonaMode: null
};

export function isBareEmulatorTitle(normalizedTitle: string): boolean {
  if (!normalizedTitle) {
    return true;
  }
  if (BARE_EMULATOR_NAMES.has(normalizedTitle)) {
    return true;
  }
  // Ignore bare versioned titles such as "rpcs3 0.0.34" or "cemu 2.0".
  for (const name of BARE_EMULATOR_NAMES) {
    if (
      normalizedTitle.startsWith(`${name} `)
      && /^[\dv.\s-]+$/i.test(normalizedTitle.slice(name.length + 1))
    ) {
      return true;
    }
  }
  return false;
}

export function slugifyProfileId(prefix: 'auto-rom' | 'auto-recomp', title: string): string {
  const slug = normalizeSearchText(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${prefix}-${slug || 'game'}`;
}

export interface AutoCreateEmulatorProfileInput {
  executableName: string | null | undefined;
  queryTitle: string | null | undefined;
  existingProfiles: readonly GameProfile[];
  enabled: boolean;
  sourceFilePath?: string | null;
}

export function shouldAutoCreateEmulatorProfile(input: AutoCreateEmulatorProfileInput): boolean {
  if (!input.enabled) {
    return false;
  }
  if (!isEmulatorExecutable(input.executableName)) {
    return false;
  }
  const rawTitle = input.queryTitle?.trim() ?? '';
  const normalizedTitle = normalizeSearchText(rawTitle);
  if (normalizedTitle.length < 2 || isBareEmulatorTitle(normalizedTitle)) {
    return false;
  }
  return !input.existingProfiles.some(
    (profile) => normalizeSearchText(profile.name) === normalizedTitle
  );
}

export function createAutoEmulatorProfile(input: {
  executableName: string;
  title: string;
  sourceKind?: Extract<GameProfileSourceKind, 'auto-rom' | 'auto-recomp'>;
  sourceFilePath?: string | null;
  bannerPath?: string | null;
}): GameProfile {
  const sourceKind = input.sourceKind ?? 'auto-rom';
  const cleanTitle = input.title.trim();
  return {
    id: slugifyProfileId(sourceKind, cleanTitle),
    name: cleanTitle,
    presetId: null,
    executableName: input.executableName.trim(),
    bannerPath: input.bannerPath ?? null,
    autoDetected: true,
    sourceKind,
    sourceFilePath: input.sourceFilePath?.trim() || null,
    ...DEFAULT_AUTO_PROFILE_SETTINGS
  };
}

/**
 * Removes uncustomized auto-created ROM/recomp profiles whose recorded
 * `sourceFilePath` no longer exists on disk. Never removes:
 * - manually created or catalog profiles
 * - `userCustomized: true` profiles
 * - profiles without a `sourceFilePath`
 */
export function pruneMissingAutoCreatedProfiles(
  profiles: readonly GameProfile[],
  fileExists: (filePath: string) => boolean
): {
  profiles: GameProfile[];
  removedProfileIds: string[];
  removedBannerPaths: string[];
} {
  const kept: GameProfile[] = [];
  const removedProfileIds: string[] = [];
  const removedBannerPaths: string[] = [];

  for (const profile of profiles) {
    const isAutoManaged = profile.sourceKind === 'auto-rom' || profile.sourceKind === 'auto-recomp';
    const hasSourcePath = typeof profile.sourceFilePath === 'string' && profile.sourceFilePath.trim().length > 0;
    if (isAutoManaged && !profile.userCustomized && hasSourcePath && !fileExists(profile.sourceFilePath!)) {
      removedProfileIds.push(profile.id);
      if (profile.bannerPath) {
        removedBannerPaths.push(profile.bannerPath);
      }
      continue;
    }
    kept.push(profile);
  }

  return {
    profiles: kept,
    removedProfileIds,
    removedBannerPaths
  };
}
