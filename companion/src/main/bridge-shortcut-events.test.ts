import { describe, expect, it } from 'vitest';
import { CHORD_FUNCTION_EVENT_BASE, SHORTCUT_EVENT } from '../shared/protocol';
import { parseShortcutEvent } from './bridge-shortcut-events';

describe('bridge-shortcut-events', () => {
  it('parses chord function slots and known shortcut events', () => {
    expect(parseShortcutEvent(CHORD_FUNCTION_EVENT_BASE + 2)).toEqual({
      kind: 'chord-function',
      slot: 2
    });
    expect(parseShortcutEvent(SHORTCUT_EVENT.CONTROLLER_VOLUME_UP)).toEqual({
      kind: 'shortcut',
      event: SHORTCUT_EVENT.CONTROLLER_VOLUME_UP
    });
    expect(parseShortcutEvent(SHORTCUT_EVENT.SLEEP_CONTROLLER)).toEqual({
      kind: 'shortcut',
      event: SHORTCUT_EVENT.SLEEP_CONTROLLER
    });
    expect(parseShortcutEvent(0xff)).toBeNull();
  });
});
