import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { anonymizeDiagnosticText, maskMacAddress } from './diagnostic-anonymizer';
import {
  generateDiagnosticBundleZip,
  writeDiagnosticBundleZipSync
} from './diagnostic-bundle';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-diag-bundle-'));
  tempDirs.push(dir);
  return dir;
}

function readZipEntries(zipBuffer: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let offset = 0;
  while (offset + 30 <= zipBuffer.length) {
    const sig = zipBuffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) {
      break;
    }
    const compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const nameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = zipBuffer.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const compressed = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    out[name] = zlib.inflateRawSync(compressed).toString('utf8');
    offset = dataStart + compressedSize;
  }
  return out;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('diagnostic-anonymizer & diagnostic-bundle (tasks 186, 187)', () => {
  it('purges Windows user paths, hostname, username, full MAC addresses, and emails', () => {
    const raw = [
      'Error reading C:\\Users\\AliceSmith\\AppData\\Roaming\\DS5 Bridge\\settings.json',
      'Host DESKTOP-SECRET42 user AliceSmith paired A0:FA:9C:12:34:56 (alt a0-fa-9c-12-34-56)',
      'Contact: alice.smith@example.com serial SN99887766'
    ].join('\n');

    const redacted = anonymizeDiagnosticText(raw, {
      hostname: 'DESKTOP-SECRET42',
      username: 'AliceSmith',
      extraIdentifiers: ['SN99887766']
    });

    expect(redacted).not.toContain('AliceSmith');
    expect(redacted).not.toContain('DESKTOP-SECRET42');
    expect(redacted).not.toContain('A0:FA:9C:12:34:56');
    expect(redacted).not.toContain('a0-fa-9c-12-34-56');
    expect(redacted).not.toContain('alice.smith@example.com');
    expect(redacted).not.toContain('SN99887766');
    expect(redacted).toContain('A0:FA:9C:**:**:**');
    expect(redacted).toContain('<HOSTNAME>');
    expect(redacted).toContain('<EMAIL>');
    expect(redacted).toContain('<REDACTED_ID>');
    expect(maskMacAddress('dc:0c:2d:aa:bb:cc')).toBe('DC:0C:2D:**:**:**');
  });

  it('generates a valid .zip bundle containing anonymized logs, IPC/audio counters, and firmware state', () => {
    const dir = createTempDir();
    const outPath = path.join(dir, 'diag.zip');

    const writeResult = writeDiagnosticBundleZipSync(
      outPath,
      {
        appVersion: '1.2.0',
        platform: 'win32',
        arch: 'x64',
        generatedAtIso: '2026-12-06T10:00:00.000Z',
        snapshot: null,
        recentLogs: [
          '2026-12-06T10:00:00Z [INFO] Connected controller A0:FA:9C:DE:AD:BE on DESKTOP-TEST99',
          '2026-12-06T10:00:01Z [WARN] Failed path C:\\Users\\Bob\\Documents\\preset.json'
        ]
      },
      {
        hostname: 'DESKTOP-TEST99',
        username: 'Bob'
      }
    );

    expect(fs.existsSync(outPath)).toBe(true);
    expect(writeResult.bytesWritten).toBeGreaterThan(100);
    expect(writeResult.entries).toEqual([
      'manifest.json',
      'firmware-state.json',
      'ipc-audio-counters.json',
      'logs/companion.log'
    ]);

    const zipBytes = fs.readFileSync(outPath);
    const entries = readZipEntries(zipBytes);
    expect(Object.keys(entries)).toEqual(writeResult.entries);
    expect(JSON.parse(entries['manifest.json'])).toMatchObject({
      bundleFormatVersion: 1,
      appVersion: '1.2.0',
      platform: 'win32'
    });
    expect(entries['logs/companion.log']).toContain('A0:FA:9C:**:**:**');
    expect(entries['logs/companion.log']).not.toContain('DE:AD:BE');
    expect(entries['logs/companion.log']).not.toContain('DESKTOP-TEST99');
    expect(entries['logs/companion.log']).not.toContain('Bob');
  });

  it('produces a PKZIP buffer directly in memory', () => {
    const buf = generateDiagnosticBundleZip({
      appVersion: '1.2.0',
      snapshot: null,
      recentLogs: ['ok']
    });
    expect(buf.readUInt32LE(0)).toBe(0x04034b50);
  });
});
