export const IPC_FRAME_MAGIC = 'DS5IPC';
export const IPC_SCHEMA_VERSION = 1;
export const IPC_MAX_LINE_BYTES = 65_536;
export const IPC_MAX_BUFFER_BYTES = 131_072;

export type IpcRejectReason =
  | 'empty'
  | 'oversize'
  | 'invalid_json'
  | 'invalid_header'
  | 'unsupported_schema'
  | 'out_of_sequence';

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

export interface IpcIngressStats {
  accepted: number;
  rejected: number;
  oversizeDrops: number;
  malformedDrops: number;
  outOfSequenceDrops: number;
}

export class IpcFrameIngressMonitor {
  private lastSeq: number | null = null;
  private stats: IpcIngressStats = {
    accepted: 0,
    rejected: 0,
    oversizeDrops: 0,
    malformedDrops: 0,
    outOfSequenceDrops: 0,
  };

  constructor(private readonly onRejectLog?: (summary: string) => void) {}

  reset(): void {
    this.lastSeq = null;
  }

  getStats(): IpcIngressStats {
    return { ...this.stats };
  }

  recordOversizeDrop(count: number): void {
    if (count <= 0) {
      return;
    }
    this.stats.rejected += count;
    this.stats.oversizeDrops += count;
    this.onRejectLog?.(`[IPC] Dropped ${count} oversize frame(s) (> ${IPC_MAX_LINE_BYTES} B)`);
  }

  acceptLine<T = Record<string, unknown>>(
    rawLine: string,
    options: ValidateIpcLineOptions = {}
  ): IpcFrameValidationResult<T> {
    const res = validateIpcJsonLine<T>(rawLine, options);
    if (!res.ok || !res.payload) {
      if (res.reason !== 'empty') {
        this.stats.rejected += 1;
        if (res.reason === 'oversize') {
          this.stats.oversizeDrops += 1;
        } else {
          this.stats.malformedDrops += 1;
        }
        const preview = rawLine.trim().slice(0, 120);
        this.onRejectLog?.(`[IPC] Rejected ${res.reason ?? 'invalid'} frame: ${preview}`);
      }
      return res;
    }

    const record = res.payload as Record<string, unknown>;
    if (typeof record.seq === 'number' && Number.isInteger(record.seq)) {
      if (this.lastSeq !== null && record.seq <= this.lastSeq) {
        this.stats.rejected += 1;
        this.stats.outOfSequenceDrops += 1;
        this.onRejectLog?.(
          `[IPC] Rejected out_of_sequence frame seq=${record.seq} (last=${this.lastSeq})`
        );
        return { ok: false, reason: 'out_of_sequence' };
      }
      this.lastSeq = record.seq;
    }

    this.stats.accepted += 1;
    return res;
  }
}
