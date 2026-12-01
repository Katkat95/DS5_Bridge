import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { GameProfile } from '../shared/types';
import { redactLocalPaths } from './app-paths-provider';

export const PROFILE_EXPORT_SCHEMA_VERSION = 1;
export const MIN_REQUIRED_FREE_BYTES = 5 * 1024 * 1024; // 5 MiB
export const MAX_AUTO_BACKUPS = 3;

/**
 * Simple async mutex (SemaphoreSlim(1, 1) equivalent in TypeScript)
 * to prevent concurrent I/O races and double-click corruption.
 */
export class AsyncMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.queue.push(resolve);
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next();
    } else {
      this.locked = false;
    }
  }
}

export function sanitizeFileName(name: string, fallback = 'ds5-profile'): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

export interface SanitizedProfileExport {
  schemaVersion: number;
  exportedAt: string;
  profile: {
    name: string;
    presetId: string | null;
    supportTier: 'native' | 'calibrated' | null;
    lightbarColor: string;
    lightbarBrightnessPercent: number;
    speakerVolumePercent: number;
    quietMode: boolean;
    hapticsGainPercent: number;
    triggerEffectIntensityPercent: number;
    leftStickRadialDeadzonePercent: number;
    rightStickRadialDeadzonePercent: number;
    pollingRateMode: string;
    hostPersonaMode: string | null;
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Exports a profile without any local disk paths, usernames, Steam library paths,
 * or machine identifiers.
 */
export function buildSanitizedProfileExport(profile: GameProfile): SanitizedProfileExport {
  return {
    schemaVersion: PROFILE_EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: {
      name: redactLocalPaths(profile.name),
      presetId: profile.presetId ?? null,
      supportTier: profile.supportTier ?? null,
      lightbarColor: /^#[0-9a-fA-F]{6}$/.test(profile.lightbarColor) ? profile.lightbarColor : '#3B82F6',
      lightbarBrightnessPercent: clampInt(profile.lightbarBrightnessPercent, 0, 100, 80),
      speakerVolumePercent: clampInt(profile.speakerVolumePercent, 0, 100, 75),
      quietMode: Boolean(profile.quietMode),
      hapticsGainPercent: clampInt(profile.hapticsGainPercent, 0, 200, 100),
      triggerEffectIntensityPercent: clampInt(profile.triggerEffectIntensityPercent, 0, 100, 100),
      leftStickRadialDeadzonePercent: clampInt(profile.leftStickRadialDeadzonePercent, 0, 50, 0),
      rightStickRadialDeadzonePercent: clampInt(profile.rightStickRadialDeadzonePercent, 0, 50, 0),
      pollingRateMode: profile.pollingRateMode,
      hostPersonaMode: profile.hostPersonaMode ?? null
    }
  };
}

/**
 * Builds an anonymized clipboard summary (zero local paths or personal data).
 */
export function buildAnonymizedProfileSummary(profile: GameProfile): string {
  const sanitized = buildSanitizedProfileExport(profile);
  return JSON.stringify(sanitized.profile, null, 2);
}

export interface ProfileImportValidationResult {
  ok: boolean;
  newerSchemaWarning: boolean;
  error?: string;
  preview?: SanitizedProfileExport['profile'];
}

export function validateAndClampImportedProfile(rawJson: string): ProfileImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, newerSchemaWarning: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, newerSchemaWarning: false, error: 'Root must be a JSON object.' };
  }

  const root = parsed as Record<string, unknown>;
  const schemaVersion = typeof root.schemaVersion === 'number' ? root.schemaVersion : 1;
  const newerSchemaWarning = schemaVersion > PROFILE_EXPORT_SCHEMA_VERSION;
  const src = (root.profile && typeof root.profile === 'object'
    ? root.profile
    : root) as Record<string, unknown>;

  if (typeof src.name !== 'string' || src.name.trim().length === 0) {
    return { ok: false, newerSchemaWarning, error: 'Profile name is required.' };
  }

  const polling = src.pollingRateMode === '250' || src.pollingRateMode === '500' || src.pollingRateMode === '1000'
    ? src.pollingRateMode
    : '1000';

  const persona = src.hostPersonaMode === 'dualsense'
    || src.hostPersonaMode === 'dualsense-edge'
    || src.hostPersonaMode === 'ds4'
    || src.hostPersonaMode === 'xbox'
    ? src.hostPersonaMode
    : null;

  return {
    ok: true,
    newerSchemaWarning,
    preview: {
      name: redactLocalPaths(src.name.trim()).slice(0, 120),
      presetId: typeof src.presetId === 'string' ? src.presetId.slice(0, 80) : null,
      supportTier: src.supportTier === 'native' || src.supportTier === 'calibrated' ? src.supportTier : null,
      lightbarColor: typeof src.lightbarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.lightbarColor)
        ? src.lightbarColor
        : '#3B82F6',
      lightbarBrightnessPercent: clampInt(src.lightbarBrightnessPercent, 0, 100, 80),
      speakerVolumePercent: clampInt(src.speakerVolumePercent, 0, 100, 75),
      quietMode: Boolean(src.quietMode),
      hapticsGainPercent: clampInt(src.hapticsGainPercent, 0, 200, 100),
      triggerEffectIntensityPercent: clampInt(src.triggerEffectIntensityPercent, 0, 100, 100),
      leftStickRadialDeadzonePercent: clampInt(src.leftStickRadialDeadzonePercent, 0, 50, 0),
      rightStickRadialDeadzonePercent: clampInt(src.rightStickRadialDeadzonePercent, 0, 50, 0),
      pollingRateMode: polling,
      hostPersonaMode: persona
    }
  };
}

export function checkSufficientFreeSpace(targetDir: string, requiredBytes = MIN_REQUIRED_FREE_BYTES): boolean {
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    const stats = fs.statfsSync(targetDir);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    return freeBytes >= requiredBytes;
  } catch {
    return false;
  }
}

export function quarantineCorruptFile(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const corruptPath = `${filePath}.${stamp}.corrupt`;
    fs.renameSync(filePath, corruptPath);
    return corruptPath;
  } catch {
    return null;
  }
}

export function writeFileAtomic(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(dir, `${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, filePath);
}

export interface BackupMetadata {
  fileName: string;
  filePath: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  isPreRestoreRollback: boolean;
}

export class BackupManager {
  private readonly mutex = new AsyncMutex();

  constructor(private readonly backupsDir: string) {}

  async createBackup(settingsJson: string, isPreRestoreRollback = false): Promise<BackupMetadata> {
    return this.mutex.runExclusive(() => {
      if (!checkSufficientFreeSpace(this.backupsDir)) {
        throw new Error('Insufficient free disk space (minimum 5 MB required).');
      }
      fs.mkdirSync(this.backupsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const prefix = isPreRestoreRollback ? 'pre-restore-rollback' : 'auto-backup';
      const fileName = `${prefix}-${stamp}.json`;
      const filePath = path.join(this.backupsDir, fileName);
      writeFileAtomic(filePath, settingsJson);
      this.rotateAutoBackups();
      const sha256 = crypto.createHash('sha256').update(settingsJson, 'utf8').digest('hex');
      return {
        fileName,
        filePath,
        createdAt: new Date().toISOString(),
        sizeBytes: Buffer.byteLength(settingsJson, 'utf8'),
        sha256,
        isPreRestoreRollback
      };
    });
  }

  async restoreWithRollback(backupFilePath: string, currentSettingsJson: string, targetSettingsPath: string): Promise<{
    restoredJson: string;
    rollbackBackup: BackupMetadata;
  }> {
    return this.mutex.runExclusive(async () => {
      const restoredJson = fs.readFileSync(backupFilePath, 'utf8');
      JSON.parse(restoredJson); // Validate JSON before touching target
      const rollbackBackup = await this.createBackupUnlocked(currentSettingsJson, true);
      writeFileAtomic(targetSettingsPath, restoredJson);
      return { restoredJson, rollbackBackup };
    });
  }

  private createBackupUnlocked(settingsJson: string, isPreRestoreRollback: boolean): BackupMetadata {
    if (!checkSufficientFreeSpace(this.backupsDir)) {
      throw new Error('Insufficient free disk space (minimum 5 MB required).');
    }
    fs.mkdirSync(this.backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const prefix = isPreRestoreRollback ? 'pre-restore-rollback' : 'auto-backup';
    const fileName = `${prefix}-${stamp}.json`;
    const filePath = path.join(this.backupsDir, fileName);
    writeFileAtomic(filePath, settingsJson);
    this.rotateAutoBackups();
    const sha256 = crypto.createHash('sha256').update(settingsJson, 'utf8').digest('hex');
    return {
      fileName,
      filePath,
      createdAt: new Date().toISOString(),
      sizeBytes: Buffer.byteLength(settingsJson, 'utf8'),
      sha256,
      isPreRestoreRollback
    };
  }

  rotateAutoBackups(): void {
    try {
      const entries = fs.readdirSync(this.backupsDir)
        .filter((name) => name.startsWith('auto-backup-') && name.endsWith('.json'))
        .sort()
        .reverse();
      for (const stale of entries.slice(MAX_AUTO_BACKUPS)) {
        fs.rmSync(path.join(this.backupsDir, stale), { force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function getFileLastWriteUtcMs(filePath: string): number | null {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return null;
  }
}
