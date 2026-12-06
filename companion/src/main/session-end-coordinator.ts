export type ShutdownReason = 'before-quit' | 'session-end' | 'power-shutdown';

export interface SessionEndCoordinatorDeps {
  flushStateSync: () => void;
  stopServices: () => Promise<void>;
  cleanupReceivers?: () => void;
  onComplete: (forceExit: boolean) => void;
  onLog?: (level: 'INFO' | 'WARN', message: string) => void;
  stopTimeoutMs?: number;
}

export const DEFAULT_SHUTDOWN_STOP_TIMEOUT_MS = 2_500;

/**
 * Coordinates idempotent, bounded graceful shutdown across `before-quit`,
 * `powerMonitor.shutdown`, and Windows `session-end` even when `mainWindow`
 * has already been retired to the tray.
 */
export class SessionEndCoordinator {
  private readonly deps: SessionEndCoordinatorDeps;
  private readonly stopTimeoutMs: number;
  private shuttingDown = false;
  private completed = false;
  private inFlight: Promise<void> | null = null;
  private forceExitRequested = false;

  constructor(deps: SessionEndCoordinatorDeps) {
    this.deps = deps;
    this.stopTimeoutMs = Math.max(100, deps.stopTimeoutMs ?? DEFAULT_SHUTDOWN_STOP_TIMEOUT_MS);
  }

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  isCompleted(): boolean {
    return this.completed;
  }

  beginShutdown(
    reason: ShutdownReason,
    options: { forceExit?: boolean } = {}
  ): Promise<void> {
    if (options.forceExit) {
      this.forceExitRequested = true;
    }

    if (this.completed) {
      return Promise.resolve();
    }

    if (this.inFlight) {
      return this.inFlight;
    }

    this.shuttingDown = true;

    try {
      this.deps.flushStateSync();
    } catch (error) {
      this.deps.onLog?.(
        'WARN',
        `Immediate state flush failed during ${reason}: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    this.deps.onLog?.('INFO', `Starting graceful shutdown (${reason}).`);

    this.inFlight = (async () => {
      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
      try {
        await Promise.race([
          this.deps.stopServices(),
          new Promise<void>((resolve) => {
            timeoutHandle = setTimeout(() => {
              this.deps.onLog?.('WARN', `Service shutdown timed out after ${this.stopTimeoutMs}ms (${reason}).`);
              resolve();
            }, this.stopTimeoutMs);
            timeoutHandle.unref?.();
          })
        ]);
      } catch (error) {
        this.deps.onLog?.(
          'WARN',
          `Service shutdown failed during ${reason}: ${error instanceof Error ? error.message : String(error)}`
        );
      } finally {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
        try {
          this.deps.cleanupReceivers?.();
        } catch {
          // Best-effort receiver cleanup on shutdown.
        }
        this.completed = true;
        this.inFlight = null;
        this.deps.onComplete(this.forceExitRequested);
      }
    })();

    return this.inFlight;
  }
}
