import { describe, expect, it } from 'vitest';
import { AUDIO_DEBUG_EVENT } from '../shared/protocol';
import {
  formatAudioDebugEvent,
  formatBtDebugEvent,
  formatHidDebugEvent,
  formatMicDebugEvent,
  formatUsbDebugEvent,
  hexByte,
  hexBytes,
  limitedByte,
  scaled100Us
} from './bridge-debug-formatters';

describe('bridge-debug-formatters', () => {
  it('formats byte and microsecond helpers', () => {
    expect(limitedByte(255)).toBe('255+');
    expect(limitedByte(12)).toBe('12');
    expect(hexByte(10)).toBe('0x0a');
    expect(hexBytes([0, 15, 255])).toBe('0x00 0x0f 0xff');
    expect(scaled100Us(255)).toBe('25500+us');
    expect(scaled100Us(12)).toBe('1200us');
  });

  it('formats MIC, USB, HID, BT, and Audio debug events', () => {
    expect(formatMicDebugEvent('#1', [0, 2, 5, 0, 0])).toContain('MIC decode-fail code=2 dropped=5');
    expect(formatUsbDebugEvent('#2', [1, 3, 1, 1, 0])).toContain('AUDIO_SET_INTERFACE itf=3 alt=1');
    expect(formatHidDebugEvent('#3', [1, 0x31, 3, 64, 0])).toContain('GET_REPORT report=0x31');
    expect(formatBtDebugEvent('#4', [1, 10, 20, 2, 4])).toContain('AUDIO_LATE age=1000us gap=2000us');
    expect(formatAudioDebugEvent({
      sequence: 7,
      timeUs: 1234,
      eventCode: AUDIO_DEBUG_EVENT.CPU_LOAD,
      args: [42, 30, 12, 5, 10]
    })).toContain('[CPU] core1Busy=42% core1Speaker=30% core1Mic=12%');
  });
});
