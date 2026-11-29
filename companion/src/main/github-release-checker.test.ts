import { describe, expect, it, vi } from 'vitest';
import { checkLatestGitHubRelease } from './github-release-checker';

describe('github-release-checker (local-only mode)', () => {
  it('never performs network requests and always reports no online update', async () => {
    const fetchMock = vi.fn();

    const info = await checkLatestGitHubRelease({
      currentVersion: '2.0.1',
      board: 'pico2_w',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(info.updateAvailable).toBe(false);
    expect(info.latestVersion).toBe('2.0.1');
    expect(info.companionInstallerUrl).toBeNull();
    expect(info.firmwareUf2Url).toBeNull();
  });
});
