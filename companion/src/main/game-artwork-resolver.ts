import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_BANNER_EXTENSIONS,
  MAX_BANNER_FILE_BYTES,
  isCanonicalBannerPathInDir
} from './game-library-scanner';

export type ArtworkSource = 'local' | 'libretro' | 'steamgriddb';

const ARTWORK_DOWNLOAD_TIMEOUT_MS = 5000;
const LIBRETRO_THUMBNAILS_BASE = 'https://thumbnails.libretro.com';
const STEAMGRIDDB_API_BASE = 'https://www.steamgriddb.com/api/v2';

export const DEFAULT_LIBRETRO_SYSTEMS: readonly string[] = [
  'Sony - PlayStation 2',
  'Sony - PlayStation',
  'Sony - PlayStation Portable',
  'Nintendo - GameCube',
  'Nintendo - Wii',
  'Nintendo - Nintendo 64',
  'Nintendo - Nintendo 3DS',
  'Nintendo - Nintendo DS',
  'Nintendo - Game Boy Advance',
  'Nintendo - Super Nintendo Entertainment System',
  'Sega - Dreamcast'
];

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface GameArtworkRequest {
  profileId: string;
  gameTitle: string;
  bannerDir: string;
  allowLibretro?: boolean;
  allowSteamGridDb?: boolean;
  steamGridDbApiKey?: string | null;
  libretroSystems?: readonly string[];
  fetchFn?: FetchLike;
  timeoutMs?: number;
}

export interface GameArtworkResult {
  bannerPath: string | null;
  source: ArtworkSource | null;
}

export function sanitizeArtworkFileStem(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'game';
}

function sanitizeLibretroTitle(title: string): string {
  return title
    .trim()
    .replace(/[&*/:`<>?\\|"]/g, '_')
    .replace(/\s+/g, ' ');
}

export function buildLibretroThumbnailUrls(
  gameTitle: string,
  systems: readonly string[] = DEFAULT_LIBRETRO_SYSTEMS
): string[] {
  const safeTitle = sanitizeLibretroTitle(gameTitle);
  if (!safeTitle) {
    return [];
  }
  const encodedTitle = encodeURIComponent(safeTitle);
  return systems.map((system) => {
    const encodedSystem = encodeURIComponent(system);
    return `${LIBRETRO_THUMBNAILS_BASE}/${encodedSystem}/Named_Boxarts/${encodedTitle}.png`;
  });
}

function findExistingCachedArtwork(bannerDir: string, stem: string): string | null {
  for (const ext of ALLOWED_BANNER_EXTENSIONS) {
    const candidate = path.join(bannerDir, `artwork-${stem}${ext}`);
    if (isCanonicalBannerPathInDir(candidate, bannerDir) && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function extensionFromUrlOrContentType(url: string, contentType: string | null): string | null {
  const ct = (contentType ?? '').toLowerCase();
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return '.jpg';

  try {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    if (ALLOWED_BANNER_EXTENSIONS.has(ext)) {
      return ext;
    }
  } catch {
    return null;
  }
  return null;
}

export async function downloadAndCacheArtwork(
  url: string,
  stem: string,
  bannerDir: string,
  options: { fetchFn?: FetchLike; timeoutMs?: number } = {}
): Promise<string | null> {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? ARTWORK_DOWNLOAD_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url, { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    const ext = extensionFromUrlOrContentType(url, response.headers.get('content-type'));
    if (!ext || !ALLOWED_BANNER_EXTENSIONS.has(ext)) {
      return null;
    }
    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > MAX_BANNER_FILE_BYTES) {
        return null;
      }
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BANNER_FILE_BYTES) {
      return null;
    }

    fs.mkdirSync(bannerDir, { recursive: true });
    const targetPath = path.join(bannerDir, `artwork-${stem}${ext}`);
    if (!isCanonicalBannerPathInDir(targetPath, bannerDir)) {
      return null;
    }
    fs.writeFileSync(targetPath, bytes);
    return targetPath;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveFromSteamGridDb(
  gameTitle: string,
  apiKey: string,
  stem: string,
  bannerDir: string,
  fetchFn: FetchLike,
  timeoutMs: number
): Promise<string | null> {
  const headers = { Authorization: `Bearer ${apiKey}` };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const searchUrl = `${STEAMGRIDDB_API_BASE}/search/autocomplete/${encodeURIComponent(gameTitle.trim())}`;
    const searchRes = await fetchFn(searchUrl, { headers, signal: controller.signal });
    if (!searchRes.ok) {
      return null;
    }
    const searchJson = (await searchRes.json()) as { data?: Array<{ id?: number }> };
    const gameId = searchJson.data?.find((entry) => typeof entry.id === 'number')?.id;
    if (typeof gameId !== 'number') {
      return null;
    }

    const gridsUrl = `${STEAMGRIDDB_API_BASE}/grids/game/${gameId}?dimensions=920x430,460x215,600x900`;
    const gridsRes = await fetchFn(gridsUrl, { headers, signal: controller.signal });
    if (!gridsRes.ok) {
      return null;
    }
    const gridsJson = (await gridsRes.json()) as { data?: Array<{ url?: string }> };
    const imageUrl = gridsJson.data?.find((entry) => typeof entry.url === 'string' && entry.url.startsWith('https://'))?.url;
    if (!imageUrl) {
      return null;
    }
    return downloadAndCacheArtwork(imageUrl, stem, bannerDir, { fetchFn, timeoutMs });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves a cached local banner for a game/ROM/recomp profile.
 * Strictly offline-first: performs zero network requests unless the caller
 * explicitly opts into `allowLibretro` and/or `allowSteamGridDb` (+ API key).
 */
export async function resolveGameArtwork(request: GameArtworkRequest): Promise<GameArtworkResult> {
  const stem = sanitizeArtworkFileStem(request.profileId);
  const existing = findExistingCachedArtwork(request.bannerDir, stem);
  if (existing) {
    return { bannerPath: existing, source: 'local' };
  }

  const title = request.gameTitle.trim();
  if (!title) {
    return { bannerPath: null, source: null };
  }

  const fetchFn = request.fetchFn ?? fetch;
  const timeoutMs = request.timeoutMs ?? ARTWORK_DOWNLOAD_TIMEOUT_MS;

  if (request.allowLibretro) {
    const urls = buildLibretroThumbnailUrls(title, request.libretroSystems);
    for (const url of urls) {
      const saved = await downloadAndCacheArtwork(url, stem, request.bannerDir, { fetchFn, timeoutMs });
      if (saved) {
        return { bannerPath: saved, source: 'libretro' };
      }
    }
  }

  const apiKey = request.steamGridDbApiKey?.trim() ?? '';
  if (request.allowSteamGridDb && apiKey.length > 0) {
    const saved = await resolveFromSteamGridDb(title, apiKey, stem, request.bannerDir, fetchFn, timeoutMs);
    if (saved) {
      return { bannerPath: saved, source: 'steamgriddb' };
    }
  }

  return { bannerPath: null, source: null };
}
