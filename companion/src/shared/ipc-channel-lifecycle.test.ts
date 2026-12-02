import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  ExponentialReconnectScheduler,
  IpcChannelSupervisor,
  isBrokenPipeError,
  type IpcChildProcessLike,
  type IpcStreamLike
} from './ipc-channel-lifecycle';

class MockStream extends EventEmitter implements IpcStreamLike {
  destroyed = false;
  writable = true;
  destroyCalls = 0;

  destroy(): void {
    this.destroyed = true;
    this.writable = false;
    this.destroyCalls += 1;
  }

  end(): void {
    this.writable = false;
  }
}

class MockProcess extends EventEmitter implements IpcChildProcessLike {
  stdin = new MockStream();
  stdout = new MockStream();
  stderr = new MockStream();
  killed = false;

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

describe('ipc-channel-lifecycle', () => {
  it('detects broken pipe and destroyed stream errors', () => {
    const epipe = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
    const destroyed = Object.assign(new Error('Cannot call write after a stream was destroyed'), {
      code: 'ERR_STREAM_DESTROYED'
    });
    const other = Object.assign(new Error('permission denied'), { code: 'EACCES' });

    expect(isBrokenPipeError(epipe)).toBe(true);
    expect(isBrokenPipeError(destroyed)).toBe(true);
    expect(isBrokenPipeError(new Error('Broken pipe'))).toBe(true);
    expect(isBrokenPipeError(other)).toBe(false);
    expect(isBrokenPipeError('EPIPE')).toBe(false);
  });

  it('purges all in-flight requests and releases handles immediately on stdin EPIPE', async () => {
    const proc = new MockProcess();
    const brokenReasons: string[] = [];
    const unexpectedErrors: Error[] = [];
    const supervisor = new IpcChannelSupervisor(proc, {
      onBroken: (reason) => brokenReasons.push(reason),
      onUnexpectedError: (err) => unexpectedErrors.push(err)
    });

    const p1 = new Promise<void>((_resolve, reject) => {
      const timer = setTimeout(() => {}, 60_000);
      supervisor.requests.track({ reject, timer });
    });
    const p2 = new Promise<void>((_resolve, reject) => {
      const timer = setTimeout(() => {}, 60_000);
      supervisor.requests.track({ reject, timer });
    });
    expect(supervisor.requests.pendingCount()).toBe(2);

    const epipe = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
    proc.stdin.emit('error', epipe);
    proc.emit('exit', 1, null);

    await expect(p1).rejects.toThrow(/IPC channel closed: stdin broken pipe/);
    await expect(p2).rejects.toThrow(/IPC channel closed: stdin broken pipe/);
    expect(supervisor.requests.pendingCount()).toBe(0);
    expect(supervisor.isClosed()).toBe(true);
    expect(brokenReasons).toHaveLength(1);
    expect(unexpectedErrors).toHaveLength(0);
    expect(proc.stdin.destroyed).toBe(true);
    expect(proc.stdout.destroyed).toBe(true);
    expect(proc.stderr.destroyed).toBe(true);
    expect(proc.listenerCount('exit')).toBe(0);
    expect(proc.stdin.listenerCount('error')).toBe(0);
  });

  it('trips and purges in-flight requests on handlePipeWriteError and process exit', async () => {
    const proc = new MockProcess();
    const brokenReasons: string[] = [];
    const supervisor = new IpcChannelSupervisor(proc, {
      onBroken: (reason) => brokenReasons.push(reason)
    });

    const timer = setTimeout(() => {}, 60_000);
    const p = new Promise<void>((_resolve, reject) => {
      supervisor.requests.track({ reject, timer });
    });

    const err = Object.assign(new Error('stream was destroyed'), { code: 'ERR_STREAM_DESTROYED' });
    expect(supervisor.handlePipeWriteError(err)).toBe(true);
    await expect(p).rejects.toThrow(/broken pipe/);
    expect(brokenReasons).toHaveLength(1);
    expect(proc.stdin.destroyCalls).toBe(1);

    const proc2 = new MockProcess();
    const onBroken2 = vi.fn();
    const sup2 = new IpcChannelSupervisor(proc2, { onBroken: onBroken2 });
    const p2 = new Promise<void>((_resolve, reject) => {
      sup2.requests.track({ reject });
    });
    proc2.emit('exit', 137, 'SIGKILL');
    proc2.emit('close', 137, 'SIGKILL');
    await expect(p2).rejects.toThrow(/process exited \(SIGKILL\)/);
    expect(onBroken2).toHaveBeenCalledTimes(1);
    expect(proc2.stdout.destroyed).toBe(true);
  });

  it('schedules idempotent exponential reconnects and resets after recovery', async () => {
    vi.useFakeTimers();
    try {
      const scheduler = new ExponentialReconnectScheduler({
        baseDelayMs: 100,
        maxDelayMs: 350,
        maxAttempts: 4
      });

      expect(scheduler.computeDelayMs(0)).toBe(100);
      expect(scheduler.computeDelayMs(1)).toBe(200);
      expect(scheduler.computeDelayMs(2)).toBe(350);

      let calls = 0;
      const reconnectFn = vi.fn(async () => {
        calls += 1;
        if (calls < 3) {
          throw new Error(`still down #${calls}`);
        }
      });
      const failedAttempts: number[] = [];

      // Idempotent: second schedule while pending is ignored
      const firstDelay = scheduler.schedule(reconnectFn, (_err, attempt) => failedAttempts.push(attempt));
      const duplicateDelay = scheduler.schedule(reconnectFn);
      expect(firstDelay).toBe(100);
      expect(duplicateDelay).toBeNull();
      expect(scheduler.isPending()).toBe(true);

      // Attempt 1 (100ms) -> fails, schedules Attempt 2 (200ms)
      await vi.advanceTimersByTimeAsync(100);
      expect(reconnectFn).toHaveBeenCalledTimes(1);
      expect(failedAttempts).toEqual([1]);

      // Attempt 2 (200ms) -> fails, schedules Attempt 3 (350ms capped)
      await vi.advanceTimersByTimeAsync(200);
      expect(reconnectFn).toHaveBeenCalledTimes(2);
      expect(failedAttempts).toEqual([1, 2]);

      // Attempt 3 (350ms) -> succeeds and resets attempt counter
      await vi.advanceTimersByTimeAsync(350);
      expect(reconnectFn).toHaveBeenCalledTimes(3);
      expect(scheduler.currentAttempt()).toBe(0);
      expect(scheduler.isPending()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops reconnecting when cancelled or exhausted', async () => {
    vi.useFakeTimers();
    try {
      const scheduler = new ExponentialReconnectScheduler({
        baseDelayMs: 50,
        maxDelayMs: 200,
        maxAttempts: 2
      });
      const onExhausted = vi.fn();
      const alwaysFail = vi.fn(async () => {
        throw new Error('offline');
      });

      scheduler.schedule(alwaysFail, undefined, onExhausted);
      await vi.advanceTimersByTimeAsync(50);
      await vi.advanceTimersByTimeAsync(100);
      expect(alwaysFail).toHaveBeenCalledTimes(2);
      expect(onExhausted).toHaveBeenCalledTimes(1);

      scheduler.cancel();
      expect(scheduler.schedule(alwaysFail)).toBeNull();
      scheduler.arm();
      expect(scheduler.schedule(alwaysFail)).toBe(50);
      scheduler.cancel();
      await vi.advanceTimersByTimeAsync(100);
      expect(alwaysFail).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
