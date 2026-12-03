import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const companionRoot = path.resolve(scriptDir, '..');
const presetsSourcePath = path.join(companionRoot, 'src', 'shared', 'game-presets.ts');
const packageJsonPath = path.join(companionRoot, 'package.json');
const outputDir = path.join(companionRoot, 'release-assets', 'presets');

function loadPresetsModule() {
  const sourceText = fs.readFileSync(presetsSourcePath, 'utf8');
  const transpiled = ts.transpileModule(sourceText, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', transpiled.outputText);
  fn(mod.exports, mod);
  return mod.exports;
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const { GAME_PRESET_CATALOG, EMBEDDED_CATALOG_VERSION } = loadPresetsModule();

  if (!Array.isArray(GAME_PRESET_CATALOG) || GAME_PRESET_CATALOG.length === 0) {
    throw new Error('GAME_PRESET_CATALOG is empty or could not be loaded.');
  }

  const now = new Date();
  const catalogVersion = typeof EMBEDDED_CATALOG_VERSION === 'string' && EMBEDDED_CATALOG_VERSION.trim()
    ? EMBEDDED_CATALOG_VERSION.trim()
    : `${now.toISOString().slice(0, 10).replace(/-/g, '.')}-${pkg.version}`;

  fs.mkdirSync(outputDir, { recursive: true });

  const catalogPath = path.join(outputDir, 'presets-catalog.json');
  const catalogJson = JSON.stringify(GAME_PRESET_CATALOG, null, 2) + '\n';
  fs.writeFileSync(catalogPath, catalogJson, 'utf8');

  const sha256 = crypto.createHash('sha256').update(catalogJson, 'utf8').digest('hex');

  const manifest = {
    schemaVersion: 1,
    catalogVersion,
    generatedAt: now.toISOString(),
    presetCount: GAME_PRESET_CATALOG.length,
    sha256,
    catalogUrl: 'presets-catalog.json'
  };

  const privateKeyPem = process.env.PRESETS_SIGNING_PRIVATE_KEY_PEM?.trim();
  if (privateKeyPem) {
    const payload = JSON.stringify({
      schemaVersion: manifest.schemaVersion,
      catalogVersion: manifest.catalogVersion,
      generatedAt: manifest.generatedAt,
      presetCount: manifest.presetCount,
      sha256: manifest.sha256.toLowerCase(),
      catalogUrl: manifest.catalogUrl
    });
    manifest.signatureEd25519 = crypto
      .sign(null, Buffer.from(payload, 'utf8'), privateKeyPem)
      .toString('base64');
  }

  const manifestPath = path.join(outputDir, 'presets-manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`Exported ${manifest.presetCount} presets (v${manifest.catalogVersion}) to ${outputDir}`);
  console.log(`SHA-256: ${manifest.sha256}`);
}

main();
