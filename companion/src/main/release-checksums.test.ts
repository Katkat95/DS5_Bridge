import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  computeFileSha256,
  generateReleaseChecksums,
  parseSha256Manifest,
  verifyReleaseChecksums
} from '../../scripts/release-checksums.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function withTempArtifacts(run: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-release-sha256-'));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('release SHA-256 generation and verification (task 194)', () => {
  it('generates and verifies SHA256SUMS.txt for firmware, archive, and installer artifacts', () => {
    withTempArtifacts((dir) => {
      const uf2 = path.join(dir, 'DS5-Bridge-Firmware-v1.2.0.uf2');
      const exe = path.join(dir, 'DS5-Bridge-Companion-Setup-v1.2.0.exe');
      const zip = path.join(dir, 'DS5-Bridge-Companion-Portable-v1.2.0-win32-x64.zip');

      fs.writeFileSync(uf2, Buffer.from('uf2-firmware-payload'));
      fs.writeFileSync(exe, Buffer.from('nsis-installer-payload'));
      fs.writeFileSync(zip, Buffer.from('portable-zip-payload'));
      fs.writeFileSync(path.join(dir, 'README.txt'), 'ignored-non-binary-note');

      const generated = generateReleaseChecksums({
        dir,
        expectedArtifacts: [
          'DS5-Bridge-Firmware-v1.2.0.uf2',
          'DS5-Bridge-Companion-Setup-v1.2.0.exe',
          'DS5-Bridge-Companion-Portable-v1.2.0-win32-x64.zip'
        ]
      });

      expect(generated.entries).toHaveLength(3);
      expect(fs.existsSync(path.join(dir, 'SHA256SUMS.txt'))).toBe(true);

      const verified = verifyReleaseChecksums({ dir });
      expect(verified.ok).toBe(true);
      expect(verified.verifiedCount).toBe(3);
      expect(verified.errors).toEqual([]);
      expect(verified.entries.find((e) => e.filename.endsWith('.uf2'))?.sha256).toBe(computeFileSha256(uf2));
    });
  });

  it('detects tampered files, missing files, and unindexed artifacts', () => {
    withTempArtifacts((dir) => {
      const uf2 = path.join(dir, 'DS5-Bridge-Firmware-v1.2.0.uf2');
      const exe = path.join(dir, 'DS5-Bridge-Companion-Setup-v1.2.0.exe');
      fs.writeFileSync(uf2, Buffer.from('original-uf2'));
      fs.writeFileSync(exe, Buffer.from('original-exe'));

      generateReleaseChecksums({ dir });

      // Tamper with UF2 and remove EXE, plus add an unindexed ZIP
      fs.writeFileSync(uf2, Buffer.from('tampered-uf2'));
      fs.rmSync(exe);
      fs.writeFileSync(path.join(dir, 'extra-unindexed.zip'), Buffer.from('extra'));

      const result = verifyReleaseChecksums({ dir, strict: true });
      expect(result.ok).toBe(false);
      expect(result.errors).toEqual([
        expect.stringContaining('Missing release artifact: DS5-Bridge-Companion-Setup-v1.2.0.exe'),
        expect.stringContaining('SHA-256 mismatch for DS5-Bridge-Firmware-v1.2.0.uf2'),
        expect.stringContaining('Unindexed release artifact not in manifest: extra-unindexed.zip')
      ]);
    });
  });

  it('rejects missing expected artifacts and malformed manifests', () => {
    withTempArtifacts((dir) => {
      fs.writeFileSync(path.join(dir, 'DS5-Bridge-Firmware-v1.2.0.uf2'), Buffer.from('uf2'));
      expect(() => generateReleaseChecksums({
        dir,
        expectedArtifacts: ['DS5-Bridge-Companion-Setup-v1.2.0.exe']
      })).toThrow(/Missing expected release artifact/);
    });

    expect(() => parseSha256Manifest('not-a-valid-sha256  file.uf2\n')).toThrow(/Malformed SHA-256 manifest/);
  });

  it('wires SHA-256 generation, verification, and SHA256SUMS.txt upload into release.yml', () => {
    const releaseWorkflow = fs.readFileSync(path.join(repoRoot, '.github', 'workflows', 'release.yml'), 'utf8');
    expect(releaseWorkflow).toContain('needs: [firmware, companion]');
    expect(releaseWorkflow).toContain('node companion/scripts/release-checksums.mjs generate --dir artifacts');
    expect(releaseWorkflow).toContain('node companion/scripts/release-checksums.mjs verify --dir artifacts');
    expect(releaseWorkflow).toContain('artifacts/SHA256SUMS.txt');
  });
});
