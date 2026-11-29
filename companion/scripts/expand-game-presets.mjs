import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const companionRoot = path.resolve(scriptDir, '..');
const presetsPath = path.join(companionRoot, 'src', 'shared', 'game-presets.ts');

const TARGET_TOTAL_GAMES = 2050;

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

// Curated Category A (Native DualSense PC support) additions not already in the 84 existing native titles
const CURATED_NATIVE_ADDITIONS = [
  // Action-Adventure / Horror / Narrative Shooter (85% speaker, 100% triggers, 3% dz)
  { appId: '412020', name: 'Metro Exodus', exe: ['MetroExodus.exe'], sub: 'action', color: '#f97316' },
  { appId: '264710', name: 'Subnautica', exe: ['Subnautica.exe'], sub: 'indie', color: '#06b6d4' },
  { appId: '848450', name: 'Subnautica: Below Zero', exe: ['SubnauticaZero.exe'], sub: 'indie', color: '#38bdf8' },
  { appId: '1824220', name: 'Chivalry 2', exe: ['Chivalry2-Win64-Shipping.exe'], sub: 'action', color: '#b91c1c' },
  { appId: '686810', name: 'Hell Let Loose', exe: ['HLL-Win64-Shipping.exe'], sub: 'action', color: '#4d7c0f' },
  { appId: '2051620', name: 'Enlisted', exe: ['enlisted.exe'], sub: 'action', color: '#ca8a04' },
  { appId: '1407200', name: 'World of Tanks', exe: ['WorldOfTanks.exe'], sub: 'action', color: '#ea580c' },
  { appId: '552990', name: 'World of Warships', exe: ['WorldOfWarships64.exe'], sub: 'action', color: '#0284c7' },
  { appId: '2379390', name: "Tom Clancy's Rainbow Six Extraction", exe: ['R6-Extraction.exe'], sub: 'action', color: '#eab308' },
  { appId: '1139900', name: 'Ghostrunner', exe: ['Ghostrunner-Win64-Shipping.exe'], sub: 'action', color: '#06b6d4' },
  { appId: '1203220', name: 'NARAKA: BLADEPOINT', exe: ['NarakaBladepoint.exe'], sub: 'action', color: '#dc2626' },
  { appId: '2437170', name: 'SMITE 2', exe: ['Hemingway-Win64-Shipping.exe'], sub: 'action', color: '#f59e0b' },
  { appId: '1692250', name: 'F1 22', exe: ['F1_22.exe'], sub: 'racing', color: '#ef4444' },
  { appId: '2195250', name: 'EA SPORTS FC 24', exe: ['FC24_App.exe'], sub: 'racing', color: '#22c55e' },
  { appId: '2338770', name: 'NBA 2K24', exe: ['NBA2K24.exe'], sub: 'racing', color: '#f97316' },
  { appId: '1264200', name: 'WRC 9 FIA World Rally Championship', exe: ['WRC9.exe'], sub: 'racing', color: '#ea580c' },
  { appId: '1462810', name: 'WRC 10 FIA World Rally Championship', exe: ['WRC10.exe'], sub: 'racing', color: '#dc2626' },
  { appId: '1423880', name: 'Rollerdrome', exe: ['Rollerdrome.exe'], sub: 'indie', color: '#f43f5e' },
  { appId: '1055540', name: 'A Short Hike', exe: ['AShortHike.exe'], sub: 'indie', color: '#22c55e' },
  { appId: '1332010', name: 'Stray', exe: ['Stray-Win64-Shipping.exe'], sub: 'indie', color: '#f59e0b' },
  { appId: '1492680', name: 'The Pathless', exe: ['ThePathless-Win64-Shipping.exe'], sub: 'indie', color: '#dc2626' },
  { appId: '1373960', name: 'Deliver Us Mars', exe: ['DeliverUsMars-Win64-Shipping.exe'], sub: 'action', color: '#ea580c' },
  { appId: '1496790', name: 'Gotham Knights', exe: ['GothamKnights.exe'], sub: 'action', color: '#6366f1' },
  { appId: '315210', name: 'Suicide Squad: Kill the Justice League', exe: ['SuicideSquad_KTJL.exe'], sub: 'action', color: '#a855f7' },
  { appId: '1693980', name: 'Dead Space', exe: ['Dead Space.exe'], sub: 'action', color: '#0ea5e9' },
  { appId: '1774580', name: 'STAR WARS Jedi: Survivor', exe: ['JediSurvivor.exe'], sub: 'action', color: '#38bdf8' },
  { appId: '1172380', name: 'STAR WARS Jedi: Fallen Order', exe: ['starwarsjedifallenorder.exe'], sub: 'action', color: '#0284c7' },
  { appId: '1293160', name: 'The Medium', exe: ['TheMedium-Win64-Shipping.exe'], sub: 'action', color: '#64748b' },
  { appId: '1153530', name: 'Chorus', exe: ['Chorus-Win64-Shipping.exe'], sub: 'action', color: '#8b5cf6' },
  { appId: '1358800', name: 'Evil West', exe: ['HighMoon-Win64-Shipping.exe'], sub: 'action', color: '#b91c1c' },
  { appId: '1239690', name: 'Atlas Fallen', exe: ['AtlasFallen.exe'], sub: 'rpg', color: '#d97706' },
  { appId: '1361210', name: 'Warhammer 40,000: Darktide', exe: ['Darktide.exe'], sub: 'action', color: '#7f1d1d' },
  { appId: '1501290', name: 'Tchia', exe: ['Tchia-Win64-Shipping.exe'], sub: 'indie', color: '#10b981' },
  { appId: '757310', name: 'Sable', exe: ['Sable.exe'], sub: 'indie', color: '#f59e0b' },
  { appId: '1382070', name: 'Viewfinder', exe: ['Viewfinder.exe'], sub: 'indie', color: '#38bdf8' },
  { appId: '1380040', name: 'COCOON', exe: ['COCOON.exe'], sub: 'indie', color: '#f97316' },
  { appId: '1703340', name: 'The Stanley Parable: Ultra Deluxe', exe: ['The Stanley Parable Ultra Deluxe.exe'], sub: 'indie', color: '#eab308' },
  { appId: '1687960', name: 'Trek to Yomi', exe: ['TrekToYomi-Win64-Shipping.exe'], sub: 'indie', color: '#475569' },
  { appId: '920210', name: 'LEGO Star Wars: The Skywalker Saga', exe: ['LEGOSTARWARSSKYWALKERSAGA_DX11.exe'], sub: 'action', color: '#facc15' },
  { appId: '368260', name: "Marvel's Midnight Suns", exe: ['MidnightSuns-Win64-Shipping.exe'], sub: 'rpg', color: '#f59e0b' },
  { appId: '1577120', name: 'The Quarry', exe: ['TheQuarry-Win64-Shipping.exe'], sub: 'action', color: '#b91c1c' },
];

const EXCLUDED_TITLE_RE = /\b(soundtrack|ost|artbook|art book|digital deluxe|season pass|upgrade|dlc|demo|playtest|dedicated server|sdk|tool|benchmark|wallpaper|vrchat|steamvr|ovr |3dmark|lossless scaling|rpg maker)\b/i;

const XBOX_PUBLISHERS_RE = /\b(xbox game studios|microsoft|bethesda|id software|arkane|machinegames|obsidian|playground games|turn 10|343 industries|the coalition|ninja theory|rare|mojang|compulsion games|inxile|double fine|undead labs)\b/i;

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function collectSteamSpyCorpus() {
  const tagSpecs = [
    ['Full controller support', 'controller'],
    ['Controller', 'controller'],
    ['FPS', 'fps'],
    ['Shooter', 'fps'],
    ['Racing', 'racing'],
    ['Sports', 'racing'],
    ['Metroidvania', 'platformer'],
    ['Platformer', 'platformer'],
    ['Roguelike', 'platformer'],
    ['Action Roguelike', 'platformer'],
    ['Fighting', 'fighting'],
    ["Beat 'em up", 'fighting'],
    ['Souls-like', 'soulslike'],
    ['Action RPG', 'soulslike'],
    ['Hack and Slash', 'soulslike'],
    ['JRPG', 'jrpg'],
    ['Turn-Based', 'jrpg'],
    ['Tactical RPG', 'jrpg'],
    ['Third-Person Shooter', 'action'],
    ['Open World', 'action'],
    ['Action-Adventure', 'action'],
    ['Adventure', 'action'],
    ['RPG', 'jrpg'],
    ['Indie', 'platformer'],
    ['Singleplayer', 'action'],
    ['VR Only', 'vr_exclude'],
    ['Utilities', 'util_exclude'],
    ['Software', 'util_exclude'],
  ];

  const byAppId = new Map();

  for (const [tag, bucket] of tagSpecs) {
    try {
      const data = await fetchJson(`https://steamspy.com/api.php?request=tag&tag=${encodeURIComponent(tag)}`);
      for (const item of Object.values(data)) {
        if (!item || !item.appid || !item.name) continue;
        const key = String(item.appid);
        let entry = byAppId.get(key);
        if (!entry) {
          entry = { ...item, buckets: new Set() };
          byAppId.set(key, entry);
        }
        entry.buckets.add(bucket);
      }
    } catch (err) {
      console.warn(`Tag fetch failed for ${tag}:`, err.message);
    }
  }

  // Also pull top 8,000 games from SteamSpy `all` pages 0..7
  for (const page of [0, 1, 2, 3, 4, 5, 6, 7]) {
    try {
      const data = await fetchJson(`https://steamspy.com/api.php?request=all&page=${page}`);
      for (const item of Object.values(data)) {
        if (!item || !item.appid || !item.name) continue;
        const key = String(item.appid);
        let entry = byAppId.get(key);
        if (!entry) {
          entry = { ...item, buckets: new Set() };
          byAppId.set(key, entry);
        }
      }
    } catch (err) {
      console.warn(`All page ${page} fetch failed:`, err.message);
    }
  }

  return [...byAppId.values()];
}

function pickGenreCalibration(item) {
  const b = item.buckets;
  const text = `${item.name} ${item.developer ?? ''} ${item.publisher ?? ''}`.toLowerCase();

  if (b.has('fps') || /\b(fps|shooter|sniper|wolfenstein|quake|serious sam|duke nukem|bioshock|crysis|far cry|metro|borderlands|halo|call of duty|battlefield)\b/.test(text)) {
    return { genre: 'fps', ldz: 2, rdz: 2, haptics: 95, color: '#ef4444' };
  }
  if (b.has('racing') || /\b(racing|rally|drift|moto|f1 |wrc|nascar|dirt|grid|forza|need for speed|trackmania|nba 2k|fifa|fc 2|nhl|madden|golf|tennis)\b/.test(text)) {
    return { genre: 'racing', ldz: 2, rdz: 3, haptics: 110, color: '#ec4899' };
  }
  if (b.has('fighting') || /\b(fighter|fighting|kombat|tekken|street fighter|guilty gear|blazblue|king of fighters|skullgirls|streets of rage|beat em up)\b/.test(text)) {
    return { genre: 'fighting', ldz: 3, rdz: 5, haptics: 105, color: '#e11d48' };
  }
  if (b.has('platformer') || /\b(metroidvania|platformer|roguelike|roguelite|vania|hollow|ori |sonic|mario|crash|spyro|rayman|shovel knight|dead cells|hades|isaac|spelunky)\b/.test(text)) {
    return { genre: 'platformer', ldz: 3, rdz: 4, haptics: 100, color: '#10b981' };
  }
  if (b.has('soulslike') || /\b(souls|nioh|sekiro|diablo|torchlight|titan quest|grim dawn|darksiders|bayonetta|devil may cry|ninja gaiden|monster hunter|ys |tales of|action rpg)\b/.test(text)) {
    return { genre: 'soulslike', ldz: 4, rdz: 4, haptics: 110, color: '#d97706' };
  }
  if (b.has('jrpg') || /\b(final fantasy|dragon quest|persona|shin megami|tales|trails|atelier|octopath|disgaea|tactics|turn-based|turn based|rpg|baldurs gate|divinity|pillars|pathfinder)\b/.test(text)) {
    return { genre: 'jrpg', ldz: 6, rdz: 6, haptics: 95, color: '#6366f1' };
  }
  return { genre: 'action', ldz: 4, rdz: 4, haptics: 105, color: '#3b82f6' };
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

  const currentGameCount = [...existingIds].filter((id) => !id.startsWith('template-')).length;
  console.log(`Existing games: ${currentGameCount}`);

  const added = [];
  const genreCounts = { native: 0, fps: 0, racing: 0, platformer: 0, fighting: 0, soulslike: 0, jrpg: 0, action: 0 };

  function tryAdd(entry, genreKey) {
    const norm = normalizeTitle(entry.name);
    if (!norm || norm.length < 2) return false;
    if (existingNames.has(norm)) return false;
    if (entry.steamAppId && existingAppIds.has(entry.steamAppId)) return false;

    let pid = entry.presetId;
    if (existingIds.has(pid)) {
      pid = `${pid}-${entry.steamAppId || added.length + 1}`;
      if (existingIds.has(pid)) return false;
    }

    existingIds.add(pid);
    existingNames.add(norm);
    if (entry.steamAppId) existingAppIds.add(entry.steamAppId);
    added.push({ ...entry, presetId: pid });
    genreCounts[genreKey] = (genreCounts[genreKey] || 0) + 1;
    return true;
  }

  // 1. Add curated Category A native DualSense titles
  for (const item of CURATED_NATIVE_ADDITIONS) {
    const subCfg = item.sub === 'racing'
      ? { speaker: 80, trigger: 100, dz: 2, haptics: 115 }
      : item.sub === 'rpg'
        ? { speaker: 80, trigger: 95, dz: 3, haptics: 110 }
        : item.sub === 'indie'
          ? { speaker: 85, trigger: 90, dz: 4, haptics: 105 }
          : { speaker: 85, trigger: 100, dz: 3, haptics: 115 };
    tryAdd({
      presetId: toKebabId(item.name, item.appId),
      name: item.name,
      supportTier: 'native',
      steamAppId: item.appId,
      executables: item.exe,
      lightbarColor: item.color,
      lightbarBrightnessPercent: 85,
      speakerVolumePercent: subCfg.speaker,
      quietMode: false,
      hapticsGainPercent: subCfg.haptics,
      triggerEffectIntensityPercent: subCfg.trigger,
      leftStickRadialDeadzonePercent: subCfg.dz,
      rightStickRadialDeadzonePercent: subCfg.dz,
      pollingRateMode: '1000',
      hostPersonaMode: 'dualsense'
    }, 'native');
  }

  // 2. Collect & sort SteamSpy corpus by popularity (positive reviews)
  const corpus = await collectSteamSpyCorpus();
  corpus.sort((a, b) => (b.positive || 0) - (a.positive || 0));
  console.log(`Fetched ${corpus.length} unique SteamSpy candidates.`);

  for (const item of corpus) {
    if (currentGameCount + added.length >= TARGET_TOTAL_GAMES) break;
    if (item.buckets.has('vr_exclude') || item.buckets.has('util_exclude')) continue;
    if (EXCLUDED_TITLE_RE.test(item.name)) continue;
    if ((item.positive || 0) < 150) continue;
    // Require ASCII-printable game title (avoid untranslated/mojibake entries)
    if (!/^[\x20-\x7E\u00C0-\u024F\u2013\u2014\u2018\u2019\u2122\u00AE]+$/.test(item.name)) continue;

    const appId = String(item.appid);
    const pubDev = `${item.publisher ?? ''} ${item.developer ?? ''}`;
    const isXbox = XBOX_PUBLISHERS_RE.test(pubDev);
    const cal = pickGenreCalibration(item);

    tryAdd({
      presetId: toKebabId(item.name, appId),
      name: item.name,
      supportTier: 'calibrated',
      steamAppId: appId,
      executables: [makeSafeExecutable(item.name, appId)],
      lightbarColor: cal.color,
      lightbarBrightnessPercent: 80,
      speakerVolumePercent: 0,
      quietMode: true,
      hapticsGainPercent: cal.haptics,
      triggerEffectIntensityPercent: 0,
      leftStickRadialDeadzonePercent: cal.ldz,
      rightStickRadialDeadzonePercent: cal.rdz,
      pollingRateMode: '1000',
      hostPersonaMode: isXbox ? 'xbox' : 'dualsense'
    }, cal.genre);
  }

  // 3. Insert new presets into GAME_PRESET_CATALOG
  const marker = '\n];\n\nexport const GAME_PROFILE_TEMPLATES:';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('GAME_PROFILE_TEMPLATES marker not found');

  const insertedBlock = ',\n' + added.map(formatPreset).join(',\n');
  src = src.slice(0, idx) + insertedBlock + src.slice(idx);

  // 4. Replace linear lookup helpers with O(1) Map indexes
  const oldHelpers = `export function matchGamePresetById(presetId: string | null | undefined): GamePresetDefinition | undefined {
  if (!presetId) return undefined;
  const normalized = presetId.trim();
  if (!normalized) return undefined;
  return ALL_GAME_PRESETS.find((preset) => preset.presetId === normalized);
}

export function matchGamePresetByAppId(steamAppId: string): GamePresetDefinition | undefined {
  const normalized = steamAppId.trim();
  if (!normalized) return undefined;
  return GAME_PRESET_CATALOG.find((preset) => preset.steamAppId === normalized);
}

export function matchGamePresetByExecutable(executableName: string): GamePresetDefinition | undefined {
  const normalized = executableName.trim().toLowerCase();
  if (!normalized) return undefined;
  return GAME_PRESET_CATALOG.find((preset) =>
    preset.executables.some((candidate) => candidate.toLowerCase() === normalized)
  );
}`;

  const newHelpers = `const PRESET_BY_ID_MAP = new Map<string, GamePresetDefinition>(
  ALL_GAME_PRESETS.map((preset) => [preset.presetId, preset])
);

const PRESET_BY_APP_ID_MAP = new Map<string, GamePresetDefinition>(
  GAME_PRESET_CATALOG
    .filter((preset): preset is GamePresetDefinition & { steamAppId: string } => preset.steamAppId !== null)
    .map((preset) => [preset.steamAppId, preset])
);

const PRESET_BY_EXECUTABLE_MAP = new Map<string, GamePresetDefinition>();
for (const preset of GAME_PRESET_CATALOG) {
  for (const executable of preset.executables) {
    const key = executable.toLowerCase();
    if (!PRESET_BY_EXECUTABLE_MAP.has(key)) {
      PRESET_BY_EXECUTABLE_MAP.set(key, preset);
    }
  }
}

export function matchGamePresetById(presetId: string | null | undefined): GamePresetDefinition | undefined {
  if (!presetId) return undefined;
  const normalized = presetId.trim();
  if (!normalized) return undefined;
  return PRESET_BY_ID_MAP.get(normalized);
}

export function matchGamePresetByAppId(steamAppId: string): GamePresetDefinition | undefined {
  const normalized = steamAppId.trim();
  if (!normalized) return undefined;
  return PRESET_BY_APP_ID_MAP.get(normalized);
}

export function matchGamePresetByExecutable(executableName: string): GamePresetDefinition | undefined {
  const normalized = executableName.trim().toLowerCase();
  if (!normalized) return undefined;
  return PRESET_BY_EXECUTABLE_MAP.get(normalized);
}`;

  if (src.includes(oldHelpers)) {
    src = src.replace(oldHelpers, newHelpers);
  }

  fs.writeFileSync(presetsPath, src, 'utf8');
  console.log(`Added ${added.length} new games. Total games in GAME_PRESET_CATALOG: ${currentGameCount + added.length}`);
  console.log('Added breakdown by genre:', genreCounts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
