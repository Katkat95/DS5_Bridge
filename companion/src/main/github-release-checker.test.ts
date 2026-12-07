import { describe, expect, it, vi } from 'vitest';
import { checkLatestGitHubRelease } from './github-release-checker';

const PICO_SHA256 = 'a'.repeat(64);
const WAVESHARE_SHA256 = 'b'.repeat(64);

function makeReleaseFetchMock(options: { includeChecksums?: boolean } = {}) {
  const assets = [
    {
      name: 'DS5-Bridge-Firmware-v1.3.0.uf2',
      browser_download_url: 'https://example.com/DS5-Bridge-Firmware-v1.3.0.uf2',
      size: 1_200_000
    },
    {
      name: 'DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2',
      browser_download_url: 'https://example.com/DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2',
      size: 1_250_000
    },
    {
      name: 'DS5-Bridge-Companion-Setup-v1.3.0.exe',
      browser_download_url: 'https://example.com/DS5-Bridge-Companion-Setup-v1.3.0.exe',
      size: 50_000_000
    }
  ];
  if (options.includeChecksums !== false) {
    assets.push({
      name: 'SHA256SUMS.txt',
      browser_download_url: 'https://example.com/SHA256SUMS.txt',
      size: 256
    });
  }

  return vi.fn(async (url: string) => {
    if (url.endsWith('/releases/latest')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v1.3.0',
          html_url: 'https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.0',
          assets
        })
      };
    }
    if (url.endsWith('/SHA256SUMS.txt')) {
      return {
        ok: true,
        status: 200,
        text: async () => [
          `${PICO_SHA256}  DS5-Bridge-Firmware-v1.3.0.uf2`,
          `${WAVESHARE_SHA256}  DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2`
        ].join('\n')
      };
    }
    return { ok: false, status: 404 };
  });
}

describe('github-release-checker', () => {
  it('never performs network requests and always reports no online update in local-only mode', async () => {
    const fetchMock = vi.fn();

    const info = await checkLatestGitHubRelease({
      currentVersion: '2.0.1',
      board: 'pico2w-4mb',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(info.updateAvailable).toBe(false);
    expect(info.latestVersion).toBe('2.0.1');
    expect(info.companionInstallerUrl).toBeNull();
    expect(info.firmwareUf2Url).toBeNull();
    expect(info.sha256Expected).toBeNull();
  });

  it('selects the matching UF2 asset and SHA-256 for pico2w-4mb and waveshare-16mb', async () => {
    const fetchMock = makeReleaseFetchMock();

    const pico = await checkLatestGitHubRelease({
      currentVersion: '1.2.0',
      board: 'pico2w-4mb',
      allowOnlineCheck: true,
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(pico.updateAvailable).toBe(true);
    expect(pico.firmwareAssetName).toBe('DS5-Bridge-Firmware-v1.3.0.uf2');
    expect(pico.firmwareUf2Url).toBe('https://example.com/DS5-Bridge-Firmware-v1.3.0.uf2');
    expect(pico.sha256Expected).toBe(PICO_SHA256);

    const waveshare = await checkLatestGitHubRelease({
      currentVersion: '1.2.0',
      board: 'waveshare-16mb',
      allowOnlineCheck: true,
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(waveshare.firmwareAssetName).toBe('DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2');
    expect(waveshare.firmwareUf2Url).toBe('https://example.com/DS5-Bridge-Firmware-Waveshare-v1.3.0.uf2');
    expect(waveshare.sha256Expected).toBe(WAVESHARE_SHA256);
  });

  it('does not guess or expose a firmware UF2 URL when board is omitted or null', async () => {
    const fetchMock = makeReleaseFetchMock();

    const info = await checkLatestGitHubRelease({
      currentVersion: '1.2.0',
      board: null,
      allowOnlineCheck: true,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(info.updateAvailable).toBe(true);
    expect(info.firmwareUf2Url).toBeNull();
    expect(info.firmwareAssetName).toBeNull();
    expect(info.sha256Expected).toBeNull();
  });

  it('leaves sha256Expected null when SHA256SUMS.txt is absent', async () => {
    const fetchMock = makeReleaseFetchMock({ includeChecksums: false });

    const info = await checkLatestGitHubRelease({
      currentVersion: '1.2.0',
      board: 'pico2w-4mb',
      allowOnlineCheck: true,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(info.firmwareAssetName).toBe('DS5-Bridge-Firmware-v1.3.0.uf2');
    expect(info.sha256Expected).toBeNull();
  });

  it('parses UF2 asset version independently from companion release tag', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/releases/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tag_name: 'v1.2.3',
            html_url: 'https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.2.3',
            assets: [
              {
                name: 'DS5-Bridge-Firmware-v1.2.2.uf2',
                browser_download_url: 'https://example.com/DS5-Bridge-Firmware-v1.2.2.uf2',
                size: 1_200_000
              },
              {
                name: 'DS5-Bridge-Companion-Setup-v1.2.3.exe',
                browser_download_url: 'https://example.com/DS5-Bridge-Companion-Setup-v1.2.3.exe',
                size: 50_000_000
              }
            ]
          })
        };
      }
      return { ok: false, status: 404 };
    });

    const info = await checkLatestGitHubRelease({
      currentVersion: '1.2.2',
      board: 'pico2w-4mb',
      allowOnlineCheck: true,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(info.latestVersion).toBe('1.2.3');
    expect(info.latestFirmwareVersion).toBe('1.2.2');
    expect(info.updateAvailable).toBe(true);
    expect(info.firmwareUpdateAvailable).toBe(false);
    expect(info.companionInstallerUrl).toBe('https://example.com/DS5-Bridge-Companion-Setup-v1.2.3.exe');
  });
});
