import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const companionRoot = path.resolve(scriptDir, '..');
const presetsPath = path.join(companionRoot, 'src', 'shared', 'game-presets.ts');

const MAX_NEW_PER_RUN = Number.parseInt(process.env.DS5_SYNC_MAX_NEW || '40', 10);
const REQUEST_TIMEOUT_MS = 10000;

function normalizeTitle(name) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[™®©:'’\-–—.,!&+()/\\[\]{}]/g, ' ')
    .replace(/\b(edition|definitive|enhanced|complete|goty|game of the year|remastered|remake|hd|directors cut|director s cut)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toKebabId(name, fallbackId) {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return slug || `steam-${fallbackId}`;
}

const GENERIC_EXE_STEMS = new Set([
  'game', 'launcher', 'win64', 'win32', 'client', 'demo', 'setup', 'install',
  'updater', 'patcher', 'crashreporter', 'shipping', 'retail', 'app', 'main', 'start'
]);

function makeSafeExecutable(name, appId) {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©:'’\-–—.,!&+()/\\[\]{}?*<>|"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const pascal = cleaned
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 40);
  if (!pascal || pascal.length < 4 || GENERIC_EXE_STEMS.has(pascal.toLowerCase())) {
    return `SteamApp${appId}.exe`;
  }
  return `${pascal}.exe`;
}

const EXCLUDED_TITLE_RE = /\b(soundtrack|ost|artbook|art book|digital deluxe|season pass|upgrade|dlc|demo|playtest|dedicated server|sdk|tool|benchmark|wallpaper|vrchat|steamvr|ovr |3dmark|lossless scaling|rpg maker)\b/i;
const XBOX_PUBLISHERS_RE = /\b(xbox game studios|microsoft|bethesda|id software|arkane|machinegames|obsidian|playground games|turn 10|343 industries|the coalition|ninja theory|rare|mojang|compulsion games|inxile|double fine|undead labs)\b/i;

async function fetchJson(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'DS5-Bridge-Preset-Sync/1.0' },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPCGamingWikiDualSenseAppIds(fetchImpl = fetch) {
  const nativeAppIds = new Set();
  try {
    const limit = 500;
    for (let offset = 0; offset < 5000; offset += limit) {
      const url =
        'https://www.pcgamingwiki.com/w/api.php?action=cargoquery' +
        '&tables=Infobox_game,Input' +
        '&join_on=Infobox_game._pageID=Input._pageID' +
        '&fields=Infobox_game.Steam_AppID,Input.DualSense_adaptive_triggers,Input.DualSense_haptic_feedback' +
        '&where=Input.DualSense_adaptive_triggers=%22true%22%20OR%20Input.DualSense_haptic_feedback=%22true%22' +
        `&limit=${limit}&offset=${offset}&format=json`;
      const data = await fetchJson(url, fetchImpl);
      if (data?.error) {
        console.warn('PCGamingWiki Cargo API error (falling back to wiki list):', data.error.info || data.error.code);
        break;
      }
      const rows = data?.cargoquery ?? [];
      for (const row of rows) {
        const rawIds = String(row?.title?.['Steam AppID'] ?? row?.title?.Steam_AppID ?? '');
        for (const id of rawIds.split(/[,\s]+/)) {
          if (/^\d+$/.test(id.trim())) {
            nativeAppIds.add(id.trim());
          }
        }
      }
      if (rows.length < limit) break;
    }
  } catch (err) {
    console.warn('PCGamingWiki DualSense query failed (continuing with Steam metadata only):', err.message);
  }
  return nativeAppIds;
}

async function fetchPCGamingWikiDualSenseTitles(fetchImpl = fetch) {
  const nativeTitles = new Set();
  try {
    const url =
      'https://www.pcgamingwiki.com/w/api.php?action=parse' +
      '&page=List_of_games_that_support_Dualsense_haptic_feedback' +
      '&prop=text&format=json';
    const data = await fetchJson(url, fetchImpl);
    if (data?.error) {
      console.warn('PCGamingWiki parse API error:', data.error.info || data.error.code);
      return nativeTitles;
    }
    const html = data?.parse?.text?.['*'] || '';
    for (const row of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []) {
      const m = row.match(/<td[^>]*>\s*<a [^>]*title="([^"]+)"[^>]*>([^<]+)<\/a>\s*<\/td>/);
      if (m) {
        const norm = normalizeTitle(decodeHtmlEntities(m[2]));
        if (norm) nativeTitles.add(norm);
      }
    }
  } catch (err) {
    console.warn('PCGamingWiki DualSense list fetch failed:', err.message);
  }
  return nativeTitles;
}

function promoteExistingCalibratedPresets(src, nativeAppIds, nativeTitles = new Set()) {
  if (nativeAppIds.size === 0 && nativeTitles.size === 0) {
    return { src, promoted: [] };
  }

  const catalogStartMarker = 'export const GAME_PRESET_CATALOG: readonly GamePresetDefinition[] = [';
  const catalogEndMarkerMatch = src.match(/\r?\n\];\r?\n\r?\nexport const GAME_PROFILE_TEMPLATES:/);
  const startIdx = src.indexOf(catalogStartMarker);
  const endIdx = catalogEndMarkerMatch ? catalogEndMarkerMatch.index : -1;
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return { src, promoted: [] };
  }

  const header = src.slice(0, startIdx);
  const catalogBody = src.slice(startIdx, endIdx);
  const footer = src.slice(endIdx);
  const promoted = [];

  const updatedBody = catalogBody.replace(/  \{\r?\n[\s\S]*?\r?\n  \}/g, (block) => {
    const tierMatch = block.match(/supportTier:\s*'([^']+)'/);
    const appIdMatch = block.match(/steamAppId:\s*'(\d+)'/);
    if (!tierMatch || tierMatch[1] !== 'calibrated' || !appIdMatch) {
      return block;
    }

    const appId = appIdMatch[1];
    const presetIdMatch = block.match(/presetId:\s*'([^']+)'/);
    const nameMatch = block.match(/name:\s*(?:'([^']+)'|"([^"]+)")/);
    const name = nameMatch?.[1] ?? nameMatch?.[2] ?? '';
    const isNative = nativeAppIds.has(appId) || (name && nativeTitles.has(normalizeTitle(name)));
    if (!isNative) {
      return block;
    }

    promoted.push({
      presetId: presetIdMatch?.[1] ?? appId,
      name: name || appId,
      steamAppId: appId
    });

    return block
      .replace(/supportTier:\s*'calibrated'/, "supportTier: 'native'")
      .replace(/speakerVolumePercent:\s*\d+/, 'speakerVolumePercent: 85')
      .replace(/quietMode:\s*(?:true|false)/, 'quietMode: false')
      .replace(/triggerEffectIntensityPercent:\s*\d+/, 'triggerEffectIntensityPercent: 100')
      .replace(/hostPersonaMode:\s*(?:'[^']*'|null)/, "hostPersonaMode: 'dualsense'");
  });

  return {
    src: header + updatedBody + footer,
    promoted
  };
}

async function fetchCandidateAppIds() {
  const candidates = new Set();
  try {
    const charts = await fetchJson('https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/');
    for (const rank of charts?.response?.ranks ?? []) {
      if (rank?.appid) candidates.add(String(rank.appid));
    }
  } catch (err) {
    console.warn('Steam Charts fetch failed:', err.message);
  }

  try {
    const spy = await fetchJson('https://steamspy.com/api.php?request=top100in2weeks');
    for (const item of Object.values(spy ?? {})) {
      if (item?.appid) candidates.add(String(item.appid));
    }
  } catch (err) {
    console.warn('SteamSpy top100in2weeks fetch failed:', err.message);
  }

  return [...candidates];
}

function classifyFromSteamDetails(details, isNativeDualSense) {
  const genres = (details.genres ?? []).map((g) => String(g.description ?? '').toLowerCase());
  const categories = new Set((details.categories ?? []).map((c) => Number(c.id)));
  const text = `${details.name ?? ''} ${genres.join(' ')}`.toLowerCase();

  if (isNativeDualSense) {
    if (genres.some((g) => g.includes('racing') || g.includes('sports'))) {
      return { supportTier: 'native', ldz: 2, rdz: 2, speaker: 80, trigger: 100, haptics: 115, color: '#ef4444' };
    }
    if (genres.some((g) => g.includes('rpg'))) {
      return { supportTier: 'native', ldz: 3, rdz: 3, speaker: 80, trigger: 95, haptics: 110, color: '#a855f7' };
    }
    if (genres.some((g) => g.includes('indie'))) {
      return { supportTier: 'native', ldz: 4, rdz: 4, speaker: 85, trigger: 90, haptics: 105, color: '#06b6d4' };
    }
    return { supportTier: 'native', ldz: 3, rdz: 3, speaker: 85, trigger: 100, haptics: 115, color: '#0ea5e9' };
  }

  if (genres.some((g) => g.includes('racing') || g.includes('sports'))) {
    return { supportTier: 'calibrated', ldz: 2, rdz: 3, speaker: 0, trigger: 0, haptics: 110, color: '#ec4899' };
  }
  if (/\b(fps|shooter|first-person|battle royale)\b/.test(text) || categories.has(1) && genres.includes('action') && /\b(shoot|gun|combat|strike)\b/.test(text)) {
    return { supportTier: 'calibrated', ldz: 2, rdz: 2, speaker: 0, trigger: 0, haptics: 90, color: '#ef4444' };
  }
  if (/\b(fighting|beat 'em up)\b/.test(text)) {
    return { supportTier: 'calibrated', ldz: 3, rdz: 5, speaker: 0, trigger: 0, haptics: 105, color: '#e11d48' };
  }
  if (/\b(metroidvania|platformer|roguelike)\b/.test(text)) {
    return { supportTier: 'calibrated', ldz: 3, rdz: 4, speaker: 0, trigger: 0, haptics: 100, color: '#10b981' };
  }
  if (genres.some((g) => g.includes('rpg')) && !genres.some((g) => g.includes('action'))) {
    return { supportTier: 'calibrated', ldz: 6, rdz: 6, speaker: 0, trigger: 0, haptics: 95, color: '#6366f1' };
  }
  return { supportTier: 'calibrated', ldz: 4, rdz: 4, speaker: 0, trigger: 0, haptics: 105, color: '#3b82f6' };
}

function formatPreset(e) {
  const nameLit = e.name.includes("'") ? JSON.stringify(e.name) : `'${e.name}'`;
  const appLit = e.steamAppId ? `'${e.steamAppId}'` : 'null';
  const exeLit = `[${e.executables.map((x) => (x.includes("'") ? JSON.stringify(x) : `'${x}'`)).join(', ')}]`;
  const personaLit = e.hostPersonaMode ? `'${e.hostPersonaMode}'` : 'null';
  return `  {\n    presetId: '${e.presetId}',\n    name: ${nameLit},\n    category: 'game',\n    supportTier: '${e.supportTier}',\n    steamAppId: ${appLit},\n    executables: ${exeLit},\n    lightbarColor: '${e.lightbarColor}',\n    lightbarBrightnessPercent: ${e.lightbarBrightnessPercent},\n    speakerVolumePercent: ${e.speakerVolumePercent},\n    quietMode: ${e.quietMode},\n    hapticsGainPercent: ${e.hapticsGainPercent},\n    triggerEffectIntensityPercent: ${e.triggerEffectIntensityPercent},\n    leftStickRadialDeadzonePercent: ${e.leftStickRadialDeadzonePercent},\n    rightStickRadialDeadzonePercent: ${e.rightStickRadialDeadzonePercent},\n    pollingRateMode: '${e.pollingRateMode}',\n    hostPersonaMode: ${personaLit}\n  }`;
}

async function main() {
  let src = fs.readFileSync(presetsPath, 'utf8');

  const existingIds = new Set([...src.matchAll(/presetId:\s*'([^']+)'/g)].map((m) => m[1]));
  const existingNames = new Set([...src.matchAll(/name:\s*(?:'([^']+)'|"([^"]+)")/g)].map((m) => normalizeTitle(m[1] || m[2])));
  const existingAppIds = new Set([...src.matchAll(/steamAppId:\s*'([^']+)'/g)].map((m) => m[1]));

  const [nativeAppIds, nativeTitles, candidateAppIds] = await Promise.all([
    fetchPCGamingWikiDualSenseAppIds(),
    fetchPCGamingWikiDualSenseTitles(),
    fetchCandidateAppIds()
  ]);

  const promotionResult = promoteExistingCalibratedPresets(src, nativeAppIds, nativeTitles);
  src = promotionResult.src;
  const promoted = promotionResult.promoted;
  if (promoted.length > 0) {
    console.log(`Promoted ${promoted.length} existing calibrated presets to native: ${promoted.map((p) => `${p.name} (${p.steamAppId})`).join(', ')}`);
  }

  const newAppIds = candidateAppIds.filter((id) => !existingAppIds.has(id));
  console.log(`PCGamingWiki native DualSense AppIDs: ${nativeAppIds.size}, titles: ${nativeTitles.size}`);
  console.log(`New candidate AppIDs not yet in catalog: ${newAppIds.length}`);

  const added = [];
  for (const appId of newAppIds) {
    if (added.length >= MAX_NEW_PER_RUN) break;
    try {
      const resp = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=english`);
      const payload = resp?.[appId];
      if (!payload?.success || !payload.data) continue;

      const d = payload.data;
      if (d.type !== 'game' || d.is_free === undefined && !d.name) continue;
      if (!d.name || EXCLUDED_TITLE_RE.test(d.name)) continue;
      if (!/^[\x20-\x7E\u00C0-\u024F\u2013\u2014\u2018\u2019\u2122\u00AE]+$/.test(d.name)) continue;

      const categories = new Set((d.categories ?? []).map((c) => Number(c.id)));
      const hasControllerSupport =
        d.controller_support === 'full'
        || d.controller_support === 'partial'
        || categories.has(28)
        || categories.has(18);
      if (!hasControllerSupport) continue;

      const norm = normalizeTitle(d.name);
      if (!norm || norm.length < 2 || existingNames.has(norm)) continue;

      let pid = toKebabId(d.name, appId);
      if (existingIds.has(pid)) {
        pid = `${pid}-${appId}`;
        if (existingIds.has(pid)) continue;
      }

      const pubDev = `${(d.publishers ?? []).join(' ')} ${(d.developers ?? []).join(' ')}`;
      const isNative = nativeAppIds.has(appId) || nativeTitles.has(norm);
      const isXbox = !isNative && XBOX_PUBLISHERS_RE.test(pubDev);
      const cal = classifyFromSteamDetails(d, isNative);

      existingIds.add(pid);
      existingNames.add(norm);
      existingAppIds.add(appId);

      added.push({
        presetId: pid,
        name: d.name.trim(),
        supportTier: cal.supportTier,
        steamAppId: appId,
        executables: [makeSafeExecutable(d.name, appId)],
        lightbarColor: cal.color,
        lightbarBrightnessPercent: cal.supportTier === 'native' ? 85 : 80,
        speakerVolumePercent: cal.speaker,
        quietMode: cal.supportTier !== 'native',
        hapticsGainPercent: cal.haptics,
        triggerEffectIntensityPercent: cal.trigger,
        leftStickRadialDeadzonePercent: cal.ldz,
        rightStickRadialDeadzonePercent: cal.rdz,
        pollingRateMode: '1000',
        hostPersonaMode: cal.supportTier === 'native' ? 'dualsense' : (isXbox ? 'xbox' : 'dualsense')
      });

      // Polite rate limit for Steam Store API
      await sleep(250);
    } catch (err) {
      console.warn(`Skipping AppID ${appId}:`, err.message);
    }
  }

  if (added.length === 0 && promoted.length === 0) {
    console.log('No new controller-supported games to add and no calibrated presets to promote.');
    return;
  }

  if (added.length > 0) {
    const marker = '\n];\n\nexport const GAME_PROFILE_TEMPLATES:';
    const idx = src.indexOf(marker);
    if (idx === -1) throw new Error('GAME_PROFILE_TEMPLATES marker not found');

    const insertedBlock = ',\n' + added.map(formatPreset).join(',\n');
    src = src.slice(0, idx) + insertedBlock + src.slice(idx);
  }

  const todayVersion = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  src = src.replace(
    /export const EMBEDDED_CATALOG_VERSION = '[^']+';/,
    `export const EMBEDDED_CATALOG_VERSION = '${todayVersion}';`
  );

  fs.writeFileSync(presetsPath, src, 'utf8');
  console.log(`Updated catalog v${todayVersion}: added ${added.length}, promoted ${promoted.length}.`);
}

export {
  decodeHtmlEntities,
  fetchPCGamingWikiDualSenseAppIds,
  fetchPCGamingWikiDualSenseTitles,
  normalizeTitle,
  promoteExistingCalibratedPresets
};

const isDirectExecution = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
);

if (isDirectExecution) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
