import { describe, expect, it, vi } from 'vitest';
import type { ReleaseUpdateInfo } from './github-release-checker';
import {
  checkBridgeFirmwareRelease,
  runOneClickPicoFirmwareUpdate,
  type OneClickFirmwareBridgeAdapter
} from './pico-one-click-update';

function releaseInfoFixture(overrides: Partial<ReleaseUpdateInfo> = {}): ReleaseUpdateInfo {
  return {
    latestVersion: '1.3.0',
    currentVersion: '1.2.0',
    updateAvailable: true,
    offlineMode: false,
    offlineMessage: null,
    releaseUrl: 'https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.0',
    companionInstallerUrl: null,
    firmwareUf2Url: 'https://example.invalid/DS5-Bridge-Firmware-v1.3.0.uf2',
    firmwareAssetName: 'DS5-Bridge-Firmware-v1.3.0.uf2',
    sha256Expected: 'a'.repeat(64),
    ...overrides
  };
}

function adapterFixture(
  overrides: Partial<ReturnType<OneClickFirmwareBridgeAdapter['getStatusSnapshot']>> = {}
): OneClickFirmwareBridgeAdapter {
  const status = {
    firmwareVersion: '1.2.0',
    boardTarget: 'pico2w-4mb' as const,
    ...overrides
  };
  return {
    getStatusSnapshot: () => status,
    waitForPostFlashReconnect: vi.fn(async (expectedVersion, expectedBoardTarget) => ({
      ok: true,
      action: 'one-click-update',
      firmwareVersion: expectedVersion,
      boardTarget: expectedBoardTarget,
      activeSlot: 'B',
      message: `Firmware updated to v${expectedVersion} (Slot B).`
    })),
    getFirmwareUpdateOptions: () => ({
      mountBootloader: vi.fn(async () => undefined)
    })
  };
}

describe('pico-one-click-update', () => {
  it('checkBridgeFirmwareRelease uses bridge firmwareVersion when connected and falls back to app version', async () => {
    const checkRelease = vi.fn(async () => releaseInfoFixture());

    await checkBridgeFirmwareRelease(adapterFixture(), '1.2.0', checkRelease);
    expect(checkRelease).toHaveBeenLastCalledWith({
      currentVersion: '1.2.0',
      board: 'pico2w-4mb',
      allowOnlineCheck: true
    });

    await checkBridgeFirmwareRelease(
      adapterFixture({ firmwareVersion: null, boardTarget: null }),
      '9.9.9',
      checkRelease
    );
    expect(checkRelease).toHaveBeenLastCalledWith({
      currentVersion: '9.9.9',
      board: null,
      allowOnlineCheck: true
    });
  });

  it('refuses one-click update when boardTarget or firmwareVersion is unknown', async () => {
    const checkRelease = vi.fn(async () => releaseInfoFixture());

    const result = await runOneClickPicoFirmwareUpdate(
      adapterFixture({ boardTarget: null }),
      { checkRelease }
    );

    expect(result.ok).toBe(false);
    expect(result.action).toBe('one-click-update');
    expect(result.message).toContain('Cannot determine target board');
    expect(checkRelease).not.toHaveBeenCalled();
  });

  it('returns offlineMessage when release check is offline or rate-limited', async () => {
    const result = await runOneClickPicoFirmwareUpdate(adapterFixture(), {
      checkRelease: vi.fn(async () =>
        releaseInfoFixture({
          updateAvailable: false,
          offlineMode: true,
          offlineMessage: 'Offline mode.'
        })
      )
    });

    expect(result).toEqual({
      ok: false,
      action: 'one-click-update',
      message: 'Offline mode.'
    });
  });

  it('returns up-to-date result without downloading when no newer firmware exists', async () => {
    const fetchFn = vi.fn();
    const result = await runOneClickPicoFirmwareUpdate(adapterFixture(), {
      checkRelease: vi.fn(async () => releaseInfoFixture({ updateAvailable: false })),
      fetchFn: fetchFn as unknown as typeof fetch
    });

    expect(result.ok).toBe(true);
    expect(result.message).toContain('already up to date');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('fails safely when release lacks a verified UF2 asset or SHA256SUMS entry', async () => {
    const fetchFn = vi.fn();
    const result = await runOneClickPicoFirmwareUpdate(adapterFixture(), {
      checkRelease: vi.fn(async () => releaseInfoFixture({ sha256Expected: null })),
      fetchFn: fetchFn as unknown as typeof fetch
    });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('SHA256SUMS.txt');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('throws on HTTP download error before flashing', async () => {
    const flashVerifiedBytes = vi.fn();
    await expect(
      runOneClickPicoFirmwareUpdate(adapterFixture(), {
        checkRelease: vi.fn(async () => releaseInfoFixture()),
        fetchFn: vi.fn(async () => new Response(null, { status: 503 })) as unknown as typeof fetch,
        flashVerifiedBytes
      })
    ).rejects.toThrow('HTTP 503');

    expect(flashVerifiedBytes).not.toHaveBeenCalled();
  });

  it('downloads UF2 bytes, verifies/flashes for the board target, and waits for post-flash reconnect', async () => {
    const uf2Payload = Uint8Array.from([0x55, 0x46, 0x32, 0x0a]);
    const flashVerifiedBytes = vi.fn(async () => undefined);
    const adapter = adapterFixture({ boardTarget: 'waveshare-16mb' });

    const result = await runOneClickPicoFirmwareUpdate(adapter, {
      checkRelease: vi.fn(async () =>
        releaseInfoFixture({
          latestVersion: '1.3.0',
          firmwareAssetName: 'DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2'
        })
      ),
      fetchFn: vi.fn(async () => new Response(uf2Payload, { status: 200 })) as unknown as typeof fetch,
      flashVerifiedBytes
    });

    expect(flashVerifiedBytes).toHaveBeenCalledTimes(1);
    expect(flashVerifiedBytes).toHaveBeenCalledWith(
      Buffer.from(uf2Payload),
      'DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2',
      'a'.repeat(64),
      'waveshare-16mb',
      expect.objectContaining({ mountBootloader: expect.any(Function) })
    );
    expect(adapter.waitForPostFlashReconnect).toHaveBeenCalledWith('1.3.0', 'waveshare-16mb');
    expect(result.ok).toBe(true);
    expect(result.activeSlot).toBe('B');
  });

  it('uses latestFirmwareVersion instead of companion tag when release bundles unchanged or decoupled firmware', async () => {
    const fetchFn = vi.fn(async () => new Response(Uint8Array.from([1, 2, 3]), { status: 200 }));
    const flashVerifiedBytes = vi.fn(async () => undefined);
    const adapter = adapterFixture({ firmwareVersion: '1.2.2', boardTarget: 'pico2w-4mb' });

    const unchanged = await runOneClickPicoFirmwareUpdate(adapter, {
      checkRelease: vi.fn(async () =>
        releaseInfoFixture({
          latestVersion: '1.2.3',
          latestFirmwareVersion: '1.2.2',
          currentVersion: '1.2.2',
          updateAvailable: true,
          firmwareUpdateAvailable: false,
          firmwareAssetName: 'DS5-Bridge-Firmware-v1.2.2.uf2'
        })
      ),
      fetchFn: fetchFn as unknown as typeof fetch,
      flashVerifiedBytes
    });
    expect(unchanged.ok).toBe(true);
    expect(unchanged.message).toContain('already up to date');
    expect(flashVerifiedBytes).not.toHaveBeenCalled();

    const upgraded = await runOneClickPicoFirmwareUpdate(adapter, {
      checkRelease: vi.fn(async () =>
        releaseInfoFixture({
          latestVersion: '1.3.0',
          latestFirmwareVersion: '1.2.5',
          currentVersion: '1.2.2',
          updateAvailable: true,
          firmwareUpdateAvailable: true,
          firmwareAssetName: 'DS5-Bridge-Firmware-v1.2.5.uf2'
        })
      ),
      fetchFn: fetchFn as unknown as typeof fetch,
      flashVerifiedBytes
    });
    expect(upgraded.ok).toBe(true);
    expect(adapter.waitForPostFlashReconnect).toHaveBeenCalledWith('1.2.5', 'pico2w-4mb');
  });
});
