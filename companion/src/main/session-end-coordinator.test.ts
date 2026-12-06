import { describe, expect, it, vi } from 'vitest';
import { SessionEndCoordinator } from './session-end-coordinator';

describe('SessionEndCoordinator (task 188)', () => {
  it('flushes state synchronously and stops services once across concurrent session-end and before-quit', async () => {
    const events: string[] = [];
    let resolveStop: (() => void) | null = null;

    const coordinator = new SessionEndCoordinator({
      flushStateSync: () => events.push('flush'),
      stopServices: () => {
        events.push('stop-start');
        return new Promise<void>((resolve) => {
          resolveStop = () => {
            events.push('stop-done');
            resolve();
          };
        });
      },
      cleanupReceivers: () => events.push('cleanup-receivers'),
      onComplete: (forceExit) => events.push(`complete:${forceExit}`)
    });

    const p1 = coordinator.beginShutdown('session-end', { forceExit: true });
    expect(coordinator.isShuttingDown()).toBe(true);
    expect(coordinator.isCompleted()).toBe(false);
    expect(events).toEqual(['flush', 'stop-start']);

    // Re-entrant before-quit must coalesce onto the in-flight shutdown without double-flushing or double-stopping.
    const p2 = coordinator.beginShutdown('before-quit', { forceExit: false });
    expect(events).toEqual(['flush', 'stop-start']);

    resolveStop?.();
    await Promise.all([p1, p2]);

    expect(coordinator.isCompleted()).toBe(true);
    expect(events).toEqual([
      'flush',
      'stop-start',
      'stop-done',
      'cleanup-receivers',
      'complete:true'
    ]);

    // Subsequent calls after completion are no-ops.
    await coordinator.beginShutdown('before-quit');
    expect(events).toHaveLength(5);
  });

  it('bounds stopServices wait so a hung child process cannot stall Windows logoff', async () => {
    const onComplete = vi.fn();
    const onLog = vi.fn();

    const coordinator = new SessionEndCoordinator({
      flushStateSync: vi.fn(),
      stopServices: () => new Promise<void>(() => {
        // Intentionally never resolves to simulate a stalled child process.
      }),
      cleanupReceivers: vi.fn(),
      onComplete,
      onLog,
      stopTimeoutMs: 100
    });

    await coordinator.beginShutdown('power-shutdown', { forceExit: true });

    expect(coordinator.isCompleted()).toBe(true);
    expect(onComplete).toHaveBeenCalledWith(true);
    expect(onLog).toHaveBeenCalledWith(
      'WARN',
      expect.stringContaining('timed out after 100ms')
    );
  });

  it('continues shutdown even if flushStateSync throws', async () => {
    const onComplete = vi.fn();
    const onLog = vi.fn();

    const coordinator = new SessionEndCoordinator({
      flushStateSync: () => {
        throw new Error('disk full');
      },
      stopServices: async () => {},
      onComplete,
      onLog
    });

    await coordinator.beginShutdown('before-quit');

    expect(coordinator.isCompleted()).toBe(true);
    expect(onComplete).toHaveBeenCalledWith(false);
    expect(onLog).toHaveBeenCalledWith(
      'WARN',
      expect.stringContaining('Immediate state flush failed')
    );
  });
});
