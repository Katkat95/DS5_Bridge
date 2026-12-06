import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  V1_2_0_BINARY_BUDGETS,
  evaluateBinaryBudget,
  verifyBuildDirectory
} from '../../scripts/check-binary-budgets.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function makeMapText({
  flashBytes = 614_400,
  dataBytes = 327_680,
  bssBytes = 65_536,
  includeUninitializedData = true
}: {
  flashBytes?: number;
  dataBytes?: number;
  bssBytes?: number;
  includeUninitializedData?: boolean;
} = {}): string {
  const flashEndHex = (0x10000000 + flashBytes).toString(16);
  const dataHex = dataBytes.toString(16);
  const bssHex = bssBytes.toString(16);
  return [
    `                0x${flashEndHex}                PROVIDE (__flash_binary_end = .)`,
    `.data           0x20000000     0x${dataHex}`,
    `.bss            0x20050000     0x${bssHex}`,
    includeUninitializedData ? '.uninitialized_data 0x20060000 0x100' : ''
  ].filter(Boolean).join('\n');
}

function makeStaticMemoryReport({
  dataBytes = 327_680,
  bssBytes = 65_536,
  largestSymbolName = 'g_opus_state',
  largestSymbolBytes = 16_384
}: {
  dataBytes?: number;
  bssBytes?: number;
  largestSymbolName?: string;
  largestSymbolBytes?: number;
} = {}): string {
  const total = dataBytes + bssBytes;
  return [
    `data_bytes=${dataBytes}`,
    `bss_bytes=${bssBytes}`,
    `total_static_ram_bytes=${total}`,
    `max_static_ram_bytes=${V1_2_0_BINARY_BUDGETS.maxStaticRamBytes}`,
    `largest_symbol=${largestSymbolName} (${largestSymbolBytes} B)`,
    'g_noinit_crumb_addr=537264128'
  ].join('\n');
}

describe('v1.2.0 binary budget CI gate (task 193 / 010 + 040)', () => {
  it('passes nominal Pico 2 W (4 MB) and Waveshare (16 MB) builds', () => {
    const picoResult = evaluateBinaryBudget({
      targetId: 'pico2w-4mb',
      binBytes: 614_400,
      mapText: makeMapText({ flashBytes: 614_400 }),
      staticMemoryReportText: makeStaticMemoryReport()
    });
    expect(picoResult.ok).toBe(true);
    expect(picoResult.errors).toEqual([]);
    expect(picoResult.flash.headroomBytes).toBe(2_031_616 - 614_400);

    const waveshareResult = evaluateBinaryBudget({
      targetId: 'waveshare-16mb',
      binBytes: 614_400,
      mapText: makeMapText({ flashBytes: 614_400 }),
      staticMemoryReportText: makeStaticMemoryReport()
    });
    expect(waveshareResult.ok).toBe(true);
    expect(waveshareResult.errors).toEqual([]);
  });

  it('passes at the exact Flash headroom and SRAM/symbol boundaries', () => {
    const exactMaxFlash =
      V1_2_0_BINARY_BUDGETS.targets['pico2w-4mb'].slotBytes - V1_2_0_BINARY_BUDGETS.flashSlotMinHeadroomBytes;
    const exactData = 400_000;
    const exactBss = V1_2_0_BINARY_BUDGETS.maxStaticRamBytes - exactData;

    const result = evaluateBinaryBudget({
      targetId: 'pico2w-4mb',
      binBytes: exactMaxFlash,
      mapText: makeMapText({ flashBytes: exactMaxFlash, dataBytes: exactData, bssBytes: exactBss }),
      staticMemoryReportText: makeStaticMemoryReport({
        dataBytes: exactData,
        bssBytes: exactBss,
        largestSymbolBytes: V1_2_0_BINARY_BUDGETS.maxSingleStaticSymbolBytes
      })
    });

    expect(result.ok).toBe(true);
    expect(result.flash.headroomBytes).toBe(V1_2_0_BINARY_BUDGETS.flashSlotMinHeadroomBytes);
    expect(result.sram.totalBytes).toBe(V1_2_0_BINARY_BUDGETS.maxStaticRamBytes);
  });

  it('fails when Flash slot headroom, slot size, SRAM, symbol ceiling, or .uninitialized_data fails', () => {
    const slotBytes = V1_2_0_BINARY_BUDGETS.targets['pico2w-4mb'].slotBytes;
    const maxAllowedFlash = slotBytes - V1_2_0_BINARY_BUDGETS.flashSlotMinHeadroomBytes;

    const headroomDeficit = evaluateBinaryBudget({
      targetId: 'pico2w-4mb',
      binBytes: maxAllowedFlash + 1,
      mapText: makeMapText({ flashBytes: maxAllowedFlash + 1 }),
      staticMemoryReportText: makeStaticMemoryReport()
    });
    expect(headroomDeficit.ok).toBe(false);
    expect(headroomDeficit.errors[0]).toContain('Flash slot headroom deficit');

    const slotOverflow = evaluateBinaryBudget({
      targetId: 'pico2w-4mb',
      binBytes: slotBytes + 4,
      mapText: makeMapText({ flashBytes: slotBytes + 4 }),
      staticMemoryReportText: makeStaticMemoryReport()
    });
    expect(slotOverflow.ok).toBe(false);
    expect(slotOverflow.errors[0]).toContain('Flash slot overflow');

    const sramAndSymbolExceeded = evaluateBinaryBudget({
      targetId: 'pico2w-4mb',
      binBytes: 600_000,
      mapText: makeMapText({
        flashBytes: 600_000,
        dataBytes: 400_000,
        bssBytes: 62_849,
        includeUninitializedData: false
      }),
      staticMemoryReportText: makeStaticMemoryReport({
        dataBytes: 400_000,
        bssBytes: 62_849,
        largestSymbolName: 'g_huge_ring',
        largestSymbolBytes: V1_2_0_BINARY_BUDGETS.maxSingleStaticSymbolBytes + 1
      })
    });
    expect(sramAndSymbolExceeded.ok).toBe(false);
    expect(sramAndSymbolExceeded.errors).toEqual([
      expect.stringContaining('Static SRAM budget exceeded'),
      expect.stringContaining('Missing .uninitialized_data'),
      expect.stringContaining('Largest static symbol g_huge_ring')
    ]);
  });

  it('verifies a firmware build directory and is wired into build.yml and release.yml', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-budget-gate-'));
    try {
      fs.writeFileSync(path.join(tempDir, 'ds5-bridge.bin'), Buffer.alloc(600_000));
      fs.writeFileSync(path.join(tempDir, 'ds5-bridge.elf.map'), makeMapText({ flashBytes: 600_000 }));
      fs.writeFileSync(path.join(tempDir, 'ds5-bridge.elf.map.static_memory.txt'), makeStaticMemoryReport());

      const result = verifyBuildDirectory({ buildDir: tempDir, targetId: 'pico2w-4mb' });
      expect(result.ok).toBe(true);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }

    const buildWorkflow = fs.readFileSync(path.join(repoRoot, '.github', 'workflows', 'build.yml'), 'utf8');
    const releaseWorkflow = fs.readFileSync(path.join(repoRoot, '.github', 'workflows', 'release.yml'), 'utf8');
    expect(buildWorkflow).toContain('node companion/scripts/check-binary-budgets.mjs');
    expect(releaseWorkflow).toContain('node companion/scripts/check-binary-budgets.mjs');
  });
});
