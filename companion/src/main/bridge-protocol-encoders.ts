import {
  MUTE_KEYBOARD_CHORD_STARTER_FLAG,
  MUTE_KEYBOARD_HOLD_FLAG,
  MUTE_KEYBOARD_MODIFIER_MASK,
  type AudioReactiveHapticsAttack,
  type AudioReactiveHapticsBassFocus,
  type AudioReactiveHapticsMode,
  type AudioReactiveHapticsRelease,
  type AudioReactiveHapticsResponse,
  type MuteButtonMode,
  type MuteKeyboardBehavior,
  type TriggerTestMode,
  type TriggerTestTarget
} from '../shared/protocol';

export function parseHexColor(color: string): { hex: string; red: number; green: number; blue: number } {
  const hex = /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : '#0000ff';
  return {
    hex,
    red: Number.parseInt(hex.slice(1, 3), 16),
    green: Number.parseInt(hex.slice(3, 5), 16),
    blue: Number.parseInt(hex.slice(5, 7), 16)
  };
}

export function muteButtonModeValue(mode: MuteButtonMode): number {
  if (mode === 'keyboard') return 1;
  if (mode === 'quiet') return 2;
  if (mode === 'chord') return 3;
  return 0;
}

export function encodeMuteKeyboardOptions(
  modifiers: number,
  behavior: MuteKeyboardBehavior,
  chordStarterEnabled = false
): number {
  const modifierBits = Math.max(0, Math.min(MUTE_KEYBOARD_MODIFIER_MASK, Math.round(modifiers)));
  return modifierBits
    | (behavior === 'hold' ? MUTE_KEYBOARD_HOLD_FLAG : 0)
    | (chordStarterEnabled ? MUTE_KEYBOARD_CHORD_STARTER_FLAG : 0);
}

export function triggerTestModeValue(mode: TriggerTestMode): number {
  if (mode === 'weapon') return 1;
  if (mode === 'vibration') return 2;
  return 0;
}

export function triggerTestTargetValue(target: TriggerTestTarget): number {
  if (target === 'l2') return 1;
  if (target === 'r2') return 2;
  return 0;
}

export function audioReactiveHapticsModeValue(mode: AudioReactiveHapticsMode): number {
  return mode === 'replace' ? 1 : 0;
}

export function audioReactiveHapticsBassFocusValue(focus: AudioReactiveHapticsBassFocus): number {
  switch (focus) {
    case 'deep':
      return 0;
    case 'punchy':
      return 2;
    case 'wide':
      return 3;
    case 'balanced':
    default:
      return 1;
  }
}

export function audioReactiveHapticsResponseValue(response: AudioReactiveHapticsResponse): number {
  switch (response) {
    case 'subtle':
      return 0;
    case 'strong':
      return 2;
    case 'balanced':
    default:
      return 1;
  }
}

export function audioReactiveHapticsAttackValue(attack: AudioReactiveHapticsAttack): number {
  switch (attack) {
    case 'soft':
      return 0;
    case 'fast':
      return 2;
    case 'sharp':
      return 3;
    case 'balanced':
    default:
      return 1;
  }
}

export function audioReactiveHapticsReleaseValue(release: AudioReactiveHapticsRelease): number {
  switch (release) {
    case 'tight':
      return 0;
    case 'smooth':
      return 2;
    case 'long':
      return 3;
    case 'balanced':
    default:
      return 1;
  }
}
