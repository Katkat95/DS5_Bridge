import { describe, expect, it } from 'vitest';
import {
  audioReactiveHapticsSourceKey,
  normalizeAdaptiveTriggerPreviewEffect,
  normalizeAudioReactiveHapticsSource,
  normalizePercent,
  normalizePollingRateMode
} from './bridge-config-normalizers';

describe('bridge-config-normalizers', () => {
  it('clamps percentages and normalizes trigger preview effects', () => {
    expect(normalizePercent(-10)).toBe(0);
    expect(normalizePercent(42.6)).toBe(43);
    expect(normalizePercent(250)).toBe(100);
    expect(normalizePercent(Number.NaN)).toBe(0);

    expect(normalizeAdaptiveTriggerPreviewEffect({
      mode: 'weapon',
      target: 'r2',
      startPercent: 120,
      wallPercent: -5,
      forcePercent: 55.4
    })).toEqual({
      mode: 'weapon',
      target: 'r2',
      startPercent: 100,
      wallPercent: 0,
      forcePercent: 55
    });
  });

  it('normalizes polling rate modes with 1000 fallback', () => {
    expect(normalizePollingRateMode('250')).toBe('250');
    expect(normalizePollingRateMode('500')).toBe('500');
    expect(normalizePollingRateMode('1000')).toBe('1000');
  });

  it('normalizes audio-reactive haptics sources and keys', () => {
    expect(normalizeAudioReactiveHapticsSource('controller-audio')).toBe('controller-audio');
    expect(normalizeAudioReactiveHapticsSource({ kind: 'app-session', processId: 0 })).toBe('system-audio');

    const appSource = normalizeAudioReactiveHapticsSource({
      kind: 'app-session',
      processId: 1234,
      executableName: ' Game.exe ',
      processPath: 'C:\\Games\\Game.exe'
    });
    expect(appSource).toEqual({
      kind: 'app-session',
      processId: 1234,
      executableName: 'Game.exe',
      processPath: 'C:\\Games\\Game.exe'
    });
    expect(audioReactiveHapticsSourceKey(appSource)).toBe('app-path:c:\\games\\game.exe');
    expect(audioReactiveHapticsSourceKey({ kind: 'app-session', processId: 42 })).toBe('app-pid:42');
  });
});
