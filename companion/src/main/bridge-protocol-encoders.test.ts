import { describe, expect, it } from 'vitest';
import {
  MUTE_KEYBOARD_CHORD_STARTER_FLAG,
  MUTE_KEYBOARD_HOLD_FLAG,
  MUTE_KEYBOARD_MODIFIER_MASK
} from '../shared/protocol';
import {
  audioReactiveHapticsAttackValue,
  audioReactiveHapticsBassFocusValue,
  audioReactiveHapticsModeValue,
  audioReactiveHapticsReleaseValue,
  audioReactiveHapticsResponseValue,
  encodeMuteKeyboardOptions,
  muteButtonModeValue,
  parseHexColor,
  triggerTestModeValue,
  triggerTestTargetValue
} from './bridge-protocol-encoders';

describe('bridge-protocol-encoders', () => {
  it('parses valid hex colors and falls back to #0000ff', () => {
    expect(parseHexColor('#FF8010')).toEqual({ hex: '#ff8010', red: 255, green: 128, blue: 16 });
    expect(parseHexColor('invalid')).toEqual({ hex: '#0000ff', red: 0, green: 0, blue: 255 });
  });

  it('encodes mute button modes and keyboard option flags', () => {
    expect(muteButtonModeValue('default')).toBe(0);
    expect(muteButtonModeValue('keyboard')).toBe(1);
    expect(muteButtonModeValue('quiet')).toBe(2);
    expect(muteButtonModeValue('chord')).toBe(3);

    expect(encodeMuteKeyboardOptions(3, 'tap', false)).toBe(3);
    expect(encodeMuteKeyboardOptions(999, 'hold', true)).toBe(
      MUTE_KEYBOARD_MODIFIER_MASK | MUTE_KEYBOARD_HOLD_FLAG | MUTE_KEYBOARD_CHORD_STARTER_FLAG
    );
  });

  it('encodes trigger test and audio-reactive haptics enums', () => {
    expect(triggerTestModeValue('feedback')).toBe(0);
    expect(triggerTestModeValue('weapon')).toBe(1);
    expect(triggerTestModeValue('vibration')).toBe(2);
    expect(triggerTestTargetValue('both')).toBe(0);
    expect(triggerTestTargetValue('l2')).toBe(1);
    expect(triggerTestTargetValue('r2')).toBe(2);

    expect(audioReactiveHapticsModeValue('mix')).toBe(0);
    expect(audioReactiveHapticsModeValue('replace')).toBe(1);
    expect(audioReactiveHapticsBassFocusValue('deep')).toBe(0);
    expect(audioReactiveHapticsBassFocusValue('balanced')).toBe(1);
    expect(audioReactiveHapticsBassFocusValue('punchy')).toBe(2);
    expect(audioReactiveHapticsBassFocusValue('wide')).toBe(3);
    expect(audioReactiveHapticsResponseValue('subtle')).toBe(0);
    expect(audioReactiveHapticsResponseValue('balanced')).toBe(1);
    expect(audioReactiveHapticsResponseValue('strong')).toBe(2);
    expect(audioReactiveHapticsAttackValue('soft')).toBe(0);
    expect(audioReactiveHapticsAttackValue('balanced')).toBe(1);
    expect(audioReactiveHapticsAttackValue('fast')).toBe(2);
    expect(audioReactiveHapticsAttackValue('sharp')).toBe(3);
    expect(audioReactiveHapticsReleaseValue('tight')).toBe(0);
    expect(audioReactiveHapticsReleaseValue('balanced')).toBe(1);
    expect(audioReactiveHapticsReleaseValue('smooth')).toBe(2);
    expect(audioReactiveHapticsReleaseValue('long')).toBe(3);
  });
});
