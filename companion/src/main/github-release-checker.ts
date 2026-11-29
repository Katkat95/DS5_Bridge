export type BridgeBoardTarget = 'pico2_w' | 'waveshare_rp2350b_plus_w';

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseUpdateInfo {
  latestVersion: string;
  currentVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  companionInstallerUrl: string | null;
  firmwareUf2Url: string | null;
  firmwareAssetName: string | null;
}

/**
 * Local-only build: online GitHub release checks are intentionally disabled
 * so official releases never overwrite custom local firmware or companion builds.
 */
export async function checkLatestGitHubRelease(options: {
  currentVersion: string;
  board?: BridgeBoardTarget;
  repo?: string;
  fetchImpl?: typeof fetch;
}): Promise<ReleaseUpdateInfo> {
  return {
    latestVersion: options.currentVersion,
    currentVersion: options.currentVersion,
    updateAvailable: false,
    releaseUrl: '',
    companionInstallerUrl: null,
    firmwareUf2Url: null,
    firmwareAssetName: null
  };
}
