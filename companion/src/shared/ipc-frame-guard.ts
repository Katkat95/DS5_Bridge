export const IPC_FRAME_MAGIC = 'DS5IPC';
export const IPC_SCHEMA_VERSION = 1;
export const IPC_MAX_LINE_BYTES = 65_536;
export const IPC_MAX_BUFFER_BYTES = 131_072;

export type IpcRejectReason =
  | 'empty'
  | 'oversize'
  | 'invalid_json'
  | 'invalid_header'
  | 'unsupported_schema';

export interface IpcFrameValidationResult<T = Record<string, unknown>> {
  ok: boolean;
  reason?: IpcRejectReason;
  payload?: T;
  schemaVersion?: number;
}

export interface ValidateIpcLineOptions {
  requireSchemaHeader?: boolean;
  maxBytes?: number;
  expectedSchemaVersion?: number;
}

export function validateIpcJsonLine<T = Record<string, unknown>>(
  rawLine: string,
  options: ValidateIpcLineOptions = {}
): IpcFrameValidationResult<T> {
  const maxBytes = options.maxBytes ?? IPC_MAX_LINE_BYTES;
  const expectedVersion = options.expectedSchemaVersion ?? IPC_SCHEMA_VERSION;
  const trimmed = rawLine.trim();

  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }
  if (Buffer.byteLength(trimmed, 'utf8') > maxBytes) {
    return { ok: false, reason: 'oversize' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid_header' };
  }

  const record = parsed as Record<string, unknown>;
  if ('magic' in record && record.magic !== IPC_FRAME_MAGIC) {
    return { ok: false, reason: 'invalid_header' };
  }

  if ('schemaVersion' in record) {
    if (
      typeof record.schemaVersion !== 'number' ||
      !Number.isInteger(record.schemaVersion) ||
      record.schemaVersion !== expectedVersion
    ) {
      return { ok: false, reason: 'unsupported_schema' };
    }
  } else if (options.requireSchemaHeader) {
    return { ok: false, reason: 'invalid_header' };
  }

  if ('type' in record && (typeof record.type !== 'string' || record.type.length === 0)) {
    return { ok: false, reason: 'invalid_header' };
  }

  return {
    ok: true,
    payload: record as T,
    schemaVersion: typeof record.schemaVersion === 'number' ? record.schemaVersion : expectedVersion,
  };
}

export function appendBoundedIpcLines(
  currentBuffer: string,
  chunk: string,
  maxLineBytes: number = IPC_MAX_LINE_BYTES,
  maxBufferBytes: number = IPC_MAX_BUFFER_BYTES
): { nextBuffer: string; lines: string[]; droppedOversize: number } {
  let combined = currentBuffer + chunk;
  let droppedOversize = 0;

  if (Buffer.byteLength(combined, 'utf8') > maxBufferBytes && !combined.includes('\n')) {
    return { nextBuffer: '', lines: [], droppedOversize: 1 };
  }

  const parts = combined.split(/\r?\n/);
  let nextBuffer = parts.pop() ?? '';
  if (Buffer.byteLength(nextBuffer, 'utf8') > maxLineBytes) {
    nextBuffer = '';
    droppedOversize += 1;
  }

  const lines: string[] = [];
  for (const line of parts) {
    if (Buffer.byteLength(line, 'utf8') > maxLineBytes) {
      droppedOversize += 1;
      continue;
    }
    lines.push(line);
  }

  return { nextBuffer, lines, droppedOversize };
}
