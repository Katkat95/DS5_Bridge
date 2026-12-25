import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildLibretroThumbnailUrls,
  downloadAndCacheArtwork,
  resolveGameArtwork
} from './game-artwork-resolver';
import { MAX_BANNER_FILE_BYTES } from './game-library-scanner';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-artwork-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('game-artwork-resolver', () => {
  it('stays strictly offline when opt-ins are disabled', async () => {
    const bannerDir = makeTempDir();
    const fetchFn = vi.fn();

    const result = await resolveGameArtwork({
      profileId: 'auto-rom-bloodborne',
      gameTitle: 'Bloodborne',
      bannerDir,
      fetchFn
    });

    expect(result).toEqual({ bannerPath: null, source: null });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('returns cached local artwork without calling the network', async () => {
    const bannerDir = makeTempDir();
    const cachedPath = path.join(bannerDir, 'artwork-auto-rom-ico.png');
    fs.writeFileSync(cachedPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const fetchFn = vi.fn();

    const result = await resolveGameArtwork({
      profileId: 'auto-rom-ico',
      gameTitle: 'ICO',
      bannerDir,
      allowLibretro: true,
      allowSteamGridDb: true,
      steamGridDbApiKey: 'test-key',
      fetchFn
    });

    expect(result).toEqual({ bannerPath: cachedPath, source: 'local' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('fetches and caches Libretro boxart when opted in', async () => {
    const bannerDir = makeTempDir();
    const urls = buildLibretroThumbnailUrls('Demon\'s Souls', ['Sony - PlayStation 3']);
    expect(urls[0]).toContain('thumbnails.libretro.com');

    const fetchFn = vi.fn(async () => new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
      status: 200,
      headers: { 'content-type': 'image/png' }
    }));

    const result = await resolveGameArtwork({
      profileId: 'auto-rom-demons-souls',
      gameTitle: "Demon's Souls",
      bannerDir,
      allowLibretro: true,
      libretroSystems: ['Sony - PlayStation 3'],
      fetchFn
    });

    expect(result.source).toBe('libretro');
    expect(result.bannerPath).not.toBeNull();
    expect(fs.existsSync(result.bannerPath!)).toBe(true);
  });

  it('fetches and caches SteamGridDB artwork with Bearer auth when opted in', async () => {
    const bannerDir = makeTempDir();
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/search/autocomplete/')) {
        expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer sgdb-secret');
        return new Response(JSON.stringify({ data: [{ id: 1234 }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
      if (url.includes('/grids/game/1234')) {
        return new Response(JSON.stringify({ data: [{ url: 'https://cdn.steamgriddb.com/hero.jpg' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
      return new Response(Buffer.from([0xff, 0xd8, 0xff]), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' }
      });
    });

    const result = await resolveGameArtwork({
      profileId: 'auto-recomp-longshot',
      gameTitle: 'Longshot',
      bannerDir,
      allowSteamGridDb: true,
      steamGridDbApiKey: 'sgdb-secret',
      fetchFn
    });

    expect(result.source).toBe('steamgriddb');
    expect(result.bannerPath?.endsWith('.jpg')).toBe(true);
    expect(fs.existsSync(result.bannerPath!)).toBe(true);
  });

  it('rejects oversized or unsupported artwork responses', async () => {
    const bannerDir = makeTempDir();
    const oversized = vi.fn(async () => new Response(Buffer.alloc(1), {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'content-length': String(MAX_BANNER_FILE_BYTES + 1)
      }
    }));
    const badType = vi.fn(async () => new Response('<html>not an image</html>', {
      status: 200,
      headers: { 'content-type': 'text/html' }
    }));

    expect(await downloadAndCacheArtwork('https://example.com/a.png', 'big', bannerDir, { fetchFn: oversized })).toBeNull();
    expect(await downloadAndCacheArtwork('https://example.com/b', 'bad', bannerDir, { fetchFn: badType })).toBeNull();
  });
});
