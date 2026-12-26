import {
  CHORD_FUNCTION_EVENT_BASE,
  MAX_CHORD_ASSIGNMENTS,
  SHORTCUT_EVENT,
  type ShortcutEvent
} from '../shared/protocol';

export type InputShortcutEvent =
  | { kind: 'shortcut'; event: ShortcutEvent }
  | { kind: 'chord-function'; slot: number };

export function parseShortcutEvent(event: number): InputShortcutEvent | null {
  if (event >= CHORD_FUNCTION_EVENT_BASE && event < CHORD_FUNCTION_EVENT_BASE + MAX_CHORD_ASSIGNMENTS) {
    return {
      kind: 'chord-function',
      slot: event - CHORD_FUNCTION_EVENT_BASE
    };
  }
  switch (event) {
    case SHORTCUT_EVENT.CONTROLLER_VOLUME_DOWN:
    case SHORTCUT_EVENT.CONTROLLER_VOLUME_UP:
    case SHORTCUT_EVENT.SLEEP_CONTROLLER:
    case SHORTCUT_EVENT.MIC_MUTE_ON:
    case SHORTCUT_EVENT.MIC_MUTE_OFF:
      return { kind: 'shortcut', event };
    default:
      return null;
  }
}
