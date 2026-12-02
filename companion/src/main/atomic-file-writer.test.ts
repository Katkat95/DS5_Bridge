import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeFileAtomicSync } from './atomic-file-writer';

describe('atomic-file-writer', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-atomic-write-'));
    tempDirs.push(dir);
    return dir;
  }

  it('writes string and binary files via temp file + fsync + rename with no leftover temp files', () => {
    const dir = makeTempDir();
    const targetText = path.join(dir, 'nested', 'settings.json');
    const targetBin = path.join(dir, 'cache', 'banner.png');
    const fsyncSpy = vi.spyOn(fs, 'fsyncSync');

    writeFileAtomicSync(targetText, '{"ok":true}\n');
    writeFileAtomicSync(targetBin, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));

    expect(fsyncSpy).toHaveBeenCalledTimes(2);
    expect(fs.readFileSync(targetText, 'utf8')).toBe('{"ok":true}\n');
    expect(Array.from(fs.readFileSync(targetBin))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(fs.readdirSync(path.dirname(targetText))).toEqual(['settings.json']);
    expect(fs.readdirSync(path.dirname(targetBin))).toEqual(['banner.png']);
  });

  it('throws without direct fallback and preserves existing file when rename fails', () => {
    const dir = makeTempDir();
    const targetPath = path.join(dir, 'settings.json');
    fs.writeFileSync(targetPath, '{"preserved":true}\n', 'utf8');

    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('EACCES: simulated rename lock');
    });

    expect(() => writeFileAtomicSync(targetPath, '{"corrupted":false}\n')).toThrow(/simulated rename lock/);
    expect(fs.readFileSync(targetPath, 'utf8')).toBe('{"preserved":true}\n');
    expect(fs.readdirSync(dir)).toEqual(['settings.json']);
  });
});
