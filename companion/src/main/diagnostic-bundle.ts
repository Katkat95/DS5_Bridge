import zlib from 'node:zlib';
import type { BridgeSnapshot } from '../shared/types';
import { writeFileAtomicSync } from './atomic-file-writer';
import {
  anonymizeDiagnosticText,
  anonymizeDiagnosticValue,
  type DiagnosticAnonymizeOptions
} from './diagnostic-anonymizer';

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
}

export interface DiagnosticBundleInput {
  appVersion: string;
  platform?: string;
  arch?: string;
  generatedAtIso?: string;
  snapshot: BridgeSnapshot | null;
  recentLogs: readonly string[];
  extraLogFiles?: ReadonlyArray<{ name: string; content: string }>;
}

export interface DiagnosticBundleWriteResult {
  outputPath: string;
  bytesWritten: number;
  entries: string[];
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let bit = 0; bit < 8; bit += 1) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standard PKZIP archive in memory using Node's built-in `zlib.deflateRawSync`.
 */
export function buildZipArchive(entries: readonly ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawData = typeof entry.content === 'string'
      ? Buffer.from(entry.content, 'utf8')
      : Buffer.from(entry.content);
    const compressed = zlib.deflateRawSync(rawData);
    const crc = crc32(rawData);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // Compression method: deflate
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0, 12); // Mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBytes, compressed);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(8, 10); // Compression method: deflate
    centralHeader.writeUInt16LE(0, 12); // Mod time
    centralHeader.writeUInt16LE(0, 14); // Mod date
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra field length
    centralHeader.writeUInt16LE(0, 32); // File comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + compressed.length;
  }

  const centralDirBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localParts, centralDirBuffer, eocd]);
}

export function buildDiagnosticBundleEntries(
  input: DiagnosticBundleInput,
  anonymizeOptions: DiagnosticAnonymizeOptions = {}
): ZipEntryInput[] {
  const snapshot = input.snapshot;
  const diag = snapshot?.diagnostics;
  const extraIds: string[] = [...(anonymizeOptions.extraIdentifiers ?? [])];
  const selectedBridgeId =
    snapshot?.settings.selectedBridgeUniqueId ??
    diag?.deviceIdentity?.bridgeId ??
    null;
  if (selectedBridgeId) {
    extraIds.push(selectedBridgeId);
  }
  const effectiveOptions: DiagnosticAnonymizeOptions = {
    ...anonymizeOptions,
    extraIdentifiers: extraIds
  };

  const manifest = anonymizeDiagnosticValue({
    bundleFormatVersion: 1,
    generatedAtIso: input.generatedAtIso ?? new Date().toISOString(),
    appVersion: input.appVersion,
    platform: input.platform ?? process.platform,
    arch: input.arch ?? process.arch
  }, effectiveOptions);

  const firmwareState = anonymizeDiagnosticValue({
    connectionState: snapshot?.state ?? 'unknown',
    transportMode: snapshot?.status?.hostPersonaMode ?? snapshot?.settings.hostPersonaMode ?? 'unknown',
    firmwareVersion: snapshot?.status?.firmwareVersion ?? null,
    controller: snapshot?.status
      ? {
          connected: snapshot.status.controllerConnected,
          type: snapshot.status.controllerType,
          batteryPercent: snapshot.status.batteryPercent
        }
      : null,
    resetEvidence: diag?.resetEvidence ?? null,
    radioTelemetry: diag?.radioTelemetry ?? null,
    lastError: diag?.lastError ?? null,
    lastAck: diag?.lastAck ?? null
  }, effectiveOptions);

  const ipcAndAudioCounters = anonymizeDiagnosticValue({
    ipcHealth: diag?.ipcHealth ?? null,
    audioSession: diag?.audioStatus ?? null,
    audioDebugStats: diag?.audioDebugStats ?? null,
    audioDebugDroppedCount: diag?.audioDebugDroppedCount ?? 0,
    protocolCompatibility: diag?.protocolCompatibility ?? null,
    protocolVersion: diag?.protocolVersion ?? null,
    firmwareCapabilities: snapshot?.status?.firmwareFlags ?? null
  }, effectiveOptions);

  const safeLogs = input.recentLogs
    .map((line) => anonymizeDiagnosticText(line, effectiveOptions))
    .join('\n');

  const entries: ZipEntryInput[] = [
    { name: 'manifest.json', content: `${JSON.stringify(manifest, null, 2)}\n` },
    { name: 'firmware-state.json', content: `${JSON.stringify(firmwareState, null, 2)}\n` },
    { name: 'ipc-audio-counters.json', content: `${JSON.stringify(ipcAndAudioCounters, null, 2)}\n` },
    { name: 'logs/companion.log', content: safeLogs ? `${safeLogs}\n` : '' }
  ];

  if (input.extraLogFiles) {
    for (const file of input.extraLogFiles) {
      const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
      entries.push({
        name: `logs/${safeName}`,
        content: anonymizeDiagnosticText(file.content, effectiveOptions)
      });
    }
  }

  return entries;
}

export function generateDiagnosticBundleZip(
  input: DiagnosticBundleInput,
  anonymizeOptions: DiagnosticAnonymizeOptions = {}
): Buffer {
  const entries = buildDiagnosticBundleEntries(input, anonymizeOptions);
  return buildZipArchive(entries);
}

export function writeDiagnosticBundleZipSync(
  outputPath: string,
  input: DiagnosticBundleInput,
  anonymizeOptions: DiagnosticAnonymizeOptions = {}
): DiagnosticBundleWriteResult {
  const entries = buildDiagnosticBundleEntries(input, anonymizeOptions);
  const zipBuffer = buildZipArchive(entries);
  writeFileAtomicSync(outputPath, zipBuffer);
  return {
    outputPath,
    bytesWritten: zipBuffer.byteLength,
    entries: entries.map((e) => e.name)
  };
}
