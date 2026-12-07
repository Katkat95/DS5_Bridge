import type { BridgeBoardTarget } from '../shared/protocol';
import type { PicoFirmwareActionResult } from '../shared/types';
import {
  checkLatestGitHubRelease,
  type ReleaseUpdateInfo
} from './github-release-checker';
import {
  flashVerifiedFirmwareUf2Bytes,
  type PicoFirmwareUpdateOptions
} from './pico-firmware-updater';

const FIRMWARE_DOWNLOAD_TIMEOUT_MS = 60_000;

export interface OneClickFirmwareBridgeAdapter {
  getStatusSnapshot(): {
    firmwareVersion: string | null;
    boardTarget: BridgeBoardTarget | null;
  };
  waitForPostFlashReconnect(
    expectedVersion: string,
    expectedBoardTarget: BridgeBoardTarget
  ): Promise<PicoFirmwareActionResult>;
  getFirmwareUpdateOptions(): PicoFirmwareUpdateOptions;
}

export interface OneClickFirmwareDependencies {
  checkRelease?: typeof checkLatestGitHubRelease;
  flashVerifiedBytes?: typeof flashVerifiedFirmwareUf2Bytes;
  fetchFn?: typeof fetch;
  downloadTimeoutMs?: number;
}

/**
 * Checks GitHub Releases for a firmware update matching the connected bridge board target.
 */
export async function checkBridgeFirmwareRelease(
  adapter: Pick<OneClickFirmwareBridgeAdapter, 'getStatusSnapshot'>,
  fallbackAppVersion: string,
  checkRelease: typeof checkLatestGitHubRelease = checkLatestGitHubRelease
): Promise<ReleaseUpdateInfo> {
  const status = adapter.getStatusSnapshot();
  return checkRelease({
    currentVersion: status.firmwareVersion ?? fallbackAppVersion,
    board: status.boardTarget ?? null,
    allowOnlineCheck: true
  });
}

/**
 * Downloads, SHA-256 verifies, flashes, and post-flash verifies a firmware release in one click.
 */
export async function runOneClickPicoFirmwareUpdate(
  adapter: OneClickFirmwareBridgeAdapter,
  deps: OneClickFirmwareDependencies = {}
): Promise<PicoFirmwareActionResult> {
  const {
    checkRelease = checkLatestGitHubRelease,
    flashVerifiedBytes = flashVerifiedFirmwareUf2Bytes,
    fetchFn = fetch,
    downloadTimeoutMs = FIRMWARE_DOWNLOAD_TIMEOUT_MS
  } = deps;

  const { boardTarget, firmwareVersion: currentVersion } = adapter.getStatusSnapshot();
  if (!boardTarget || !currentVersion) {
    return {
      ok: false,
      action: 'one-click-update',
      message: 'Cannot determine target board (pico2w-4mb vs waveshare-16mb). Use manual Flash to select a .uf2 file.'
    };
  }

  const info = await checkRelease({
    currentVersion,
    board: boardTarget,
    allowOnlineCheck: true
  });
  if (info.offlineMessage) {
    return {
      ok: false,
      action: 'one-click-update',
      message: info.offlineMessage
    };
  }
  const hasFirmwareUpdate = info.firmwareUpdateAvailable ?? info.updateAvailable;
  if (!hasFirmwareUpdate) {
    return {
      ok: true,
      action: 'one-click-update',
      firmwareVersion: currentVersion,
      boardTarget,
      message: `Firmware v${currentVersion} is already up to date.`
    };
  }
  if (!info.firmwareUf2Url || !info.firmwareAssetName || !info.sha256Expected) {
    return {
      ok: false,
      action: 'one-click-update',
      message: 'Release is missing a verified firmware UF2 or SHA256SUMS.txt entry. Use manual Flash instead.'
    };
  }

  const response = await fetchFn(info.firmwareUf2Url, {
    signal: AbortSignal.timeout(downloadTimeoutMs)
  });
  if (!response.ok) {
    throw new Error(`Firmware download failed (HTTP ${response.status}).`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  await flashVerifiedBytes(
    bytes,
    info.firmwareAssetName,
    info.sha256Expected,
    boardTarget,
    adapter.getFirmwareUpdateOptions()
  );
  const expectedVersion = info.latestFirmwareVersion ?? info.latestVersion;
  return adapter.waitForPostFlashReconnect(expectedVersion, boardTarget);
}
