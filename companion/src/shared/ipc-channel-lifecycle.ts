import type { IpcHealthCounters } from './types';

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

export interface ExponentialReconnectOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
}

/**
 * Schedules idempotent exponential-backoff reconnect attempts after an unexpected
 * child-process termination, guaranteeing at most one pending timer or in-flight attempt.
 */
export class ExponentialReconnectScheduler {
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxAttempts: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  private attempt = 0;
  private cancelled = false;

  constructor(options: ExponentialReconnectOptions = {}) {
    this.baseDelayMs = Math.max(10, Math.round(options.baseDelayMs ?? 250));
    this.maxDelayMs = Math.max(this.baseDelayMs, Math.round(options.maxDelayMs ?? 10_000));
    this.maxAttempts = Math.max(1, Math.round(options.maxAttempts ?? 8));
  }

  /**
   * Computes the delay for the given zero-based attempt index.
   */
  computeDelayMs(attemptIndex = this.attempt): number {
    const exp = Math.min(30, Math.max(0, attemptIndex));
    return Math.min(this.maxDelayMs, this.baseDelayMs * (2 ** exp));
  }

  isPending(): boolean {
    return this.timer !== null || this.inFlight !== null;
  }

  currentAttempt(): number {
    return this.attempt;
  }

  /**
   * Re-enables scheduling after an intentional stop.
   */
  arm(): void {
    this.cancelled = false;
  }

  /**
   * Resets backoff state after a healthy connection is established.
   */
  reset(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.attempt = 0;
  }

  /**
   * Cancels any pending reconnect timer and blocks new schedules until arm().
   */
  cancel(): void {
    this.cancelled = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.attempt = 0;
  }

  /**
   * Schedules a reconnect attempt if none is pending/in-flight and maxAttempts is not reached.
   * Returns the scheduled delay in ms, or null if skipped (cancelled, already pending, or exhausted).
   */
  schedule(
    reconnectFn: () => Promise<void>,
    onAttemptFailed?: (error: unknown, attempt: number) => void,
    onExhausted?: () => void
  ): number | null {
    if (this.cancelled || this.timer !== null || this.inFlight !== null) {
      return null;
    }
    if (this.attempt >= this.maxAttempts) {
      onExhausted?.();
      return null;
    }

    const delayMs = this.computeDelayMs(this.attempt);
    const attemptNumber = this.attempt + 1;
    this.attempt += 1;

    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.cancelled) {
        return;
      }
      this.inFlight = Promise.resolve()
        .then(() => reconnectFn())
        .then(() => {
          this.inFlight = null;
          if (!this.cancelled) {
            this.reset();
          }
        })
        .catch((error) => {
          this.inFlight = null;
          onAttemptFailed?.(error, attemptNumber);
          if (!this.cancelled) {
            this.schedule(reconnectFn, onAttemptFailed, onExhausted);
          }
        });
    }, delayMs);

    return delayMs;
  }
}

export interface HostHeartbeatOptions {
  intervalMs?: number;
  missToleranceCount?: number;
  cpuSpikeGraceMs?: number;
  now?: () => number;
}

export interface HeartbeatTickResult {
  cpuSpikeAbsorbed: boolean;
  consecutiveMisses: number;
  stalled: boolean;
}

/**
 * Calibrated host heartbeat supervisor with a tolerance window and event-loop
 * lag detection so Windows CPU spikes do not cause false helper restarts.
 */
export class HostHeartbeatSupervisor {
  private readonly intervalMs: number;
  private readonly missToleranceCount: number;
  private readonly cpuSpikeGraceMs: number;
  private readonly now: () => number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastActivityMs = 0;
  private lastTickMs = 0;
  private spikeGraceUntilMs = 0;
  private consecutiveMisses = 0;
  private stalled = false;

  constructor(options: HostHeartbeatOptions = {}) {
    this.intervalMs = Math.max(100, Math.round(options.intervalMs ?? 5_000));
    this.missToleranceCount = Math.max(1, Math.round(options.missToleranceCount ?? 3));
    this.cpuSpikeGraceMs = Math.max(0, Math.round(options.cpuSpikeGraceMs ?? 5_000));
    this.now = options.now ?? (() => Date.now());
  }

  start(sendPing: () => void, onStalled: (detail: string) => void): void {
    this.stop();
    const current = this.now();
    this.lastActivityMs = current;
    this.lastTickMs = current;
    this.spikeGraceUntilMs = 0;
    this.consecutiveMisses = 0;
    this.stalled = false;

    this.timer = setInterval(() => {
      const result = this.evaluateTick(sendPing);
      if (result.stalled) {
        this.stop();
        onStalled(
          `heartbeat timeout after ${this.consecutiveMisses} missed windows (tolerance=${this.missToleranceCount}, grace=${this.cpuSpikeGraceMs}ms)`
        );
      }
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  recordActivity(timestampMs = this.now()): void {
    this.lastActivityMs = timestampMs;
    this.consecutiveMisses = 0;
    this.stalled = false;
  }

  getConsecutiveMisses(): number {
    return this.consecutiveMisses;
  }

  /**
   * Evaluates one heartbeat tick; exported for deterministic unit testing.
   */
  evaluateTick(sendPing?: () => void, timestampMs = this.now()): HeartbeatTickResult {
    if (this.stalled) {
      return {
        cpuSpikeAbsorbed: false,
        consecutiveMisses: this.consecutiveMisses,
        stalled: true
      };
    }

    const tickDelta = timestampMs - this.lastTickMs;
    this.lastTickMs = timestampMs;

    // If the host event loop itself was delayed by >= 1.5x interval, treat it as
    // a host CPU spike and extend the grace window instead of counting a miss.
    if (tickDelta > this.intervalMs * 1.5) {
      this.spikeGraceUntilMs = Math.max(this.spikeGraceUntilMs, timestampMs + this.cpuSpikeGraceMs);
      sendPing?.();
      return {
        cpuSpikeAbsorbed: true,
        consecutiveMisses: this.consecutiveMisses,
        stalled: false
      };
    }

    if (timestampMs < this.spikeGraceUntilMs) {
      sendPing?.();
      return {
        cpuSpikeAbsorbed: true,
        consecutiveMisses: this.consecutiveMisses,
        stalled: false
      };
    }

    const idleMs = timestampMs - this.lastActivityMs;
    if (idleMs >= this.intervalMs) {
      this.consecutiveMisses += 1;
      sendPing?.();
    } else {
      this.consecutiveMisses = 0;
    }

    const requiredIdleMs = this.intervalMs * this.missToleranceCount;
    if (this.consecutiveMisses >= this.missToleranceCount && idleMs >= requiredIdleMs) {
      this.stalled = true;
    }

    return {
      cpuSpikeAbsorbed: false,
      consecutiveMisses: this.consecutiveMisses,
      stalled: this.stalled
    };
  }
}

/**
 * Tracks IPC health counters (rejected frames, reconnects, broken pipes, round-trip latency)
 * exposed via `BridgeSnapshot.diagnostics.ipcHealth`.
 */
export class IpcHealthTracker {
  private rejectedFrames = 0;
  private reconnectCount = 0;
  private brokenPipeCount = 0;
  private lastRoundTripMs: number | null = null;
  private maxRoundTripMs: number | null = null;
  private totalRoundTripMs = 0;
  private roundTripSamples = 0;

  recordRejectedFrames(count = 1): void {
    if (!Number.isFinite(count) || count <= 0) {
      return;
    }
    this.rejectedFrames += Math.round(count);
  }

  recordReconnect(): void {
    this.reconnectCount += 1;
  }

  recordBrokenPipe(): void {
    this.brokenPipeCount += 1;
  }

  recordRoundTripMs(latencyMs: number): void {
    if (!Number.isFinite(latencyMs) || latencyMs < 0) {
      return;
    }
    const rounded = Math.round(latencyMs);
    this.lastRoundTripMs = rounded;
    this.maxRoundTripMs = this.maxRoundTripMs === null ? rounded : Math.max(this.maxRoundTripMs, rounded);
    this.totalRoundTripMs += rounded;
    this.roundTripSamples += 1;
  }

  snapshot(): IpcHealthCounters {
    return {
      rejectedFrames: this.rejectedFrames,
      reconnectCount: this.reconnectCount,
      brokenPipeCount: this.brokenPipeCount,
      lastRoundTripMs: this.lastRoundTripMs,
      avgRoundTripMs:
        this.roundTripSamples > 0
          ? Math.round(this.totalRoundTripMs / this.roundTripSamples)
          : null,
      maxRoundTripMs: this.maxRoundTripMs
    };
  }

  reset(): void {
    this.rejectedFrames = 0;
    this.reconnectCount = 0;
    this.brokenPipeCount = 0;
    this.lastRoundTripMs = null;
    this.maxRoundTripMs = null;
    this.totalRoundTripMs = 0;
    this.roundTripSamples = 0;
  }
}

export const companionIpcHealth = new IpcHealthTracker();
