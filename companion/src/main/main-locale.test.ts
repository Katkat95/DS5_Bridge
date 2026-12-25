import { describe, expect, it } from 'vitest';
import { UI_LOCALE_IDS } from '../shared/ui-locale-matching';
import {
  formatTrayTooltipBatteryLine,
  getTrayLocaleLabels,
  localizeToastBody,
  resolveMainUiLocale
} from './main-locale';

const ALL_TOAST_SAMPLES = [
  'Controller connected',
  'Controller connected \u2014 battery 78% (charging)',
  'Controller connected \u2014 battery 100% (connected to power)',
  'Controller disconnected',
  'Controller battery low: 15%',
  'Controller charging',
  'Controller charging \u2014 battery 42%',
  'Controller fully charged',
  'Controller fully charged \u2014 battery 100%',
  'Controller charging stopped',
  'Controller charging stopped \u2014 battery 85%',
  'Controller battery level is not available yet',
  'Controller battery: 80% (charging)',
  'Controller mic muted',
  'Controller mic unmuted',
  'Notifications are working.',
  'Restored default controller profile',
  'Game profile active: Returnal',
  'Switched to DualSense Edge mode',
  'Hardware profile: Steam Deck Dock (Audio Off)',
  'Hardware profile: PC Windows (Speaker DSP)'
] as const;

describe('main-locale', () => {
  it('resolves explicit and system locale preferences across bundled languages', () => {
    expect(resolveMainUiLocale('fr', 'en-US')).toBe('fr');
    expect(resolveMainUiLocale('system', 'fr-FR')).toBe('fr');
    expect(resolveMainUiLocale('system', 'es-MX')).toBe('es-419');
    expect(resolveMainUiLocale('system', 'es-ES')).toBe('es-ES');
    expect(resolveMainUiLocale('system', 'pt-BR')).toBe('pt-BR');
    expect(resolveMainUiLocale('system', 'zh-CN')).toBe('zh-Hans');
    expect(resolveMainUiLocale('system', 'ja-JP')).toBe('en');
  });

  it('translates every toast body for every non-English bundled locale', () => {
    for (const locale of UI_LOCALE_IDS) {
      if (locale === 'en') {
        for (const sample of ALL_TOAST_SAMPLES) {
          expect(localizeToastBody(sample, locale, 'en-US')).toBe(sample);
        }
        continue;
      }

      for (const sample of ALL_TOAST_SAMPLES) {
        const localized = localizeToastBody(sample, locale, 'en-US');
        expect(localized, `${locale} did not translate: ${sample}`).not.toBe(sample);
        expect(localized, `${locale} leaked (charging): ${localized}`).not.toContain('(charging)');
        expect(
          localized,
          `${locale} leaked (connected to power): ${localized}`
        ).not.toContain('(connected to power)');
      }
    }
  });

  it('provides localized tray labels and tooltip battery lines for every bundled locale', () => {
    for (const locale of UI_LOCALE_IDS) {
      const labels = getTrayLocaleLabels(locale, 'en-US');
      expect(labels.openApp('DS5 Bridge')).toContain('DS5 Bridge');
      expect(labels.quit.length).toBeGreaterThan(0);

      const charging = formatTrayTooltipBatteryLine('DualSense', 55, 'charging', locale, 'en-US');
      const external = formatTrayTooltipBatteryLine('DualSense', 100, 'external-power', locale, 'en-US');
      const battery = formatTrayTooltipBatteryLine('DualSense', 70, 'battery', locale, 'en-US');
      expect(charging).toContain('55%');
      expect(external).toContain('100%');
      expect(battery).toBe('DualSense \u2014 70%');

      if (locale !== 'en') {
        expect(charging).not.toContain('(charging)');
        expect(external).not.toContain('(connected to power)');
      }
    }
  });
});
