import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AtomicWriteOptions {
  mode?: number;
}

export interface LkgBackupOptions extends AtomicWriteOptions {
  validateExisting?: (content: Buffer) => boolean;
}

export function lkgBackupPath(targetPath: string): string {
  return `${targetPath}.lkg`;
}

/**
 * Preserves the current target file as a `.lkg` (last-known-good) atomic backup
 * before overwriting a critical configuration file.
 */
export function preserveLastKnownGoodSync(
  targetPath: string,
  options: LkgBackupOptions = {}
): boolean {
  if (!fs.existsSync(targetPath)) {
    return false;
  }
  const existing = fs.readFileSync(targetPath);
  if (existing.byteLength === 0) {
    return false;
  }
  if (options.validateExisting && !options.validateExisting(existing)) {
    return false;
  }
  writeFileAtomicSync(lkgBackupPath(targetPath), existing, { mode: options.mode });
  return true;
}

/**
 * Atomically preserves a `.lkg` backup of the previous valid configuration (if any)
 * and then atomically writes the new configuration to `targetPath`.
 */
export function writeCriticalConfigWithLkgSync(
  targetPath: string,
  data: string | Uint8Array,
  options: LkgBackupOptions = {}
): void {
  preserveLastKnownGoodSync(targetPath, options);
  writeFileAtomicSync(targetPath, data, { mode: options.mode });
}

/**
 * Reads the `.lkg` backup for `targetPath` if present and valid.
 */
export function readLastKnownGoodSync(
  targetPath: string,
  validate?: (content: Buffer) => boolean
): Buffer | null {
  const backupPath = lkgBackupPath(targetPath);
  if (!fs.existsSync(backupPath)) {
    return null;
  }
  try {
    const content = fs.readFileSync(backupPath);
    if (content.byteLength === 0) {
      return null;
    }
    if (validate && !validate(content)) {
      return null;
    }
    return content;
  } catch {
    return null;
  }
}

export interface JsonLkgLoadResult<T> {
  value: T;
  source: 'primary' | 'lkg';
}

/**
 * Loads and structurally validates a JSON configuration file at startup.
 * If the primary file is truncated, corrupt, or fails structural validation,
 * quarantines/notifies via `onCorruptPrimary` and automatically falls back to `.lkg`.
 */
export function loadJsonWithLkgFallbackSync<T>(
  targetPath: string,
  validateStructure: (parsed: unknown) => parsed is T,
  onCorruptPrimary?: (corruptPath: string) => void
): JsonLkgLoadResult<T> | null {
  if (fs.existsSync(targetPath)) {
    try {
      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (validateStructure(parsed)) {
        return { value: parsed, source: 'primary' };
      }
    } catch {
      // Fall through to corrupt handling and LKG fallback.
    }
    onCorruptPrimary?.(targetPath);
  }

  const backupPath = lkgBackupPath(targetPath);
  if (fs.existsSync(backupPath)) {
    try {
      const lkgRaw = fs.readFileSync(backupPath, 'utf8');
      const lkgParsed: unknown = JSON.parse(lkgRaw);
      if (validateStructure(lkgParsed)) {
        return { value: lkgParsed, source: 'lkg' };
      }
    } catch {
      // LKG is also unusable; caller will fall back to defaults.
    }
  }

  return null;
}

/**
 * Atomically writes a configuration, profile, or local cache file using
 * temp file creation + fsync + rename, with no direct-write fallback.
 */
export function writeFileAtomicSync(
  targetPath: string,
  data: string | Uint8Array,
  options: AtomicWriteOptions = {}
): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const suffix = `${process.pid}.${Date.now()}.${crypto.randomUUID()}`;
  const temporaryPath = path.join(dir, `.${path.basename(targetPath)}.${suffix}.tmp`);
  const mode = options.mode ?? 0o666;
  const descriptor = fs.openSync(temporaryPath, 'wx', mode);
  try {
    try {
      if (typeof data === 'string') {
        fs.writeFileSync(descriptor, data, 'utf8');
      } else {
        fs.writeFileSync(descriptor, data);
      }
      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }
    fs.renameSync(temporaryPath, targetPath);
  } catch (error) {
    try {
      fs.rmSync(temporaryPath, { force: true });
    } catch {
      // Best-effort cleanup of failed temp file.
    }
    throw error;
  }
}
