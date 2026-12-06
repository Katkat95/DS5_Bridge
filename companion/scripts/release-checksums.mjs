import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const RELEASE_ARTIFACT_EXTENSIONS = new Set(['.uf2', '.bin', '.exe', '.zip']);

export function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export function collectReleaseArtifacts(dir, extensions = RELEASE_ARTIFACT_EXTENSIONS) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Release artifact directory does not exist: ${dir}`);
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

export function formatSha256Manifest(entries) {
  const sorted = [...entries].sort((a, b) => a.filename.localeCompare(b.filename));
  return sorted.map((entry) => `${entry.sha256}  ${entry.filename}`).join('\n') + (sorted.length > 0 ? '\n' : '');
}

export function parseSha256Manifest(manifestText) {
  const entries = [];
  const seen = new Set();
  const lines = manifestText.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx];
    if (!rawLine.trim()) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(rawLine);
    if (!match) {
      throw new Error(`Malformed SHA-256 manifest line ${idx + 1}: ${rawLine}`);
    }
    const sha256 = match[1].toLowerCase();
    const filename = match[2].trim();
    if (!filename || filename.includes('/') || filename.includes('\\')) {
      throw new Error(`Invalid filename in SHA-256 manifest line ${idx + 1}: ${filename}`);
    }
    if (seen.has(filename)) {
      throw new Error(`Duplicate filename in SHA-256 manifest: ${filename}`);
    }
    seen.add(filename);
    entries.push({ filename, sha256 });
  }

  return entries;
}

export function generateReleaseChecksums({
  dir,
  outputPath = path.join(dir, 'SHA256SUMS.txt'),
  expectedArtifacts = []
}) {
  const artifacts = collectReleaseArtifacts(dir);
  for (const required of expectedArtifacts) {
    if (!artifacts.includes(required)) {
      throw new Error(`Missing expected release artifact: ${required}`);
    }
  }
  if (artifacts.length === 0) {
    throw new Error(`No release artifacts found in ${dir}`);
  }

  const entries = artifacts.map((filename) => ({
    filename,
    sha256: computeFileSha256(path.join(dir, filename))
  }));

  fs.writeFileSync(outputPath, formatSha256Manifest(entries), 'utf8');
  return { outputPath, entries };
}

export function verifyReleaseChecksums({
  dir,
  manifestPath = path.join(dir, 'SHA256SUMS.txt'),
  strict = true
}) {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing SHA-256 manifest: ${manifestPath}`);
  }

  const manifestText = fs.readFileSync(manifestPath, 'utf8');
  const entries = parseSha256Manifest(manifestText);
  if (entries.length === 0) {
    throw new Error(`SHA-256 manifest is empty: ${manifestPath}`);
  }

  const errors = [];
  const listedFiles = new Set();

  for (const entry of entries) {
    listedFiles.add(entry.filename);
    const fullPath = path.join(dir, entry.filename);
    if (!fs.existsSync(fullPath)) {
      errors.push(`Missing release artifact: ${entry.filename}`);
      continue;
    }
    const actualSha256 = computeFileSha256(fullPath);
    if (actualSha256 !== entry.sha256) {
      errors.push(
        `SHA-256 mismatch for ${entry.filename}: expected ${entry.sha256}, got ${actualSha256}`
      );
    }
  }

  if (strict) {
    const presentArtifacts = collectReleaseArtifacts(dir);
    for (const filename of presentArtifacts) {
      if (!listedFiles.has(filename)) {
        errors.push(`Unindexed release artifact not in manifest: ${filename}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    verifiedCount: entries.length - errors.filter((e) => e.startsWith('Missing') || e.startsWith('SHA-256 mismatch')).length,
    entries,
    errors
  };
}

function parseCliArgs(argv) {
  const command = argv[0];
  let dir = path.resolve('artifacts');
  let outputPath = null;
  let manifestPath = null;
  let expectedArtifacts = [];

  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dir' && argv[i + 1]) {
      dir = path.resolve(argv[++i]);
    } else if (arg === '--output' && argv[i + 1]) {
      outputPath = path.resolve(argv[++i]);
    } else if (arg === '--manifest' && argv[i + 1]) {
      manifestPath = path.resolve(argv[++i]);
    } else if (arg === '--require' && argv[i + 1]) {
      expectedArtifacts = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  return { command, dir, outputPath, manifestPath, expectedArtifacts };
}

function runCli() {
  const { command, dir, outputPath, manifestPath, expectedArtifacts } = parseCliArgs(process.argv.slice(2));

  if (command === 'generate') {
    const result = generateReleaseChecksums({
      dir,
      outputPath: outputPath ?? path.join(dir, 'SHA256SUMS.txt'),
      expectedArtifacts
    });
    console.log(`Generated ${result.outputPath} (${result.entries.length} artifacts):`);
    for (const entry of result.entries) {
      console.log(`  ${entry.sha256}  ${entry.filename}`);
    }
    return;
  }

  if (command === 'verify') {
    const result = verifyReleaseChecksums({
      dir,
      manifestPath: manifestPath ?? path.join(dir, 'SHA256SUMS.txt'),
      strict: true
    });
    if (!result.ok) {
      for (const err of result.errors) {
        console.error(`[FAIL] ${err}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(`[PASS] Verified ${result.verifiedCount} release artifact SHA-256 checksums.`);
    return;
  }

  console.error('Usage: node companion/scripts/release-checksums.mjs <generate|verify> --dir <artifactsDir>');
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
