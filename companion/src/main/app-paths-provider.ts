import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type AppStorageMode = 'portable' | 'standard';

export interface AppPathsResolutionOptions {
  execPath?: string;
  appDataPath?: string;
  tempDir?: string;
  appName?: string;
  existsSync?: (targetPath: string) => boolean;
  canWriteDir?: (dirPath: string) => boolean;
}

export interface AppPathsSnapshot {
  mode: AppStorageMode;
  appDir: string;
  dataDir: string;
  settingsFile: string;
  backupsDir: string;
  thumbnailsDir: string;
  logsDir: string;
  presetsCacheDir: string;
  portableFlagPath: string;
  portableDataDirPath: string;
  runningFromTempArchive: boolean;
  writeAccessOk: boolean;
}

const DEFAULT_APP_NAME = 'DS5 Bridge';
const PORTABLE_FLAG_FILE = 'portable.flag';
const PORTABLE_DATA_DIR = 'data';

function defaultCanWriteDir(dirPath: string): boolean {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', 'utf8');
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

function pathImplFor(samplePath: string): typeof path {
  return /^[A-Za-z]:[\\/]|^\\\\/.test(samplePath) ? path.win32 : path;
}

export function isTempArchivePath(targetPath: string, tempDir = os.tmpdir()): boolean {
  const p = pathImplFor(targetPath);
  const normalizedTarget = p.resolve(targetPath).toLowerCase();
  const normalizedTemp = p.resolve(tempDir).toLowerCase();
  if (normalizedTarget.startsWith(normalizedTemp)) {
    return true;
  }
  // Common Windows archive extraction temp patterns (7z, WinRAR, Explorer zip preview)
  return /[\\/](temp|tmp)[\\/](?:7z|rar\$|wz|temp\d+_|.*DS5_Bridge.*\.zip)/i.test(normalizedTarget);
}

/**
 * Redacts local filesystem paths, usernames, and machine-specific prefixes
 * so logs, diagnostic reports, exported profiles, and clipboard summaries
 * never leak personal information.
 */
export function redactLocalPaths(input: string): string {
  if (!input) return input;
  return input
    // Windows user profile paths: C:\Users\Someone\... -> <USER_DIR>\...
    .replace(/[A-Za-z]:\\Users\\[^\\/:*?"<>|\r\n]+/gi, '<USER_DIR>')
    // Other Windows drive paths: D:\Folder\Sub -> <LOCAL_PATH>
    .replace(/[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\)*[^\\/:*?"<>|\r\n]*/g, '<LOCAL_PATH>')
    // Windows UNC network share paths: \\host\share\... -> <UNC_PATH>
    .replace(/\\\\[^\\/:*?"<>|\r\n]+\\[^\\/:*?"<>|\r\n]+(?:\\[^\\/:*?"<>|\r\n]*)*/g, '<UNC_PATH>')
    // POSIX home & temp paths: /Users/someone/..., /home/someone/..., /var/folders/...
    .replace(/\/(?:Users|home)\/[^/\s:]+(?:\/[^\s:]*)?/g, '<USER_DIR>')
    .replace(/\/var\/folders\/[^\s:]*/g, '<TEMP_DIR>');
}

/**
 * Single source of truth for application data paths (Portable vs Standard %AppData%).
 * Shared across profile storage, backups, local thumbnails, preset cache, and rotating logs.
 */
export class AppPathsProvider {
  private readonly snapshot: AppPathsSnapshot;

  constructor(options: AppPathsResolutionOptions = {}) {
    const execPath = options.execPath ?? process.execPath;
    const p = pathImplFor(execPath);
    const appDir = p.dirname(p.resolve(execPath));
    const appName = options.appName ?? DEFAULT_APP_NAME;
    const exists = options.existsSync ?? fs.existsSync;
    const canWrite = options.canWriteDir ?? defaultCanWriteDir;
    const tempDir = options.tempDir ?? os.tmpdir();

    const portableFlagPath = p.join(appDir, PORTABLE_FLAG_FILE);
    const portableDataDirPath = p.join(appDir, PORTABLE_DATA_DIR);
    const isPortable = exists(portableFlagPath) || exists(portableDataDirPath);

    const standardBase = options.appDataPath
      ?? process.env.APPDATA
      ?? p.join(os.homedir(), 'AppData', 'Roaming');

    const dataDir = isPortable
      ? portableDataDirPath
      : p.join(standardBase, appName);

    const runningFromTempArchive = isTempArchivePath(appDir, tempDir);
    const writeAccessOk = !runningFromTempArchive && canWrite(dataDir);

    this.snapshot = {
      mode: isPortable ? 'portable' : 'standard',
      appDir,
      dataDir,
      settingsFile: p.join(dataDir, 'settings.json'),
      backupsDir: p.join(dataDir, 'backups'),
      thumbnailsDir: p.join(dataDir, 'thumbnails'),
      logsDir: p.join(dataDir, 'logs'),
      presetsCacheDir: p.join(dataDir, 'presets-cache'),
      portableFlagPath,
      portableDataDirPath,
      runningFromTempArchive,
      writeAccessOk
    };
  }

  getSnapshot(): AppPathsSnapshot {
    return { ...this.snapshot };
  }

  get mode(): AppStorageMode {
    return this.snapshot.mode;
  }

  get dataDir(): string {
    return this.snapshot.dataDir;
  }

  get settingsFile(): string {
    return this.snapshot.settingsFile;
  }

  get backupsDir(): string {
    return this.snapshot.backupsDir;
  }

  get thumbnailsDir(): string {
    return this.snapshot.thumbnailsDir;
  }

  get logsDir(): string {
    return this.snapshot.logsDir;
  }

  get presetsCacheDir(): string {
    return this.snapshot.presetsCacheDir;
  }

  get runningFromTempArchive(): boolean {
    return this.snapshot.runningFromTempArchive;
  }

  get writeAccessOk(): boolean {
    return this.snapshot.writeAccessOk;
  }
}
