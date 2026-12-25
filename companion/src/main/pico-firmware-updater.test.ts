import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const nukeFixture = vi.hoisted(() => ({
  bytes: Buffer.from([1, 2, 3]),
  sha256: '039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81'
}));

vi.mock('./pico-universal-flash-nuke-hash', () => ({
  PICO_UNIVERSAL_FLASH_NUKE_SHA256: nukeFixture.sha256
}));

import {
  FIRMWARE_SLOT_BUDGET_BYTES,
  PICO_UNIVERSAL_FLASH_NUKE_FILE,
  PICO_UNIVERSAL_FLASH_NUKE_SHA256_FILE,
  defaultDriveRoots,
  findPicoBootloaderDrive,
  flashPicoFirmwareUf2,
  flashVerifiedFirmwareUf2Bytes,
  mountPicoBootloaderDrive,
  nukePicoFlash
} from './pico-firmware-updater';

const tempRoots: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ds5-pico-'));
  tempRoots.push(dir);
  return dir;
}

function writeBootloaderInfo(root: string): void {
  writeFileSync(path.join(root, 'INFO_UF2.TXT'), 'UF2 Bootloader\nBoard-ID: RP2350\n', 'utf8');
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

afterEach(() => {
  while (tempRoots.length > 0) {
    const root = tempRoots.pop();
    if (root) {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

describe('Pico firmware updater', () => {
  it('returns platform-appropriate default UF2 bootloader drive roots', () => {
    const winRoots = defaultDriveRoots('win32');
    expect(winRoots).toContain('D:\\');
    expect(winRoots).toContain('Z:\\');
    expect(winRoots).not.toContain('C:\\');

    expect(defaultDriveRoots('darwin')).toEqual([
      '/Volumes/RPI-RP2',
      '/Volumes/RP2350'
    ]);

    const linuxRoots = defaultDriveRoots('linux', { USER: 'deck' });
    expect(linuxRoots).toContain('/run/media/deck/RP2350');
    expect(linuxRoots).toContain('/run/media/deck/RPI-RP2');
    expect(linuxRoots).toContain('/media/deck/RP2350');
    expect(linuxRoots).toContain('/mnt/RP2350');
  });

  it('finds a mounted Pico UF2 bootloader drive by INFO_UF2.TXT', async () => {
    const emptyDrive = tempDir();
    const picoDrive = tempDir();
    writeBootloaderInfo(picoDrive);

    const drive = await findPicoBootloaderDrive([emptyDrive, picoDrive]);

    expect(drive?.root).toBe(path.resolve(picoDrive));
    expect(drive?.info).toContain('RP2350');
  });

  it('asks firmware to enter BOOTSEL mode before waiting for the drive', async () => {
    const picoDrive = tempDir();
    let enterBootloaderCalled = false;

    const result = await mountPicoBootloaderDrive({
      driveRoots: [picoDrive],
      enterBootloader: async () => {
        enterBootloaderCalled = true;
        writeBootloaderInfo(picoDrive);
      }
    });

    expect(enterBootloaderCalled).toBe(true);
    expect(result.ok).toBe(true);
    expect(result.driveRoot).toBe(path.resolve(picoDrive));
  });

  it('copies a selected UF2 to the mounted Pico drive', async () => {
    const picoDrive = tempDir();
    const firmwareDir = tempDir();
    const sourcePath = path.join(firmwareDir, 'ds5-bridge.uf2');
    writeBootloaderInfo(picoDrive);
    writeFileSync(sourcePath, 'firmware');

    const result = await flashPicoFirmwareUf2(sourcePath, {
      driveRoots: [picoDrive],
      enterBootloader: async () => undefined
    });

    expect(result.ok).toBe(true);
    expect(result.targetPath).toBe(path.join(path.resolve(picoDrive), 'ds5-bridge.uf2'));
    expect(readFileSync(result.targetPath!, 'utf8')).toBe('firmware');
  });

  it('copies the bundled Pico Universal Flash Nuke when nuking', async () => {
    const picoDrive = tempDir();
    const nukeDir = tempDir();
    const nukePath = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_FILE);
    const nukeSha256Path = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_SHA256_FILE);
    writeBootloaderInfo(picoDrive);
    writeFileSync(nukePath, nukeFixture.bytes);
    writeFileSync(nukeSha256Path, `${nukeFixture.sha256}  ${PICO_UNIVERSAL_FLASH_NUKE_FILE}\n`);

    const result = await nukePicoFlash({
      driveRoots: [picoDrive],
      enterBootloader: async () => undefined,
      nukeUf2Path: nukePath,
      nukeUf2Sha256Path: nukeSha256Path
    });

    expect(result.ok).toBe(true);
    expect(result.action).toBe('nuke');
    expect(readFileSync(result.targetPath!)).toEqual(nukeFixture.bytes);
  });

  it('fails nuke when the bundled UF2 SHA-256 manifest is missing', async () => {
    const picoDrive = tempDir();
    const nukeDir = tempDir();
    const nukePath = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_FILE);
    writeBootloaderInfo(picoDrive);
    writeFileSync(nukePath, nukeFixture.bytes);

    await expect(nukePicoFlash({
      driveRoots: [picoDrive],
      enterBootloader: async () => undefined,
      nukeUf2Path: nukePath
    })).rejects.toThrow('SHA-256 manifest is missing');
  });

  it('fails nuke when the SHA-256 manifest does not match the embedded app hash', async () => {
    const picoDrive = tempDir();
    const nukeDir = tempDir();
    const nukePath = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_FILE);
    const nukeSha256Path = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_SHA256_FILE);
    writeBootloaderInfo(picoDrive);
    writeFileSync(nukePath, nukeFixture.bytes);
    writeFileSync(nukeSha256Path, `${sha256(Buffer.from([4, 5, 6]))}  ${PICO_UNIVERSAL_FLASH_NUKE_FILE}\n`);

    await expect(nukePicoFlash({
      driveRoots: [picoDrive],
      enterBootloader: async () => undefined,
      nukeUf2Path: nukePath,
      nukeUf2Sha256Path: nukeSha256Path
    })).rejects.toThrow('does not match the embedded app hash');
  });

  it('fails nuke when the UF2 does not match the embedded app hash', async () => {
    const picoDrive = tempDir();
    const nukeDir = tempDir();
    const nukePath = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_FILE);
    const nukeSha256Path = path.join(nukeDir, PICO_UNIVERSAL_FLASH_NUKE_SHA256_FILE);
    writeBootloaderInfo(picoDrive);
    writeFileSync(nukePath, Buffer.from([4, 5, 6]));
    writeFileSync(nukeSha256Path, `${nukeFixture.sha256}  ${PICO_UNIVERSAL_FLASH_NUKE_FILE}\n`);

    await expect(nukePicoFlash({
      driveRoots: [picoDrive],
      enterBootloader: async () => undefined,
      nukeUf2Path: nukePath,
      nukeUf2Sha256Path: nukeSha256Path
    })).rejects.toThrow('failed SHA-256 verification');
  });

  it('fails nuke without a locally built UF2 path', async () => {
    await expect(nukePicoFlash({
      driveRoots: [tempDir()],
      enterBootloader: async () => undefined
    })).rejects.toThrow('Pico flash nuke UF2 is missing');
  });

  it('refuses verified firmware flash when boardTarget is null', async () => {
    const bytes = Buffer.from('firmware-uf2');
    let enterBootloaderCalled = false;

    await expect(flashVerifiedFirmwareUf2Bytes(
      bytes,
      'DS5-Bridge-Firmware-v1.3.0.uf2',
      sha256(bytes),
      null,
      {
        driveRoots: [tempDir()],
        enterBootloader: async () => {
          enterBootloaderCalled = true;
        }
      }
    )).rejects.toThrow('Cannot determine target board');
    expect(enterBootloaderCalled).toBe(false);
  });

  it('refuses verified firmware flash when SHA-256 is missing or mismatches', async () => {
    const bytes = Buffer.from('firmware-uf2');
    let enterBootloaderCalled = false;
    const options = {
      driveRoots: [tempDir()],
      enterBootloader: async () => {
        enterBootloaderCalled = true;
      }
    };

    await expect(flashVerifiedFirmwareUf2Bytes(
      bytes,
      'DS5-Bridge-Firmware-v1.3.0.uf2',
      null,
      'pico2w-4mb',
      options
    )).rejects.toThrow('SHA-256 checksum is missing or invalid');

    await expect(flashVerifiedFirmwareUf2Bytes(
      bytes,
      'DS5-Bridge-Firmware-v1.3.0.uf2',
      sha256(Buffer.from('other-bytes')),
      'pico2w-4mb',
      options
    )).rejects.toThrow('failed SHA-256 verification');
    expect(enterBootloaderCalled).toBe(false);
  });

  it('refuses verified firmware flash when image exceeds the board slot budget', async () => {
    const oversized = Buffer.alloc(FIRMWARE_SLOT_BUDGET_BYTES['pico2w-4mb'] + 1, 0xaa);
    let enterBootloaderCalled = false;

    await expect(flashVerifiedFirmwareUf2Bytes(
      oversized,
      'DS5-Bridge-Firmware-v1.3.0.uf2',
      sha256(oversized),
      'pico2w-4mb',
      {
        driveRoots: [tempDir()],
        enterBootloader: async () => {
          enterBootloaderCalled = true;
        }
      }
    )).rejects.toThrow('exceeds the pico2w-4mb flash slot budget');
    expect(enterBootloaderCalled).toBe(false);
  });

  it('writes verified firmware UF2 bytes to the BOOTSEL drive when all checks pass', async () => {
    const picoDrive = tempDir();
    writeBootloaderInfo(picoDrive);
    const bytes = Buffer.from('verified-uf2-payload');

    const result = await flashVerifiedFirmwareUf2Bytes(
      bytes,
      'DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2',
      sha256(bytes),
      'waveshare-16mb',
      {
        driveRoots: [picoDrive],
        enterBootloader: async () => undefined
      }
    );

    expect(result.ok).toBe(true);
    expect(result.action).toBe('flash');
    expect(result.targetPath).toBe(path.join(path.resolve(picoDrive), 'DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2'));
    expect(readFileSync(result.targetPath!)).toEqual(bytes);
  });
});
