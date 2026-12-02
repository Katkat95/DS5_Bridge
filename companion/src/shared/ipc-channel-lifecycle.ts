export interface IpcStreamLike {
  destroyed?: boolean;
  writable?: boolean;
  destroy?: () => void;
  end?: () => void;
  removeAllListeners?: () => void;
  on?: (event: string, listener: (...args: any[]) => void) => unknown;
}

export interface IpcChildProcessLike {
  stdin?: IpcStreamLike | null;
  stdout?: IpcStreamLike | null;
  stderr?: IpcStreamLike | null;
  killed?: boolean;
  kill?: (signal?: NodeJS.Signals | number) => boolean;
  removeAllListeners?: () => void;
  on?: (event: string, listener: (...args: any[]) => void) => unknown;
}

export interface InFlightIpcRequestEntry {
  reject: (reason: Error) => void;
  timer?: ReturnType<typeof setTimeout> | null;
}

const BROKEN_PIPE_CODES = new Set([
  'EPIPE',
  'ERR_STREAM_DESTROYED',
  'ERR_STREAM_WRITE_AFTER_END',
  'ECONNRESET',
  'EOF'
]);

/**
 * Returns true when an error represents a broken IPC pipe or destroyed stream.
 */
export function isBrokenPipeError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const code = (error as NodeJS.ErrnoException).code;
  if (typeof code === 'string' && BROKEN_PIPE_CODES.has(code)) {
    return true;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes('epipe') ||
    message.includes('broken pipe') ||
    message.includes('stream was destroyed') ||
    message.includes('write after end')
  );
}

/**
 * Releases all stdio stream handles and listeners associated with a child process.
 */
export function releaseIpcProcessHandles(proc: IpcChildProcessLike | null | undefined): void {
  if (!proc) {
    return;
  }
  const streams: Array<IpcStreamLike | null | undefined> = [proc.stdin, proc.stdout, proc.stderr];
  for (const stream of streams) {
    if (!stream) {
      continue;
    }
    try {
      stream.removeAllListeners?.();
    } catch {
      // Best-effort listener cleanup during teardown.
    }
    try {
      if (!stream.destroyed) {
        stream.destroy?.();
      }
    } catch {
      // Best-effort handle release during teardown.
    }
  }
  try {
    proc.removeAllListeners?.();
  } catch {
    // Best-effort listener cleanup during teardown.
  }
}

/**
 * Tracks in-flight IPC requests and purges them with a rejection if the channel breaks.
 */
export class InFlightIpcRequestTracker {
  private readonly entries = new Map<number, InFlightIpcRequestEntry>();
  private nextId = 1;

  track(entry: InFlightIpcRequestEntry): number {
    const id = this.nextId++;
    this.entries.set(id, entry);
    return id;
  }

  complete(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    if (entry.timer) {
      clearTimeout(entry.timer);
    }
    this.entries.delete(id);
  }

  purgeAll(reason: Error): number {
    if (this.entries.size === 0) {
      return 0;
    }
    const snapshot = Array.from(this.entries.values());
    this.entries.clear();
    for (const entry of snapshot) {
      if (entry.timer) {
        clearTimeout(entry.timer);
      }
      entry.reject(reason);
    }
    return snapshot.length;
  }

  pendingCount(): number {
    return this.entries.size;
  }
}

export interface IpcChannelSupervisorOptions {
  onBroken?: (reason: string) => void;
  onUnexpectedError?: (error: Error) => void;
}

/**
 * Monitors a child-process IPC channel for broken pipes or unexpected exits,
 * purging all in-flight requests and releasing stdio handles immediately.
 */
export class IpcChannelSupervisor {
  readonly requests = new InFlightIpcRequestTracker();
  private closed = false;

  constructor(
    private readonly proc: IpcChildProcessLike,
    private readonly options: IpcChannelSupervisorOptions = {}
  ) {
    this.attach();
  }

  isClosed(): boolean {
    return this.closed;
  }

  handlePipeWriteError(error: unknown): boolean {
    if (!isBrokenPipeError(error)) {
      return false;
    }
    const detail = error instanceof Error ? error.message : String(error);
    this.trip(`broken pipe (${detail})`);
    return true;
  }

  trip(reason: string): number {
    if (this.closed) {
      return 0;
    }
    this.closed = true;
    const purged = this.requests.purgeAll(new Error(`IPC channel closed: ${reason}`));
    releaseIpcProcessHandles(this.proc);
    this.options.onBroken?.(reason);
    return purged;
  }

  private attach(): void {
    const onStreamError = (streamName: string) => (error: unknown) => {
      if (isBrokenPipeError(error)) {
        const detail = error instanceof Error ? error.message : String(error);
        this.trip(`${streamName} broken pipe (${detail})`);
        return;
      }
      if (error instanceof Error) {
        this.options.onUnexpectedError?.(error);
      }
    };

    const onStreamClose = (streamName: string) => () => {
      this.trip(`${streamName} closed`);
    };

    this.proc.stdin?.on?.('error', onStreamError('stdin'));
    this.proc.stdin?.on?.('close', onStreamClose('stdin'));
    this.proc.stdout?.on?.('error', onStreamError('stdout'));
    this.proc.stdout?.on?.('close', onStreamClose('stdout'));
    this.proc.stderr?.on?.('error', onStreamError('stderr'));
    this.proc.stderr?.on?.('close', onStreamClose('stderr'));

    this.proc.on?.('error', (error: unknown) => {
      const err = error instanceof Error ? error : new Error(String(error));
      this.options.onUnexpectedError?.(err);
      this.trip(`process error (${err.message})`);
    });

    this.proc.on?.('exit', (code: number | null, signal: NodeJS.Signals | null) => {
      this.trip(`process exited (${signal ?? code ?? 'unknown'})`);
    });

    this.proc.on?.('close', (code: number | null, signal: NodeJS.Signals | null) => {
      this.trip(`process closed (${signal ?? code ?? 'unknown'})`);
    });
  }
}
