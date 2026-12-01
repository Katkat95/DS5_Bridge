import { createHash } from 'node:crypto';
import { checkSufficientFreeSpace, MIN_REQUIRED_FREE_BYTES } from './profile-io-service';

export type BridgeBoardTarget = 'pico2_w' | 'waveshare_rp2350b_plus_w';

export const RELEASE_CHECK_TIMEOUT_MS = 5000;

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseUpdateInfo {
  latestVersion: string;
  currentVersion: string;
  updateAvailable: boolean;
  offlineMode: boolean;
  offlineMessage: string | null;
  releaseUrl: string;
  companionInstallerUrl: string | null;
  firmwareUf2Url: string | null;
  firmwareAssetName: string | null;
  sha256Expected: string | null;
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

/**
 * Checks GitHub Releases with a 5 s timeout when allowOnlineCheck is true and
 * strictlyOfflineMode is false. Respects offline-first governance by never making
 * network requests unless explicitly opted in.
 */
export async function checkLatestGitHubRelease(options: {
  currentVersion: string;
  board?: BridgeBoardTarget;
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
      currentVersion: options.currentVersion,
      updateAvailable: false,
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
        currentVersion: options.currentVersion,
        updateAvailable: false,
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
    const uf2Asset = assets.find((a) => a.name.endsWith('.uf2')) ?? null;
    const zipOrExe = assets.find((a) => /\.(zip|exe)$/i.test(a.name)) ?? null;

    return {
      latestVersion,
      currentVersion: options.currentVersion,
      updateAvailable: isNewer && !isIgnored,
      offlineMode: false,
      offlineMessage: null,
      releaseUrl: data.html_url ?? '',
      companionInstallerUrl: zipOrExe?.browser_download_url ?? null,
      firmwareUf2Url: uf2Asset?.browser_download_url ?? null,
      firmwareAssetName: uf2Asset?.name ?? null,
      sha256Expected: null
    };
  } catch {
    return {
      latestVersion: options.currentVersion,
      currentVersion: options.currentVersion,
      updateAvailable: false,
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
