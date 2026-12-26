import type { ChordFunction } from '../shared/protocol';

export const VIRTUAL_KEY_CODES: Record<string, number> = {
  BACKSPACE: 0x08,
  TAB: 0x09,
  ENTER: 0x0d,
  RETURN: 0x0d,
  SHIFT: 0x10,
  CTRL: 0x11,
  CONTROL: 0x11,
  ALT: 0x12,
  PAUSE: 0x13,
  CAPSLOCK: 0x14,
  ESC: 0x1b,
  ESCAPE: 0x1b,
  SPACE: 0x20,
  PAGEUP: 0x21,
  PAGEDOWN: 0x22,
  END: 0x23,
  HOME: 0x24,
  LEFT: 0x25,
  UP: 0x26,
  RIGHT: 0x27,
  DOWN: 0x28,
  PRINTSCREEN: 0x2c,
  PRTSC: 0x2c,
  PRTSCN: 0x2c,
  SNAPSHOT: 0x2c,
  INSERT: 0x2d,
  DELETE: 0x2e,
  WIN: 0x5b,
  WINDOWS: 0x5b,
  META: 0x5b,
  COMMAND: 0x5b,
  MENU: 0x5d,
  NUMLOCK: 0x90,
  SCROLLLOCK: 0x91,
  PLAYPAUSE: 0xb3,
  MEDIAPLAYPAUSE: 0xb3,
  NEXTTRACK: 0xb0,
  MEDIANEXTTRACK: 0xb0,
  PREVIOUSTRACK: 0xb1,
  MEDIAPREVIOUSTRACK: 0xb1,
  VOLUMEMUTE: 0xad,
  VOLUMEUP: 0xaf,
  VOLUMEDOWN: 0xae
};

for (let index = 0; index < 26; index += 1) {
  VIRTUAL_KEY_CODES[String.fromCharCode(65 + index)] = 0x41 + index;
}
for (let index = 0; index <= 9; index += 1) {
  VIRTUAL_KEY_CODES[String(index)] = 0x30 + index;
  VIRTUAL_KEY_CODES[`NUMPAD${index}`] = 0x60 + index;
}
for (let index = 1; index <= 24; index += 1) {
  VIRTUAL_KEY_CODES[`F${index}`] = 0x6f + index;
}

export const MEDIA_ACTION_KEY_CODES: Record<Extract<ChordFunction, { type: 'media' }>['action'], number> = {
  'play-pause': 0xb3,
  'next-track': 0xb0,
  'previous-track': 0xb1,
  mute: 0xad,
  'volume-up': 0xaf,
  'volume-down': 0xae
};

export function normalizeVirtualKeyName(key: string): string {
  return key.trim().replace(/\s+/g, '').replace(/-/g, '').toUpperCase();
}

export function virtualKeyCodeFor(key: string): number | null {
  const normalized = normalizeVirtualKeyName(key);
  return VIRTUAL_KEY_CODES[normalized] ?? null;
}
