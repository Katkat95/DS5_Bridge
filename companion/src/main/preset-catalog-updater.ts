import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomicSync } from './atomic-file-writer';
import {
  EMBEDDED_CATALOG_VERSION,
  GAME_PRESET_CATALOG,
  type GamePresetDefinition,
  matchGamePresetByAppId,
  matchGamePresetByExecutable,
  matchGamePresetByTitle,
  setActiveGamePresetCatalog
} from '../shared/game-presets';
import type { HostPersonaMode, PollingRateMode } from '../shared/protocol';
import type {
  GamePresetMatchLogEntry,
  GamePresetMatchRuleKind,
  GameProfile,
  PresetCatalogSource,
  PresetCatalogStatus
} from '../shared/types';

export const DEFAULT_PRESETS_MANIFEST_URL =
  'https://raw.githubusercontent.com/Katkat95/DS5_Bridge/main/companion/release-assets/presets/presets-manifest.json';

export const PRESET_CATALOG_FETCH_TIMEOUT_MS = 8000;
export const PRESET_CATALOG_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB

export const EMBEDDED_CATALOG_PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MCowBQYDK2VwAyEAWxbNnodl66Zri6Lc6ivkX7jifbxcGMsW1bUsLiFVj2A=',
  '-----END PUBLIC KEY-----'
].join('\n');

export interface RemotePresetsManifest {
  schemaVersion: number;
  catalogVersion: string;
  generatedAt: string;
  presetCount: number;
  sha256: string;
  catalogUrl: string;
  signatureEd25519?: string;
}

interface PresetCacheMeta {
  catalogVersion: string;
  sha256: string;
  etag: string | null;
  updatedAt: string;
  presetCount: number;
}

export interface PresetCatalogUpdaterOptions {
  cacheDir: string;
  manifestUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  publicKeyPem?: string;
  requireManifestSignature?: boolean;
  getAutoCheckEnabled?: () => boolean;
  getUserProfiles?: () => readonly GameProfile[];
  getPinnedActiveProfileId?: () => string | null;
  onDeferredCatalogReload?: (pinnedProfileId: string) => void;
  onCatalogUpdated?: (status: PresetCatalogStatus) => void;
}

const VALID_POLLING_RATES = new Set<PollingRateMode>(['250', '500', '1000']);
const VALID_PERSONAS = new Set<HostPersonaMode>(['dualsense', 'dualsense-edge', 'ds4', 'xbox']);

function isFiniteIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function normalizePollingRate(raw: Record<string, unknown>): PollingRateMode | null {
  if (typeof raw.pollingRateMode === 'string' && VALID_POLLING_RATES.has(raw.pollingRateMode as PollingRateMode)) {
    return raw.pollingRateMode as PollingRateMode;
  }
  if (raw.pollingRateHz === 250 || raw.pollingRateHz === 500 || raw.pollingRateHz === 1000) {
    return String(raw.pollingRateHz) as PollingRateMode;
  }
  return null;
}

export function validateRemotePresetEntry(raw: unknown): GamePresetDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;

  if (typeof candidate.presetId !== 'string' || candidate.presetId.trim().length === 0) return null;
  if (typeof candidate.name !== 'string' || candidate.name.trim().length === 0) return null;
  if (candidate.category !== 'game') return null;
  if (candidate.supportTier !== 'native' && candidate.supportTier !== 'calibrated') return null;

  const steamAppId = candidate.steamAppId === null || candidate.steamAppId === undefined
    ? null
    : (typeof candidate.steamAppId === 'string' && /^\d+$/.test(candidate.steamAppId.trim())
      ? candidate.steamAppId.trim()
      : undefined);
  if (steamAppId === undefined) return null;

  if (!Array.isArray(candidate.executables) || candidate.executables.length === 0) return null;
  const executables: string[] = [];
  for (const exe of candidate.executables) {
    if (typeof exe !== 'string' || exe.trim().length === 0) return null;
    executables.push(exe.trim());
  }

  if (typeof candidate.lightbarColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(candidate.lightbarColor)) return null;
  if (!isFiniteIntInRange(candidate.lightbarBrightnessPercent, 0, 100)) return null;
  if (!isFiniteIntInRange(candidate.speakerVolumePercent, 0, 100)) return null;
  if (typeof candidate.quietMode !== 'boolean') return null;
  if (!isFiniteIntInRange(candidate.hapticsGainPercent, 0, 200)) return null;
  if (!isFiniteIntInRange(candidate.triggerEffectIntensityPercent, 0, 100)) return null;
  if (!isFiniteIntInRange(candidate.leftStickRadialDeadzonePercent, 0, 50)) return null;
  if (!isFiniteIntInRange(candidate.rightStickRadialDeadzonePercent, 0, 50)) return null;

  const pollingRateMode = normalizePollingRate(candidate);
  if (!pollingRateMode) return null;

  const hostPersonaMode = candidate.hostPersonaMode === null || candidate.hostPersonaMode === undefined
    ? null
    : (typeof candidate.hostPersonaMode === 'string' && VALID_PERSONAS.has(candidate.hostPersonaMode as HostPersonaMode)
      ? (candidate.hostPersonaMode as HostPersonaMode)
      : undefined);
  if (hostPersonaMode === undefined) return null;

  return {
    presetId: candidate.presetId.trim(),
    name: candidate.name.trim(),
    category: 'game',
    supportTier: candidate.supportTier,
    steamAppId,
    executables,
    lightbarColor: candidate.lightbarColor.toLowerCase(),
    lightbarBrightnessPercent: candidate.lightbarBrightnessPercent,
    speakerVolumePercent: candidate.speakerVolumePercent,
    quietMode: candidate.quietMode,
    hapticsGainPercent: candidate.hapticsGainPercent,
    triggerEffectIntensityPercent: candidate.triggerEffectIntensityPercent,
    leftStickRadialDeadzonePercent: candidate.leftStickRadialDeadzonePercent,
    rightStickRadialDeadzonePercent: candidate.rightStickRadialDeadzonePercent,
    pollingRateMode,
    hostPersonaMode
  };
}

export function validateRemoteManifest(raw: unknown): RemotePresetsManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.schemaVersion !== 1) return null;
  if (typeof m.catalogVersion !== 'string' || m.catalogVersion.trim().length === 0) return null;
  if (typeof m.generatedAt !== 'string' || m.generatedAt.trim().length === 0) return null;
  if (!isFiniteIntInRange(m.presetCount, 1, 100000)) return null;
  if (typeof m.sha256 !== 'string' || !/^[0-9a-fA-F]{64}$/.test(m.sha256.trim())) return null;
  if (typeof m.catalogUrl !== 'string' || m.catalogUrl.trim().length === 0) return null;

  const signatureEd25519 = typeof m.signatureEd25519 === 'string' && m.signatureEd25519.trim().length > 0
    ? m.signatureEd25519.trim()
    : undefined;

  return {
    schemaVersion: 1,
    catalogVersion: m.catalogVersion.trim(),
    generatedAt: m.generatedAt.trim(),
    presetCount: m.presetCount,
    sha256: m.sha256.trim().toLowerCase(),
    catalogUrl: m.catalogUrl.trim(),
    ...(signatureEd25519 ? { signatureEd25519 } : {})
  };
}

export function buildManifestSignaturePayload(manifest: {
  schemaVersion: number;
  catalogVersion: string;
  generatedAt: string;
  presetCount: number;
  sha256: string;
  catalogUrl: string;
}): string {
  return JSON.stringify({
    schemaVersion: manifest.schemaVersion,
    catalogVersion: manifest.catalogVersion,
    generatedAt: manifest.generatedAt,
    presetCount: manifest.presetCount,
    sha256: manifest.sha256.toLowerCase(),
    catalogUrl: manifest.catalogUrl
  });
}

export function verifyManifestSignature(
  manifest: RemotePresetsManifest,
  publicKeyPem: string = EMBEDDED_CATALOG_PUBLIC_KEY_PEM
): boolean {
  if (!manifest.signatureEd25519) return false;
  try {
    const payload = Buffer.from(buildManifestSignaturePayload(manifest), 'utf8');
    const signature = Buffer.from(manifest.signatureEd25519, 'base64');
    if (signature.length !== 64) return false;
    return crypto.verify(null, payload, publicKeyPem, signature);
  } catch {
    return false;
  }
}

export function compareCatalogVersions(a: string, b: string): number {
  const partsA = a.split(/[.\-]/).map((n) => Number.parseInt(n, 10));
  const partsB = b.split(/[.\-]/).map((n) => Number.parseInt(n, 10));
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const numA = Number.isFinite(partsA[i]) ? partsA[i]! : 0;
    const numB = Number.isFinite(partsB[i]) ? partsB[i]! : 0;
    if (numA !== numB) return numA - numB;
  }
  return a.localeCompare(b);
}

/**
 * Converts a user-created or user-modified GameProfile into a Level-1 preset override
 * so it takes precedence over both remote cached presets and the embedded catalog.
 */
export function gameProfileToUserOverridePreset(profile: GameProfile): GamePresetDefinition | null {
  if (profile.autoDetected && !profile.userCustomized) {
    return null;
  }
  const executables = profile.executableAliases && profile.executableAliases.length > 0
    ? profile.executableAliases
    : (profile.executableName ? [profile.executableName] : []);
  if (executables.length === 0) {
    return null;
  }
  const presetId = profile.presetId?.trim() || profile.id.trim();
  if (!presetId) return null;

  return {
    presetId,
    name: profile.name,
    category: 'game',
    supportTier: profile.supportTier ?? 'calibrated',
    steamAppId: profile.steamAppId ?? null,
    executables,
    lightbarColor: profile.lightbarColor,
    lightbarBrightnessPercent: profile.lightbarBrightnessPercent,
    speakerVolumePercent: profile.speakerVolumePercent,
    quietMode: profile.quietMode,
    hapticsGainPercent: profile.hapticsGainPercent,
    triggerEffectIntensityPercent: profile.triggerEffectIntensityPercent,
    leftStickRadialDeadzonePercent: profile.leftStickRadialDeadzonePercent,
    rightStickRadialDeadzonePercent: profile.rightStickRadialDeadzonePercent,
    pollingRateMode: profile.pollingRateMode,
    hostPersonaMode: profile.hostPersonaMode
  };
}

/**
 * Hierarchical 3-level merge:
 * Level 1: userOverrides (custom / user-modified profiles — highest priority, never overwritten)
 * Level 2: remotePresets (cached remote catalog, if valid & newer than embedded)
 * Level 3: embeddedPresets (compiled-in GAME_PRESET_CATALOG — offline fallback)
 */
export function mergePresetCatalogs(options: {
  embeddedPresets?: readonly GamePresetDefinition[];
  remotePresets?: readonly GamePresetDefinition[] | null;
  userOverrides?: readonly GamePresetDefinition[];
}): GamePresetDefinition[] {
  const embedded = options.embeddedPresets ?? GAME_PRESET_CATALOG;
  const remote = options.remotePresets ?? [];
  const overrides = options.userOverrides ?? [];

  const mergedById = new Map<string, GamePresetDefinition>();
  for (const preset of embedded) {
    mergedById.set(preset.presetId, preset);
  }
  for (const preset of remote) {
    mergedById.set(preset.presetId, preset);
  }
  for (const override of overrides) {
    mergedById.set(override.presetId, override);
  }
  return [...mergedById.values()];
}

/**
 * Upgrades auto-detected profiles that were not customized by the user
 * whenever the active catalog gains a matching preset (by Steam AppID,
 * executable name/aliases, or normalized title), while keeping linked
 * executables and banners intact.
 */
export function reconcileAutoDetectedProfiles(
  profiles: readonly GameProfile[],
  options: { pinnedProfileId?: string | null } = {}
): {
  profiles: GameProfile[];
  upgradedCount: number;
  matches: GamePresetMatchLogEntry[];
} {
  let upgradedCount = 0;
  const matches: GamePresetMatchLogEntry[] = [];
  const next = profiles.map((profile) => {
    if (!profile.autoDetected || profile.userCustomized) {
      return profile;
    }
    if (profile.sourceKind === 'auto-rom' || profile.sourceKind === 'auto-recomp') {
      return profile;
    }
    if (options.pinnedProfileId && profile.id === options.pinnedProfileId) {
      return profile;
    }

    let match: GamePresetDefinition | undefined;
    let matchedRule: GamePresetMatchRuleKind | null = null;
    let matchedValue = '';
    if (profile.steamAppId) {
      match = matchGamePresetByAppId(profile.steamAppId);
      if (match) {
        matchedRule = 'steam-app-id';
        matchedValue = profile.steamAppId;
      }
    }
    if (!match && profile.executableName) {
      match = matchGamePresetByExecutable(profile.executableName);
      if (match) {
        matchedRule = 'executable-name';
        matchedValue = profile.executableName;
      }
    }
    if (!match && profile.executableAliases) {
      for (const alias of profile.executableAliases) {
        match = matchGamePresetByExecutable(alias);
        if (match) {
          matchedRule = 'executable-alias';
          matchedValue = alias;
          break;
        }
      }
    }
    if (!match) {
      match = matchGamePresetByTitle(profile.name);
      if (match) {
        matchedRule = 'normalized-title';
        matchedValue = profile.name;
      }
    }
    if (!match || !matchedRule) {
      return profile;
    }

    const nextAliases = match.executables.length > 1
      ? [...new Set([...(profile.executableAliases ?? []), ...match.executables])]
      : profile.executableAliases;

    const changed =
      profile.presetId !== match.presetId
      || profile.supportTier !== match.supportTier
      || profile.lightbarColor !== match.lightbarColor
      || profile.lightbarBrightnessPercent !== match.lightbarBrightnessPercent
      || profile.speakerVolumePercent !== match.speakerVolumePercent
      || profile.quietMode !== match.quietMode
      || profile.hapticsGainPercent !== match.hapticsGainPercent
      || profile.triggerEffectIntensityPercent !== match.triggerEffectIntensityPercent
      || profile.leftStickRadialDeadzonePercent !== match.leftStickRadialDeadzonePercent
      || profile.rightStickRadialDeadzonePercent !== match.rightStickRadialDeadzonePercent
      || profile.pollingRateMode !== match.pollingRateMode
      || profile.hostPersonaMode !== match.hostPersonaMode;

    if (!changed) {
      return profile;
    }

    upgradedCount += 1;
    matches.push({
      timestamp: new Date().toISOString(),
      rule: matchedRule,
      matchedValue,
      profileId: profile.id,
      profileName: profile.name,
      presetId: match.presetId,
      source: 'catalog-reconcile'
    });
    return {
      ...profile,
      presetId: match.presetId,
      supportTier: match.supportTier,
      steamAppId: profile.steamAppId ?? match.steamAppId,
      executableName: profile.executableName ?? match.executables[0] ?? null,
      ...(nextAliases && nextAliases.length > 0 ? { executableAliases: nextAliases } : {}),
      lightbarColor: match.lightbarColor,
      lightbarBrightnessPercent: match.lightbarBrightnessPercent,
      speakerVolumePercent: match.speakerVolumePercent,
      quietMode: match.quietMode,
      hapticsGainPercent: match.hapticsGainPercent,
      triggerEffectIntensityPercent: match.triggerEffectIntensityPercent,
      leftStickRadialDeadzonePercent: match.leftStickRadialDeadzonePercent,
      rightStickRadialDeadzonePercent: match.rightStickRadialDeadzonePercent,
      pollingRateMode: match.pollingRateMode,
      hostPersonaMode: match.hostPersonaMode
    };
  });

  return { profiles: next, upgradedCount, matches };
}

function writeFileAtomic(targetPath: string, content: string): void {
  writeFileAtomicSync(targetPath, content);
}

export class PresetCatalogUpdater {
  private readonly cachePath: string;
  private readonly metaPath: string;
  private readonly lastKnownGoodCachePath: string;
  private readonly lastKnownGoodMetaPath: string;
  private readonly manifestUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly publicKeyPem: string;
  private readonly requireManifestSignature: boolean;
  private readonly getAutoCheckEnabled: () => boolean;
  private readonly getUserProfiles: () => readonly GameProfile[];
  private readonly getPinnedActiveProfileId: () => string | null;
  private readonly onDeferredCatalogReload?: (pinnedProfileId: string) => void;
  private readonly onCatalogUpdated?: (status: PresetCatalogStatus) => void;

  private activeRemotePresets: GamePresetDefinition[] | null = null;
  private activeVersion: string = EMBEDDED_CATALOG_VERSION;
  private activeSource: PresetCatalogSource = 'embedded';
  private activeCount: number = GAME_PRESET_CATALOG.length;
  private cachedMeta: PresetCacheMeta | null = null;
  private checking = false;
  private lastCheckedAt: string | null = null;
  private lastError: string | null = null;
  private availableVersion: string | null = null;

  constructor(options: PresetCatalogUpdaterOptions) {
    this.cachePath = path.join(options.cacheDir, 'presets-cache.json');
    this.metaPath = path.join(options.cacheDir, 'presets-cache-meta.json');
    this.lastKnownGoodCachePath = path.join(options.cacheDir, 'presets-cache.lkg.json');
    this.lastKnownGoodMetaPath = path.join(options.cacheDir, 'presets-cache-meta.lkg.json');
    this.manifestUrl = options.manifestUrl
      || process.env.DS5_PRESETS_MANIFEST_URL
      || DEFAULT_PRESETS_MANIFEST_URL;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? PRESET_CATALOG_FETCH_TIMEOUT_MS;
    this.maxBytes = options.maxBytes ?? PRESET_CATALOG_MAX_BYTES;
    this.publicKeyPem = options.publicKeyPem ?? EMBEDDED_CATALOG_PUBLIC_KEY_PEM;
    this.requireManifestSignature = options.requireManifestSignature ?? true;
    this.getAutoCheckEnabled = options.getAutoCheckEnabled ?? (() => true);
    this.getUserProfiles = options.getUserProfiles ?? (() => []);
    this.getPinnedActiveProfileId = options.getPinnedActiveProfileId ?? (() => null);
    this.onDeferredCatalogReload = options.onDeferredCatalogReload;
    this.onCatalogUpdated = options.onCatalogUpdated;
  }

  getStatus(): PresetCatalogStatus {
    return {
      activeVersion: this.activeVersion,
      presetCount: this.activeCount,
      source: this.activeSource,
      autoCheckEnabled: this.getAutoCheckEnabled(),
      checking: this.checking,
      lastCheckedAt: this.lastCheckedAt,
      lastError: this.lastError,
      availableVersion: this.availableVersion
    };
  }

  private loadValidatedCacheFrom(
    cacheFilePath: string,
    metaFilePath: string
  ): { presets: GamePresetDefinition[]; meta: PresetCacheMeta; rawCatalog: string } | null {
    try {
      if (!fs.existsSync(metaFilePath) || !fs.existsSync(cacheFilePath)) {
        return null;
      }
      const metaRaw = JSON.parse(fs.readFileSync(metaFilePath, 'utf8')) as Partial<PresetCacheMeta>;
      const catalogRaw = fs.readFileSync(cacheFilePath, 'utf8');
      const actualHash = crypto.createHash('sha256').update(catalogRaw, 'utf8').digest('hex');

      if (
        typeof metaRaw.catalogVersion !== 'string'
        || typeof metaRaw.sha256 !== 'string'
        || actualHash !== metaRaw.sha256.toLowerCase()
        || compareCatalogVersions(metaRaw.catalogVersion, EMBEDDED_CATALOG_VERSION) <= 0
      ) {
        return null;
      }

      const parsed = this.parseAndValidateCatalog(catalogRaw);
      if (!parsed || parsed.length === 0) {
        return null;
      }
      if (typeof metaRaw.presetCount === 'number' && parsed.length !== metaRaw.presetCount) {
        return null;
      }

      return {
        presets: parsed,
        rawCatalog: catalogRaw,
        meta: {
          catalogVersion: metaRaw.catalogVersion,
          sha256: metaRaw.sha256.toLowerCase(),
          etag: typeof metaRaw.etag === 'string' ? metaRaw.etag : null,
          updatedAt: typeof metaRaw.updatedAt === 'string' ? metaRaw.updatedAt : new Date().toISOString(),
          presetCount: parsed.length
        }
      };
    } catch {
      return null;
    }
  }

  private activateValidatedCache(loaded: { presets: GamePresetDefinition[]; meta: PresetCacheMeta }): void {
    this.activeRemotePresets = loaded.presets;
    this.activeVersion = loaded.meta.catalogVersion;
    this.activeSource = 'cache-up-to-date';
    this.cachedMeta = loaded.meta;
    this.applyMergedCatalog();
  }

  rollbackToLastKnownGood(): PresetCatalogStatus {
    const lkg = this.loadValidatedCacheFrom(this.lastKnownGoodCachePath, this.lastKnownGoodMetaPath);
    if (lkg) {
      writeFileAtomic(this.cachePath, lkg.rawCatalog);
      writeFileAtomic(this.metaPath, JSON.stringify(lkg.meta, null, 2) + '\n');
      this.activateValidatedCache(lkg);
      this.emitStatus();
      return this.getStatus();
    }

    this.activeRemotePresets = null;
    this.activeVersion = EMBEDDED_CATALOG_VERSION;
    this.activeSource = 'embedded';
    this.cachedMeta = null;
    this.applyMergedCatalog();
    this.emitStatus();
    return this.getStatus();
  }

  initialize(): PresetCatalogStatus {
    const primary = this.loadValidatedCacheFrom(this.cachePath, this.metaPath);
    if (primary) {
      this.activateValidatedCache(primary);
      return this.getStatus();
    }

    // Primary cache missing/corrupt: atomically roll back to last-known-good or embedded.
    return this.rollbackToLastKnownGood();
  }

  applyMergedCatalog(): void {
    const pinnedProfileId = this.getPinnedActiveProfileId();
    const userOverrides = this.getUserProfiles()
      .map(gameProfileToUserOverridePreset)
      .filter((p): p is GamePresetDefinition => p !== null);

    if (pinnedProfileId !== null) {
      this.onDeferredCatalogReload?.(pinnedProfileId);
    }

    const merged = mergePresetCatalogs({
      embeddedPresets: GAME_PRESET_CATALOG,
      remotePresets: this.activeRemotePresets,
      userOverrides
    });
    this.activeCount = merged.length;
    setActiveGamePresetCatalog(merged);
  }

  private verifyAndApplyCatalog(
    manifest: RemotePresetsManifest,
    catalogText: string,
    etag: string | null
  ): void {
    if (this.requireManifestSignature && !verifyManifestSignature(manifest, this.publicKeyPem)) {
      throw new Error(
        'Preset catalog signature verification (Ed25519) failed. Please update the application to the latest version and try again.'
      );
    }

    const actualHash = crypto.createHash('sha256').update(catalogText, 'utf8').digest('hex');
    if (actualHash !== manifest.sha256) {
      throw new Error(
        'Preset catalog integrity check (SHA-256) failed. Check your internet connection and try again.'
      );
    }

    const validatedPresets = this.parseAndValidateCatalog(catalogText);
    if (!validatedPresets || validatedPresets.length === 0) {
      throw new Error('The remote preset catalog contained no valid entries. Please try again later.');
    }
    if (validatedPresets.length !== manifest.presetCount) {
      throw new Error(
        `The remote preset catalog archive is incomplete (expected ${manifest.presetCount}, got ${validatedPresets.length}). Check your internet connection and try again.`
      );
    }

    const meta: PresetCacheMeta = {
      catalogVersion: manifest.catalogVersion,
      sha256: manifest.sha256,
      etag,
      updatedAt: new Date().toISOString(),
      presetCount: validatedPresets.length
    };
    const metaJson = JSON.stringify(meta, null, 2) + '\n';

    writeFileAtomic(this.cachePath, catalogText);
    writeFileAtomic(this.metaPath, metaJson);
    writeFileAtomic(this.lastKnownGoodCachePath, catalogText);
    writeFileAtomic(this.lastKnownGoodMetaPath, metaJson);

    this.activeRemotePresets = validatedPresets;
    this.activeVersion = manifest.catalogVersion;
    this.activeSource = 'cache-up-to-date';
    this.availableVersion = null;
    this.cachedMeta = meta;
    this.applyMergedCatalog();
  }

  applyLocalCatalogUpdate(manifestText: string, catalogText: string): PresetCatalogStatus {
    this.lastError = null;
    try {
      let parsedManifest: unknown;
      try {
        parsedManifest = JSON.parse(manifestText);
      } catch {
        throw new Error('The selected local preset catalog manifest is invalid.');
      }
      const manifest = validateRemoteManifest(parsedManifest);
      if (!manifest) {
        throw new Error('The selected local preset catalog manifest is invalid.');
      }
      this.verifyAndApplyCatalog(manifest, catalogText, null);
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
    }
    this.emitStatus();
    return this.getStatus();
  }

  async checkForUpdates(): Promise<PresetCatalogStatus> {
    if (this.checking) {
      return this.getStatus();
    }
    this.checking = true;
    this.lastError = null;
    this.emitStatus();

    try {
      const headers: Record<string, string> = {};
      if (this.cachedMeta?.etag) {
        headers['If-None-Match'] = this.cachedMeta.etag;
      }

      const manifestResp = await this.fetchWithTimeout(this.manifestUrl, headers);
      this.lastCheckedAt = new Date().toISOString();

      if (manifestResp.status === 304) {
        this.availableVersion = null;
        if (this.activeRemotePresets) {
          this.activeSource = 'cache-up-to-date';
        }
      } else {
        const manifestText = await this.readResponseTextWithLimit(manifestResp);
        let parsedManifest: unknown;
        try {
          parsedManifest = JSON.parse(manifestText);
        } catch {
          throw new Error(
            'The remote preset catalog manifest is invalid. Please update the application or try again later.'
          );
        }
        const manifest = validateRemoteManifest(parsedManifest);
        if (!manifest) {
          throw new Error(
            'The remote preset catalog manifest is invalid. Please update the application or try again later.'
          );
        }
        if (this.requireManifestSignature && !verifyManifestSignature(manifest, this.publicKeyPem)) {
          throw new Error(
            'Preset catalog signature verification (Ed25519) failed. Please update the application to the latest version and try again.'
          );
        }

        const isSameVersion = compareCatalogVersions(manifest.catalogVersion, this.activeVersion) <= 0;
        const isSameHash = this.cachedMeta?.sha256 === manifest.sha256;
        if (isSameVersion && (this.activeSource === 'embedded' || isSameHash)) {
          this.availableVersion = null;
        } else {
          this.availableVersion = manifest.catalogVersion;
          const catalogUrl = new URL(manifest.catalogUrl, this.manifestUrl).toString();
          const catalogResp = await this.fetchWithTimeout(catalogUrl);
          const catalogText = await this.readResponseTextWithLimit(catalogResp);

          const etag = manifestResp.headers?.get('etag') ?? null;
          this.verifyAndApplyCatalog(manifest, catalogText, etag);
        }
      }
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
    } finally {
      this.checking = false;
      this.emitStatus();
    }
    return this.getStatus();
  }

  private parseAndValidateCatalog(rawText: string): GamePresetDefinition[] | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return null;
    }
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === 'object' && Array.isArray((parsed as { presets?: unknown }).presets)
        ? (parsed as { presets: unknown[] }).presets
        : null);
    if (!list) return null;

    const validated: GamePresetDefinition[] = [];
    for (const item of list) {
      const entry = validateRemotePresetEntry(item);
      if (!entry) {
        return null;
      }
      validated.push(entry);
    }
    return validated;
  }

  private async fetchWithTimeout(url: string, headers: Record<string, string> = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url, {
        headers,
        signal: controller.signal
      });
      if (!response.ok && response.status !== 304) {
        throw new Error(
          `Could not download the preset catalog (HTTP ${response.status}). Check your internet connection and try again.`
        );
      }
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Preset catalog download timed out. Check your internet connection and try again.');
      }
      if (error instanceof Error && error.message.startsWith('Could not download the preset catalog (HTTP ')) {
        throw error;
      }
      throw new Error('Could not download the preset catalog. Check your internet connection and try again.');
    } finally {
      clearTimeout(timer);
    }
  }

  private async readResponseTextWithLimit(response: Response): Promise<string> {
    const contentLengthHeader = response.headers?.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredBytes) && declaredBytes > this.maxBytes) {
        throw new Error(`Preset catalog download exceeded the maximum allowed size (${this.maxBytes} bytes).`);
      }
    }
    let buffer: Buffer;
    try {
      buffer = Buffer.from(await response.arrayBuffer());
    } catch {
      throw new Error('Could not download the preset catalog. Check your internet connection and try again.');
    }
    if (buffer.byteLength > this.maxBytes) {
      throw new Error(`Preset catalog download exceeded the maximum allowed size (${this.maxBytes} bytes).`);
    }
    return buffer.toString('utf8');
  }

  private emitStatus(): void {
    this.onCatalogUpdated?.(this.getStatus());
  }
}
