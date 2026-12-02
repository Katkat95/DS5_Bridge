import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AtomicWriteOptions {
  mode?: number;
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
