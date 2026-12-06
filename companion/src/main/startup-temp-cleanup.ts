import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_CLEANUP_SUBDIRS = [
  'presets-cache',
  'backups',
  'thumbnails',
  'game-banners',
  'logs'
] as const;

export interface StartupTempCleanupOptions {
  rootDir: string;
  subDirs?: readonly string[];
  minAgeMs?: number;
  nowMs?: number;
}

export interface StartupTempCleanupError {
  path: string;
  message: string;
}

export interface StartupTempCleanupResult {
  scannedDirs: number;
  removedFiles: string[];
  skippedFiles: string[];
  errors: StartupTempCleanupError[];
}

export function isOrphanTempFileName(fileName: string): boolean {
  if (!fileName) {
    return false;
  }
  const lower = fileName.toLowerCase();
  return lower.endsWith('.tmp') || fileName.startsWith('.write-probe-');
}

function targetDirectories(rootDir: string, subDirs?: readonly string[]): string[] {
  const subs = subDirs ?? DEFAULT_CLEANUP_SUBDIRS;
  const dirs = [rootDir];
  for (const sub of subs) {
    if (sub && !path.isAbsolute(sub)) {
      dirs.push(path.join(rootDir, sub));
    }
  }
  return dirs;
}

export function cleanupOrphanTempFilesSync(
  options: StartupTempCleanupOptions
): StartupTempCleanupResult {
  const result: StartupTempCleanupResult = {
    scannedDirs: 0,
    removedFiles: [],
    skippedFiles: [],
    errors: []
  };

  if (!options.rootDir) {
    return result;
  }

  const minAgeMs = Math.max(0, options.minAgeMs ?? 0);
  const nowMs = options.nowMs ?? Date.now();

  for (const dir of targetDirectories(options.rootDir, options.subDirs)) {
    let entries: fs.Dirent[];
    try {
      if (!fs.existsSync(dir)) {
        continue;
      }
      entries = fs.readdirSync(dir, { withFileTypes: true });
      result.scannedDirs += 1;
    } catch (error) {
      result.errors.push({
        path: dir,
        message: error instanceof Error ? error.message : String(error)
      });
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !isOrphanTempFileName(entry.name)) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      try {
        if (minAgeMs > 0) {
          const stat = fs.statSync(fullPath);
          if (nowMs - stat.mtimeMs < minAgeMs) {
            result.skippedFiles.push(fullPath);
            continue;
          }
        }
        fs.rmSync(fullPath, { force: true });
        result.removedFiles.push(fullPath);
      } catch (error) {
        result.errors.push({
          path: fullPath,
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }

  return result;
}

export async function cleanupOrphanTempFilesAsync(
  options: StartupTempCleanupOptions
): Promise<StartupTempCleanupResult> {
  const result: StartupTempCleanupResult = {
    scannedDirs: 0,
    removedFiles: [],
    skippedFiles: [],
    errors: []
  };

  if (!options.rootDir) {
    return result;
  }

  const minAgeMs = Math.max(0, options.minAgeMs ?? 0);
  const nowMs = options.nowMs ?? Date.now();

  for (const dir of targetDirectories(options.rootDir, options.subDirs)) {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
      result.scannedDirs += 1;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT') {
        continue;
      }
      result.errors.push({
        path: dir,
        message: error instanceof Error ? error.message : String(error)
      });
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !isOrphanTempFileName(entry.name)) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      try {
        if (minAgeMs > 0) {
          const stat = await fs.promises.stat(fullPath);
          if (nowMs - stat.mtimeMs < minAgeMs) {
            result.skippedFiles.push(fullPath);
            continue;
          }
        }
        await fs.promises.rm(fullPath, { force: true });
        result.removedFiles.push(fullPath);
      } catch (error) {
        result.errors.push({
          path: fullPath,
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }

  return result;
}
