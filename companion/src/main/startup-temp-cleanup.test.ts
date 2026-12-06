import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cleanupOrphanTempFilesAsync,
  cleanupOrphanTempFilesSync,
  isOrphanTempFileName
} from './startup-temp-cleanup';

const tempDirs: string[] = [];

function createTempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-temp-cleanup-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('startup-temp-cleanup (task 190)', () => {
  it('identifies orphan .tmp and write-probe files without matching active configs or .lkg backups', () => {
    expect(isOrphanTempFileName('.settings.json.1234.1700000.uuid.tmp')).toBe(true);
    expect(isOrphanTempFileName('catalog-update.TMP')).toBe(true);
    expect(isOrphanTempFileName('.write-probe-1234-1700000')).toBe(true);

    expect(isOrphanTempFileName('settings.json')).toBe(false);
    expect(isOrphanTempFileName('settings.json.lkg')).toBe(false);
    expect(isOrphanTempFileName('bridge-0.log')).toBe(false);
    expect(isOrphanTempFileName('tmp-profile.json')).toBe(false);
  });

  it('removes orphan .tmp files across userData and known subdirectories while preserving active data', () => {
    const root = createTempRoot();
    const presetsDir = path.join(root, 'presets-cache');
    const backupsDir = path.join(root, 'backups');
    const nestedTmpDir = path.join(root, '.orphan-dir.tmp');
    fs.mkdirSync(presetsDir, { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.mkdirSync(nestedTmpDir, { recursive: true });

    const orphanRootTmp = path.join(root, '.settings.json.42.1000.abc.tmp');
    const orphanProbe = path.join(root, '.write-probe-42-1000');
    const orphanPresetTmp = path.join(presetsDir, '.catalog.json.42.1000.def.tmp');
    const activeSettings = path.join(root, 'settings.json');
    const activeLkg = path.join(root, 'settings.json.lkg');
    const activeBackup = path.join(backupsDir, 'profile.json');

    fs.writeFileSync(orphanRootTmp, 'partial', 'utf8');
    fs.writeFileSync(orphanProbe, 'ok', 'utf8');
    fs.writeFileSync(orphanPresetTmp, 'partial', 'utf8');
    fs.writeFileSync(activeSettings, '{"ok":true}', 'utf8');
    fs.writeFileSync(activeLkg, '{"ok":true}', 'utf8');
    fs.writeFileSync(activeBackup, '{"name":"fps"}', 'utf8');

    const result = cleanupOrphanTempFilesSync({ rootDir: root });

    expect(result.errors).toEqual([]);
    expect(result.scannedDirs).toBe(3);
    expect(result.removedFiles.sort()).toEqual([orphanPresetTmp, orphanRootTmp, orphanProbe].sort());
    expect(fs.existsSync(orphanRootTmp)).toBe(false);
    expect(fs.existsSync(orphanProbe)).toBe(false);
    expect(fs.existsSync(orphanPresetTmp)).toBe(false);

    // Active files and directories ending in .tmp must remain untouched.
    expect(fs.existsSync(activeSettings)).toBe(true);
    expect(fs.existsSync(activeLkg)).toBe(true);
    expect(fs.existsSync(activeBackup)).toBe(true);
    expect(fs.existsSync(nestedTmpDir)).toBe(true);
  });

  it('supports non-blocking async cleanup and respects minAgeMs when provided', async () => {
    const root = createTempRoot();
    const freshTmp = path.join(root, '.fresh.json.1.2.uuid.tmp');
    const staleTmp = path.join(root, '.stale.json.1.2.uuid.tmp');
    fs.writeFileSync(freshTmp, 'new', 'utf8');
    fs.writeFileSync(staleTmp, 'old', 'utf8');

    const nowMs = Date.now();
    fs.utimesSync(freshTmp, new Date(nowMs - 500), new Date(nowMs - 500));
    fs.utimesSync(staleTmp, new Date(nowMs - 120_000), new Date(nowMs - 120_000));

    const result = await cleanupOrphanTempFilesAsync({
      rootDir: root,
      minAgeMs: 60_000,
      nowMs
    });

    expect(result.errors).toEqual([]);
    expect(result.removedFiles).toEqual([staleTmp]);
    expect(result.skippedFiles).toEqual([freshTmp]);
    expect(fs.existsSync(staleTmp)).toBe(false);
    expect(fs.existsSync(freshTmp)).toBe(true);
  });
});
