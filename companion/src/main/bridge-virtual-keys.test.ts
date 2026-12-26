import { describe, expect, it } from 'vitest';
import {
  MEDIA_ACTION_KEY_CODES,
  normalizeVirtualKeyName,
  virtualKeyCodeFor
} from './bridge-virtual-keys';

describe('bridge-virtual-keys', () => {
  it('normalizes key names and resolves virtual key codes', () => {
    expect(normalizeVirtualKeyName(' Page-Down ')).toBe('PAGEDOWN');
    expect(virtualKeyCodeFor('a')).toBe(0x41);
    expect(virtualKeyCodeFor('f12')).toBe(0x7b);
    expect(virtualKeyCodeFor('numpad 5')).toBe(0x65);
    expect(virtualKeyCodeFor('ctrl')).toBe(0x11);
    expect(virtualKeyCodeFor('not-a-key')).toBeNull();
  });

  it('maps media actions to expected virtual key codes', () => {
    expect(MEDIA_ACTION_KEY_CODES['play-pause']).toBe(0xb3);
    expect(MEDIA_ACTION_KEY_CODES.mute).toBe(0xad);
    expect(MEDIA_ACTION_KEY_CODES['volume-up']).toBe(0xaf);
  });
});
