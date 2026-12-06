import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const V1_2_0_BINARY_BUDGETS = {
  flashSlotMinHeadroomBytes: 262144, // 256 KiB reserved headroom per A/B slot (Chantier 010)
  maxStaticRamBytes: 462848, // 452 KiB static .data + .bss ceiling (Chantier 040)
  maxSingleStaticSymbolBytes: 32768, // 32 KiB per-symbol static ceiling (Chantier 040)
  targets: {
    'pico2w-4mb': {
      label: 'Pico 2 W (4 MB QSPI)',
      slotBytes: 2031616 // 0x001F0000 (1984 KiB)
    },
    'waveshare-16mb': {
      label: 'Waveshare RP2350B-Plus-W (16 MB QSPI)',
      slotBytes: 8323072 // 0x007F0000 (8128 KiB)
    }
  }
};

export function parseMapFlashAndSram(mapText) {
  let flashEndBytes = null;
  const flashEndMatch = /0x([0-9a-fA-F]+)[ \t]+PROVIDE[ \t]+\(__flash_binary_end = \.\)/.exec(mapText);
  if (flashEndMatch) {
    const flashEndAddr = Number.parseInt(flashEndMatch[1], 16);
    if (Number.isFinite(flashEndAddr) && flashEndAddr >= 0x10000000) {
      flashEndBytes = flashEndAddr - 0x10000000;
    }
  }

  const dataMatch = /(?:^|\r?\n)\.data[ \t]+0x([0-9a-fA-F]+)[ \t]+0x([0-9a-fA-F]+)/.exec(mapText);
  const bssMatch = /(?:^|\r?\n)\.bss[ \t]+0x([0-9a-fA-F]+)[ \t]+0x([0-9a-fA-F]+)/.exec(mapText);
  const dataBytes = dataMatch ? Number.parseInt(dataMatch[2], 16) : null;
  const bssBytes = bssMatch ? Number.parseInt(bssMatch[2], 16) : null;
  const hasUninitializedData = /\.uninitialized_data/.test(mapText);

  return {
    flashEndBytes,
    dataBytes,
    bssBytes,
    totalStaticRamBytes: dataBytes !== null && bssBytes !== null ? dataBytes + bssBytes : null,
    hasUninitializedData
  };
}

export function parseStaticMemoryReport(reportText) {
  const values = new Map();
  for (const line of reportText.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    values.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
  }

  const toInt = (key) => {
    const raw = values.get(key);
    if (raw === undefined) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  let largestSymbolBytes = null;
  let largestSymbolName = null;
  const largestRaw = values.get('largest_symbol');
  if (largestRaw) {
    const match = /^(.+?)\s+\((\d+)\s+B\)$/.exec(largestRaw);
    if (match) {
      largestSymbolName = match[1];
      largestSymbolBytes = Number.parseInt(match[2], 10);
    }
  }

  return {
    dataBytes: toInt('data_bytes'),
    bssBytes: toInt('bss_bytes'),
    totalStaticRamBytes: toInt('total_static_ram_bytes'),
    maxStaticRamBytes: toInt('max_static_ram_bytes'),
    largestSymbolName,
    largestSymbolBytes
  };
}

export function evaluateBinaryBudget({
  targetId,
  binBytes,
  mapText = null,
  staticMemoryReportText = null,
  thresholds = V1_2_0_BINARY_BUDGETS
}) {
  const target = thresholds.targets[targetId];
  if (!target) {
    throw new Error(`Unknown binary budget target: ${targetId}`);
  }
  if (!Number.isFinite(binBytes) || binBytes < 0) {
    throw new Error(`Invalid binary size for ${targetId}: ${binBytes}`);
  }

  const errors = [];
  const mapParsed = typeof mapText === 'string' ? parseMapFlashAndSram(mapText) : null;
  const reportParsed = typeof staticMemoryReportText === 'string'
    ? parseStaticMemoryReport(staticMemoryReportText)
    : null;

  // Chantier 010: Flash A/B slot size + reserved headroom
  const usedFlashBytes = Math.max(binBytes, mapParsed?.flashEndBytes ?? 0);
  const maxAllowedFlashBytes = target.slotBytes - thresholds.flashSlotMinHeadroomBytes;
  const headroomBytes = target.slotBytes - usedFlashBytes;

  if (usedFlashBytes > target.slotBytes) {
    errors.push(
      `Flash slot overflow: ${usedFlashBytes} B exceeds slot ${target.slotBytes} B by ${usedFlashBytes - target.slotBytes} B`
    );
  } else if (usedFlashBytes > maxAllowedFlashBytes) {
    errors.push(
      `Flash slot headroom deficit: ${usedFlashBytes} B leaves ${headroomBytes} B < required ${thresholds.flashSlotMinHeadroomBytes} B (max allowed ${maxAllowedFlashBytes} B)`
    );
  }

  // Chantier 040: Static SRAM (.data + .bss), .uninitialized_data, and max single symbol
  const dataBytes = reportParsed?.dataBytes ?? mapParsed?.dataBytes ?? null;
  const bssBytes = reportParsed?.bssBytes ?? mapParsed?.bssBytes ?? null;
  const totalStaticRamBytes = reportParsed?.totalStaticRamBytes ?? mapParsed?.totalStaticRamBytes ?? null;
  const largestSymbolBytes = reportParsed?.largestSymbolBytes ?? null;

  if (totalStaticRamBytes === null) {
    errors.push('Missing static RAM (.data + .bss) measurement from .map or .static_memory.txt');
  } else if (totalStaticRamBytes > thresholds.maxStaticRamBytes) {
    errors.push(
      `Static SRAM budget exceeded: ${totalStaticRamBytes} B > ${thresholds.maxStaticRamBytes} B (data=${dataBytes} B, bss=${bssBytes} B)`
    );
  }

  if (mapParsed && !mapParsed.hasUninitializedData) {
    errors.push('Missing .uninitialized_data section in linker .map');
  }

  if (largestSymbolBytes !== null && largestSymbolBytes > thresholds.maxSingleStaticSymbolBytes) {
    errors.push(
      `Largest static symbol ${reportParsed?.largestSymbolName ?? '<unknown>'} (${largestSymbolBytes} B) exceeds ${thresholds.maxSingleStaticSymbolBytes} B`
    );
  }

  return {
    ok: errors.length === 0,
    targetId,
    label: target.label,
    flash: {
      usedBytes: usedFlashBytes,
      binBytes,
      mapFlashEndBytes: mapParsed?.flashEndBytes ?? null,
      slotBytes: target.slotBytes,
      headroomBytes,
      minHeadroomBytes: thresholds.flashSlotMinHeadroomBytes,
      maxAllowedBytes: maxAllowedFlashBytes
    },
    sram: {
      totalBytes: totalStaticRamBytes,
      maxBytes: thresholds.maxStaticRamBytes,
      dataBytes,
      bssBytes,
      largestSymbolBytes,
      maxSingleSymbolBytes: thresholds.maxSingleStaticSymbolBytes
    },
    errors
  };
}

export function verifyBuildDirectory({ buildDir, targetId, thresholds = V1_2_0_BINARY_BUDGETS }) {
  const binPath = path.join(buildDir, 'ds5-bridge.bin');
  const mapPath = path.join(buildDir, 'ds5-bridge.elf.map');
  const staticReportPath = path.join(buildDir, 'ds5-bridge.elf.map.static_memory.txt');

  if (!fs.existsSync(binPath)) {
    throw new Error(`Missing firmware binary: ${binPath}`);
  }
  if (!fs.existsSync(mapPath)) {
    throw new Error(`Missing firmware linker map: ${mapPath}`);
  }

  const binBytes = fs.statSync(binPath).size;
  const mapText = fs.readFileSync(mapPath, 'utf8');
  const staticMemoryReportText = fs.existsSync(staticReportPath)
    ? fs.readFileSync(staticReportPath, 'utf8')
    : null;

  return evaluateBinaryBudget({
    targetId,
    binBytes,
    mapText,
    staticMemoryReportText,
    thresholds
  });
}

function parseCliArgs(argv) {
  const checks = [];
  let pendingTarget = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target' && argv[i + 1]) {
      pendingTarget = argv[++i];
    } else if (arg === '--build-dir' && argv[i + 1]) {
      const buildDir = argv[++i];
      checks.push({
        targetId: pendingTarget ?? 'pico2w-4mb',
        buildDir
      });
      pendingTarget = null;
    }
  }
  if (checks.length === 0) {
    checks.push(
      { targetId: 'pico2w-4mb', buildDir: path.resolve('build/companion') },
      { targetId: 'waveshare-16mb', buildDir: path.resolve('build/waveshare') }
    );
  }
  return checks;
}

function runCli() {
  const checks = parseCliArgs(process.argv.slice(2));
  let allPassed = true;

  for (const check of checks) {
    const result = verifyBuildDirectory(check);
    const status = result.ok ? 'PASS' : 'FAIL';
    console.log(
      `[${status}] ${result.label}: Flash ${result.flash.usedBytes}/${result.flash.maxAllowedBytes} B `
      + `(slot ${result.flash.slotBytes} B, headroom ${result.flash.headroomBytes} B >= ${result.flash.minHeadroomBytes} B), `
      + `SRAM ${result.sram.totalBytes}/${result.sram.maxBytes} B`
    );
    if (!result.ok) {
      allPassed = false;
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
    }
  }

  if (!allPassed) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
