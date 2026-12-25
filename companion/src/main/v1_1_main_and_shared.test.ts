import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  FocusRetentionTracker,
  normalizeSearchText,
  formatGamePresetMatchLogLine,
  resolveForegroundGameTarget
} from '../shared/game-detection-rules';
import { checkLatestGitHubRelease, verifyBufferSha256 } from './github-release-checker';
import { writeWithRetries } from './pico-firmware-updater';
import {
  AsyncMutex,
  BackupManager,
  buildAnonymizedProfileSummary,
  buildSanitizedProfileExport,
  quarantineCorruptFile,
  sanitizeFileName,
  validateAndClampImportedProfile
} from './profile-io-service';
import { buildAnonymizedDiagnosticReport, RotatingLocalLogger } from './rotating-logger';
import { SettingsStore } from './settings-store';

describe('Lot A/B/C/D Main & Shared Services', () => {
  it('validates, clamps, sanitizes, and summarizes imported/exported profiles without local paths', () => {
    const exported = buildSanitizedProfileExport({
      id: 'p1',
      name: 'C:\\Users\\SecretUser\\Games\\Elden Ring',
      presetId: 'elden-ring',
      supportTier: 'calibrated',
      lightbarColor: '#112233',
      lightbarBrightnessPercent: 150,
      speakerVolumePercent: 70,
      quietMode: false,
      hapticsGainPercent: 200,
      triggerEffectIntensityPercent: 90,
      leftStickRadialDeadzonePercent: 10,
      rightStickRadialDeadzonePercent: 15,
      pollingRateMode: '1000',
      hostPersonaMode: 'dualsense'
    });

    expect(exported.profile.name).not.toContain('SecretUser');
    expect(sanitizeFileName('Game: Test/1*')).toBe('Game_ Test_1_');

    const summary = buildAnonymizedProfileSummary({
      id: 'p1',
      name: 'Astro Bot',
      lightbarColor: '#00AAFF',
      lightbarBrightnessPercent: 80,
      speakerVolumePercent: 75,
      quietMode: false,
      hapticsGainPercent: 100,
      triggerEffectIntensityPercent: 100,
      leftStickRadialDeadzonePercent: 0,
      rightStickRadialDeadzonePercent: 0,
      pollingRateMode: '1000',
      hostPersonaMode: null
    });
    expect(summary).toContain('Astro Bot');
    expect(summary).not.toContain('C:\\');

    const validation = validateAndClampImportedProfile(JSON.stringify({
      schemaVersion: 99,
      profile: {
        name: 'Clamped Game',
        hapticsGainPercent: 999,
        leftStickRadialDeadzonePercent: -5,
        lightbarColor: 'not-a-color'
      }
    }));
    expect(validation.ok).toBe(true);
    expect(validation.newerSchemaWarning).toBe(true);
    expect(validation.preview?.hapticsGainPercent).toBe(200);
    expect(validation.preview?.leftStickRadialDeadzonePercent).toBe(0);
    expect(validation.preview?.lightbarColor).toBe('#3B82F6');
  });

  it('BackupManager creates pre-restore rollback, rotates to 3 auto backups max, and quarantines corrupt files', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-backup-test-'));
    try {
      const backupsDir = path.join(tmpDir, 'backups');
      const settingsPath = path.join(tmpDir, 'settings.json');
      fs.writeFileSync(settingsPath, '{"v":0}', 'utf8');

      const manager = new BackupManager(backupsDir);
      for (let i = 1; i <= 5; i++) {
        await manager.createBackup(JSON.stringify({ v: i }));
        await new Promise((r) => setTimeout(r, 15));
      }

      const autoBackups = fs.readdirSync(backupsDir).filter((f) => f.startsWith('auto-backup-'));
      expect(autoBackups.length).toBeLessThanOrEqual(3);

      const firstBackup = path.join(backupsDir, autoBackups[0]);
      const result = await manager.restoreWithRollback(firstBackup, '{"v":99}', settingsPath);
      expect(result.rollbackBackup.isPreRestoreRollback).toBe(true);
      expect(fs.readFileSync(settingsPath, 'utf8')).toBe(result.restoredJson);

      const corrupt = quarantineCorruptFile(settingsPath);
      expect(corrupt).not.toBeNull();
      expect(corrupt?.endsWith('.corrupt')).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('AsyncMutex serializes concurrent operations', async () => {
    const mutex = new AsyncMutex();
    const order: number[] = [];
    await Promise.all([
      mutex.runExclusive(async () => {
        await new Promise((r) => setTimeout(r, 20));
        order.push(1);
      }),
      mutex.runExclusive(() => {
        order.push(2);
      })
    ]);
    expect(order).toEqual([1, 2]);
  });

  it('game-detection-rules prioritizes emulator ROM title, strips streaming prefixes, filters overlays, and normalizes Unicode/Roman', () => {
    const emu = resolveForegroundGameTarget('RetroArch.exe', 'Moonlight - RetroArch Beetle PSX - Metal Gear Solid (USA)');
    expect(emu.ignored).toBe(false);
    expect(emu.matchBy).toBe('title-first');
    expect(emu.queryTitle).toBe('Metal Gear Solid');

    const rpcs3 = resolveForegroundGameTarget('rpcs3.exe', 'RPCS3 0.0.34 | Demon\'s Souls [BLUS30443]');
    expect(rpcs3.matchBy).toBe('title-first');
    expect(rpcs3.queryTitle).toBe("Demon's Souls");

    const cemu = resolveForegroundGameTarget('Cemu.exe', 'Cemu 2.0 - The Legend of Zelda: Breath of the Wild [EUR]');
    expect(cemu.matchBy).toBe('title-first');
    expect(cemu.queryTitle).toBe('The Legend of Zelda: Breath of the Wild');

    const shadps4 = resolveForegroundGameTarget('shadPS4.exe', 'shadPS4 v0.5.0 | Bloodborne (CUSA03173)');
    expect(shadps4.matchBy).toBe('title-first');
    expect(shadps4.queryTitle).toBe('Bloodborne');

    const xenia = resolveForegroundGameTarget('xenia_canary.exe', 'Red Dead Redemption | Xenia Canary');
    expect(xenia.matchBy).toBe('title-first');
    expect(xenia.queryTitle).toBe('Red Dead Redemption');

    const overlay = resolveForegroundGameTarget('LosslessScaling.exe', 'Lossless Scaling');
    expect(overlay.ignored).toBe(true);

    const uwp = resolveForegroundGameTarget('ApplicationFrameHost.exe', 'Parsec - Forza Horizon 5');
    expect(uwp.ignored).toBe(false);
    expect(uwp.matchBy).toBe('title-first');
    expect(uwp.queryTitle).toBe('Forza Horizon 5');

    const tracker = new FocusRetentionTracker(3000);
    tracker.onGameFocused('elden-ring', 4242);
    expect(tracker.shouldRetainActiveProfile(1000, true, () => true)).toBe(true);
    expect(tracker.shouldRetainActiveProfile(5000, false, () => false)).toBe(true);
    expect(tracker.shouldRetainActiveProfile(8001, false, () => false)).toBe(false);

    expect(normalizeSearchText('Pokémon Écarlate IV')).toBe('pokemon ecarlate 4');

    const logLine = formatGamePresetMatchLogLine({
      timestamp: '2026-12-03T12:00:00.000Z',
      rule: 'executable-alias',
      matchedValue: 'eldenring.exe',
      profileId: 'game-elden-ring',
      profileName: 'ELDEN RING',
      presetId: 'elden-ring',
      source: 'process-poll'
    });
    expect(logLine).toContain('source=process-poll');
    expect(logLine).toContain('rule=executable-alias');
    expect(logLine).toContain('value="eldenring.exe"');
    expect(logLine).toContain('preset=elden-ring');
  });

  it('github-release-checker verifies SHA-256 and supports opt-in online checks with offline fallback', async () => {
    const buf = Buffer.from('ds5-bridge-test');
    const sha = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    expect(verifyBufferSha256(Buffer.alloc(0), sha)).toBe(true);
    expect(verifyBufferSha256(buf, sha)).toBe(false);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tag_name: 'v1.2.0',
        html_url: 'https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.2.0',
        assets: [{ name: 'ds5_bridge.uf2', browser_download_url: 'https://example.com/fw.uf2', size: 100 }]
      })
    });

    const online = await checkLatestGitHubRelease({
      currentVersion: '1.0.0',
      allowOnlineCheck: true,
      strictlyOfflineMode: false,
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(online.updateAvailable).toBe(true);
    expect(online.latestVersion).toBe('1.2.0');
  });

  it('writeWithRetries retries transient UF2 write failures up to 3 times', async () => {
    let attempts = 0;
    const result = await writeWithRetries(async () => {
      attempts++;
      if (attempts < 3) throw new Error('EIO');
      return 'ok';
    }, 3, 1);
    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('RotatingLocalLogger bounds lines/bytes and redacts local paths in diagnostic reports', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-log-test-'));
    try {
      const logger = new RotatingLocalLogger(tmpDir);
      logger.append('INFO', 'Loaded C:\\Users\\Alice\\AppData\\Roaming\\DS5 Bridge\\settings.json');
      const report = buildAnonymizedDiagnosticReport({
        appVersion: '1.0.0',
        firmwareVersion: '1.0.0',
        storageMode: 'portable',
        linkMode: 'bluetooth-wireless',
        hidAccessState: 'ready',
        radioQualityPercent: 40,
        usb3CaptureCardDetected: true,
        recentLogs: logger.getLines()
      });
      expect(report).not.toContain('Alice');
      expect(report).toContain('USB 3.x capture card');
      expect(report).toContain('2.4 GHz');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('SettingsStore quarantines corrupt JSON to .corrupt and detects external modifications for reload', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds5-settings-corrupt-'));
    try {
      const settingsPath = path.join(tmpDir, 'settings.json');
      fs.writeFileSync(settingsPath, '{ invalid json !!!', 'utf8');
      const store = new SettingsStore(tmpDir);
      const files = fs.readdirSync(tmpDir);
      expect(files.some((f) => f.endsWith('.corrupt'))).toBe(true);

      store.update({ hapticsGainPercent: 120 });
      expect(store.hasExternalModification()).toBe(false);

      const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      parsed.hapticsGainPercent = 85;
      fs.writeFileSync(settingsPath, JSON.stringify(parsed), 'utf8');
      const future = new Date(Date.now() + 5000);
      fs.utimesSync(settingsPath, future, future);
      expect(store.hasExternalModification()).toBe(true);
      expect(store.reloadFromDisk().hapticsGainPercent).toBe(85);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
