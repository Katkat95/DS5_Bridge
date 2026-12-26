import type { BridgePresetId } from '../shared/protocol';
import type { CompanionSettings } from '../shared/types';

export const PRESET_SETTINGS: Record<Exclude<BridgePresetId, 'custom'>, Partial<CompanionSettings>> = {
  balanced: {
    selectedPresetId: 'balanced',
    hapticsEnabled: true,
    hapticsGainPercent: 100,
    feedbackBoostEnabled: false,
    classicRumbleEnabled: true,
    classicRumbleGainPercent: 100,
    speakerEnabled: true,
    speakerVolumePercent: 100,
    adaptiveTriggersEnabled: true,
    triggerEffectIntensityPercent: 100,
    lightbarEnabled: true,
    lightbarColor: '#0000ff',
    lightbarBrightnessPercent: 100,
    lightbarOverrideEnabled: false,
    muteButtonMode: 'normal',
    muteKeyboardBehavior: 'tap'
  },
  quiet: {
    selectedPresetId: 'quiet',
    hapticsEnabled: false,
    classicRumbleEnabled: false,
    speakerEnabled: false,
    adaptiveTriggersEnabled: false,
    lightbarEnabled: true,
    lightbarBrightnessPercent: 35,
    lightbarOverrideEnabled: true,
    muteButtonMode: 'quiet'
  },
  'no-speaker': {
    selectedPresetId: 'no-speaker',
    speakerEnabled: false
  },
  'no-haptics': {
    selectedPresetId: 'no-haptics',
    hapticsEnabled: false,
    classicRumbleEnabled: false
  },
  'no-triggers': {
    selectedPresetId: 'no-triggers',
    adaptiveTriggersEnabled: false,
    triggerEffectIntensityPercent: 0
  },
  'lights-off': {
    selectedPresetId: 'lights-off',
    lightbarEnabled: false,
    lightbarOverrideEnabled: true
  }
};
