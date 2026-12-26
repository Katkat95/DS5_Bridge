import { describe, expect, it } from 'vitest';
import { PRESET_SETTINGS } from './bridge-presets';

describe('bridge-presets', () => {
  it('defines all expected non-custom presets', () => {
    expect(Object.keys(PRESET_SETTINGS).sort()).toEqual([
      'balanced',
      'lights-off',
      'no-haptics',
      'no-speaker',
      'no-triggers',
      'quiet'
    ]);
    expect(PRESET_SETTINGS.balanced.selectedPresetId).toBe('balanced');
    expect(PRESET_SETTINGS.quiet.muteButtonMode).toBe('quiet');
    expect(PRESET_SETTINGS['no-speaker'].speakerEnabled).toBe(false);
    expect(PRESET_SETTINGS['no-haptics'].hapticsEnabled).toBe(false);
    expect(PRESET_SETTINGS['no-triggers'].adaptiveTriggersEnabled).toBe(false);
    expect(PRESET_SETTINGS['lights-off'].lightbarEnabled).toBe(false);
  });
});
