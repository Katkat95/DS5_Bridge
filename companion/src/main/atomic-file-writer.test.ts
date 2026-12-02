import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  lkgBackupPath,
  loadJsonWithLkgFallbackSync,
  readLastKnownGoodSync,
  writeCriticalConfigWithLkgSync,
  writeFileAtomicSync
} from './atomic-file-writer';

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

  it('preserves a .lkg backup of the previous valid config before critical rewrites', () => {
    const dir = makeTempDir();
    const targetPath = path.join(dir, 'settings.json');
    const isJson = (buf: Buffer) => {
      try {
        JSON.parse(buf.toString('utf8'));
        return true;
      } catch {
        return false;
      }
    };

    // Initial write: no prior file, so no .lkg yet.
    writeCriticalConfigWithLkgSync(targetPath, '{"version":1}\n', { validateExisting: isJson });
    expect(fs.existsSync(lkgBackupPath(targetPath))).toBe(false);

    // Second write: previous v1 is preserved as .lkg before v2 is written.
    writeCriticalConfigWithLkgSync(targetPath, '{"version":2}\n', { validateExisting: isJson });
    expect(fs.readFileSync(targetPath, 'utf8')).toBe('{"version":2}\n');
    expect(readLastKnownGoodSync(targetPath, isJson)?.toString('utf8')).toBe('{"version":1}\n');

    // If current file becomes corrupt, overwrite does not clobber .lkg with corrupt content.
    fs.writeFileSync(targetPath, '{corrupt', 'utf8');
    writeCriticalConfigWithLkgSync(targetPath, '{"version":3}\n', { validateExisting: isJson });
    expect(fs.readFileSync(targetPath, 'utf8')).toBe('{"version":3}\n');
    expect(readLastKnownGoodSync(targetPath, isJson)?.toString('utf8')).toBe('{"version":1}\n');
  });

  it('validates JSON structure at startup and falls back to .lkg on truncated or structurally invalid files', () => {
    const dir = makeTempDir();
    const targetPath = path.join(dir, 'config.json');
    const isValidConfig = (parsed: unknown): parsed is { version: number; profile: string } => {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
      const obj = parsed as { version?: unknown; profile?: unknown };
      return typeof obj.version === 'number' && typeof obj.profile === 'string';
    };

    writeFileAtomicSync(lkgBackupPath(targetPath), JSON.stringify({ version: 2, profile: 'fps' }));

    // Case 1: Truncated JSON primary -> quarantined and falls back to .lkg
    fs.writeFileSync(targetPath, '{"version": 3, "pro', 'utf8');
    const quarantined: string[] = [];
    const fromTruncated = loadJsonWithLkgFallbackSync(targetPath, isValidConfig, (p) => quarantined.push(p));
    expect(fromTruncated).toEqual({ value: { version: 2, profile: 'fps' }, source: 'lkg' });
    expect(quarantined).toEqual([targetPath]);

    // Case 2: Structurally invalid JSON primary (valid JSON array, wrong schema) -> falls back to .lkg
    fs.writeFileSync(targetPath, '["not","an","object"]', 'utf8');
    const fromWrongShape = loadJsonWithLkgFallbackSync(targetPath, isValidConfig, (p) => quarantined.push(p));
    expect(fromWrongShape).toEqual({ value: { version: 2, profile: 'fps' }, source: 'lkg' });
    expect(quarantined).toEqual([targetPath, targetPath]);
  });
});
