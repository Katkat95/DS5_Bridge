import { createHash } from 'node:crypto';
import type { BridgeBoardTarget } from '../shared/protocol';
import { checkSufficientFreeSpace, MIN_REQUIRED_FREE_BYTES } from './profile-io-service';

export type { BridgeBoardTarget } from '../shared/protocol';

export const RELEASE_CHECK_TIMEOUT_MS = 5000;

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseUpdateInfo {
  latestVersion: string;
  latestFirmwareVersion?: string | null;
  currentVersion: string;
  updateAvailable: boolean;
  firmwareUpdateAvailable?: boolean;
  offlineMode: boolean;
  offlineMessage: string | null;
  releaseUrl: string;
  companionInstallerUrl: string | null;
  firmwareUf2Url: string | null;
  firmwareAssetName: string | null;
  sha256Expected: string | null;
}

export function parseFirmwareVersionFromAssetName(assetName: string): string | null {
  const match = /^DS5-Bridge-Firmware-(?:Waveshare-)?v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.uf2$/i.exec(assetName.trim());
  return match ? match[1] : null;
}

export function verifyBufferSha256(bytes: Buffer | Uint8Array, expectedHex: string): boolean {
  const actual = createHash('sha256').update(bytes).digest('hex').toLowerCase();
  return actual === expectedHex.trim().toLowerCase();
}

export function hasFreeSpaceForUpdate(targetDir: string): boolean {
  return checkSufficientFreeSpace(targetDir, MIN_REQUIRED_FREE_BYTES);
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function parseSha256SumsText(manifestText: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of manifestText.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(rawLine);
    if (!match) continue;
    const sha256 = match[1].toLowerCase();
    const filename = match[2].trim();
    if (!filename || filename.includes('/') || filename.includes('\\')) continue;
    map.set(filename, sha256);
  }
  return map;
}

export function selectBoardFirmwareAsset(
  assets: readonly GitHubReleaseAsset[],
  board?: BridgeBoardTarget | null
): GitHubReleaseAsset | null {
  if (board === 'waveshare-16mb') {
    return assets.find((a) => /^DS5-Bridge-Firmware-Waveshare-v.*\.uf2$/i.test(a.name)) ?? null;
  }
  if (board === 'pico2w-4mb') {
    return assets.find(
      (a) => /^DS5-Bridge-Firmware-v.*\.uf2$/i.test(a.name) && !/waveshare/i.test(a.name)
    ) ?? null;
  }
  return null;
}

/**
 * Checks GitHub Releases with a 5 s timeout when allowOnlineCheck is true and
 * strictlyOfflineMode is false. Respects offline-first governance by never making
 * network requests unless explicitly opted in.
 */
export async function checkLatestGitHubRelease(options: {
  currentVersion: string;
  board?: BridgeBoardTarget | null;
  repo?: string;
  allowOnlineCheck?: boolean;
  strictlyOfflineMode?: boolean;
  ignoredVersion?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<ReleaseUpdateInfo> {
  const offline = options.strictlyOfflineMode === true || options.allowOnlineCheck !== true;
  if (offline) {
    return {
      latestVersion: options.currentVersion,
      latestFirmwareVersion: null,
      currentVersion: options.currentVersion,
      updateAvailable: false,
      firmwareUpdateAvailable: false,
      offlineMode: true,
      offlineMessage: options.strictlyOfflineMode ? 'Strictly offline mode is enabled.' : null,
      releaseUrl: '',
      companionInstallerUrl: null,
      firmwareUf2Url: null,
      firmwareAssetName: null,
      sha256Expected: null
    };
  }

  const repo = options.repo ?? 'Katkat95/DS5_Bridge';
  const fetchFn = options.fetchImpl ?? fetch;
  try {
    const response = await fetchFn(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(RELEASE_CHECK_TIMEOUT_MS)
    });
    if (!response.ok) {
      return {
        latestVersion: options.currentVersion,
        latestFirmwareVersion: null,
        currentVersion: options.currentVersion,
        updateAvailable: false,
        firmwareUpdateAvailable: false,
        offlineMode: false,
        offlineMessage: `Release check failed (HTTP ${response.status}).`,
        releaseUrl: '',
        companionInstallerUrl: null,
        firmwareUf2Url: null,
        firmwareAssetName: null,
        sha256Expected: null
      };
    }

    const data = (await response.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: GitHubReleaseAsset[];
    };
    const latestVersion = (data.tag_name ?? options.currentVersion).replace(/^v/i, '');
    const isNewer = compareSemver(latestVersion, options.currentVersion) > 0;
    const isIgnored = options.ignoredVersion ? latestVersion === options.ignoredVersion : false;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const uf2Asset = selectBoardFirmwareAsset(assets, options.board);
    const parsedFirmwareVersion = uf2Asset ? parseFirmwareVersionFromAssetName(uf2Asset.name) : null;
    const latestFirmwareVersion = uf2Asset ? (parsedFirmwareVersion ?? latestVersion) : null;
    const isFirmwareNewer = uf2Asset !== null && latestFirmwareVersion !== null
      && compareSemver(latestFirmwareVersion, options.currentVersion) > 0;
    const isFirmwareIgnored = options.ignoredVersion
      ? (latestFirmwareVersion === options.ignoredVersion || isIgnored)
      : false;
    const zipOrExe = assets.find((a) => /setup.*\.exe$/i.test(a.name))
      ?? assets.find((a) => /\.exe$/i.test(a.name))
      ?? assets.find((a) => /\.zip$/i.test(a.name))
      ?? null;

    let sha256Expected: string | null = null;
    if (uf2Asset) {
      const checksumAsset = assets.find((a) => a.name === 'SHA256SUMS.txt') ?? null;
      if (checksumAsset) {
        try {
          const checksumResp = await fetchFn(checksumAsset.browser_download_url, {
            signal: AbortSignal.timeout(RELEASE_CHECK_TIMEOUT_MS)
          });
          if (checksumResp.ok) {
            const checksums = parseSha256SumsText(await checksumResp.text());
            sha256Expected = checksums.get(uf2Asset.name) ?? null;
          }
        } catch {
          sha256Expected = null;
        }
      }
    }

    return {
      latestVersion,
      latestFirmwareVersion,
      currentVersion: options.currentVersion,
      updateAvailable: isNewer && !isIgnored,
      firmwareUpdateAvailable: isFirmwareNewer && !isFirmwareIgnored,
      offlineMode: false,
      offlineMessage: null,
      releaseUrl: data.html_url ?? '',
      companionInstallerUrl: zipOrExe?.browser_download_url ?? null,
      firmwareUf2Url: uf2Asset?.browser_download_url ?? null,
      firmwareAssetName: uf2Asset?.name ?? null,
      sha256Expected
    };
  } catch {
    return {
      latestVersion: options.currentVersion,
      latestFirmwareVersion: null,
      currentVersion: options.currentVersion,
      updateAvailable: false,
      firmwareUpdateAvailable: false,
      offlineMode: true,
      offlineMessage: 'Unable to reach GitHub Releases (offline or 5 s timeout).',
      releaseUrl: '',
      companionInstallerUrl: null,
      firmwareUf2Url: null,
      firmwareAssetName: null,
      sha256Expected: null
    };
  }
}
