import { describe, expect, it } from 'vitest';
import {
  IPC_FRAME_MAGIC,
  IPC_MAX_LINE_BYTES,
  IPC_SCHEMA_VERSION,
  appendBoundedIpcLines,
  validateIpcJsonLine,
} from './ipc-frame-guard';

describe('ipc-frame-guard', () => {
  it('accepts valid framed JSON-lines with matching schema version', () => {
    const line = JSON.stringify({
      magic: IPC_FRAME_MAGIC,
      schemaVersion: IPC_SCHEMA_VERSION,
      type: 'snapshot',
      sessions: [],
    });
    const res = validateIpcJsonLine(line, { requireSchemaHeader: true });
    expect(res.ok).toBe(true);
    expect(res.schemaVersion).toBe(IPC_SCHEMA_VERSION);
  });

  it('rejects unsupported schemaVersion, bad magic, malformed JSON, and oversize frames', () => {
    expect(validateIpcJsonLine(JSON.stringify({ schemaVersion: 99, type: 'snapshot' })).reason).toBe(
      'unsupported_schema'
    );
    expect(validateIpcJsonLine(JSON.stringify({ magic: 'BAD', schemaVersion: 1 })).reason).toBe(
      'invalid_header'
    );
    expect(validateIpcJsonLine('{broken').reason).toBe('invalid_json');
    expect(
      validateIpcJsonLine(JSON.stringify({ type: 'snapshot', pad: 'a'.repeat(IPC_MAX_LINE_BYTES) })).reason
    ).toBe('oversize');
  });

  it('bounds partial buffer and drops oversize lines without throwing', () => {
    const huge = 'x'.repeat(IPC_MAX_LINE_BYTES + 10) + '\n{"type":"snapshot"}\n';
    const res = appendBoundedIpcLines('', huge);
    expect(res.droppedOversize).toBe(1);
    expect(res.lines).toEqual(['{"type":"snapshot"}']);
    expect(res.nextBuffer).toBe('');
  });
});
