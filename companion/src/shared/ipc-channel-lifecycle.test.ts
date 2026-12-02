import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  ExponentialReconnectScheduler,
  HostHeartbeatSupervisor,
  IpcChannelSupervisor,
  IpcHealthTracker,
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

  it('absorbs host CPU spikes without false restarts and detects genuine hangs', () => {
    let nowMs = 1_000;
    const heartbeat = new HostHeartbeatSupervisor({
      intervalMs: 1_000,
      missToleranceCount: 3,
      cpuSpikeGraceMs: 2_500,
      now: () => nowMs
    });

    const pings = vi.fn();
    const onStalled = vi.fn();
    heartbeat.start(pings, onStalled);

    // 1. Normal activity resets misses
    nowMs = 1_500;
    heartbeat.recordActivity(nowMs);
    nowMs = 2_000;
    expect(heartbeat.evaluateTick(pings, nowMs)).toEqual({
      cpuSpikeAbsorbed: false,
      consecutiveMisses: 0,
      stalled: false
    });

    // 2. Host CPU spike: tick delayed by 2200ms (> 1.5 * 1000ms)
    nowMs = 4_200;
    const spikeTick = heartbeat.evaluateTick(pings, nowMs);
    expect(spikeTick.cpuSpikeAbsorbed).toBe(true);
    expect(spikeTick.stalled).toBe(false);
    expect(spikeTick.consecutiveMisses).toBe(0);

    // Next ticks still inside 2500ms spike grace window (4200 + 2500 = 6700)
    nowMs = 5_200;
    expect(heartbeat.evaluateTick(pings, nowMs).cpuSpikeAbsorbed).toBe(true);
    nowMs = 6_200;
    expect(heartbeat.evaluateTick(pings, nowMs).cpuSpikeAbsorbed).toBe(true);

    // 3. After grace window expires (nowMs = 7200), 3 consecutive missed windows trigger stall
    nowMs = 7_200;
    expect(heartbeat.evaluateTick(pings, nowMs)).toEqual({
      cpuSpikeAbsorbed: false,
      consecutiveMisses: 1,
      stalled: false
    });
    nowMs = 8_200;
    expect(heartbeat.evaluateTick(pings, nowMs)).toEqual({
      cpuSpikeAbsorbed: false,
      consecutiveMisses: 2,
      stalled: false
    });
    nowMs = 9_200;
    expect(heartbeat.evaluateTick(pings, nowMs)).toEqual({
      cpuSpikeAbsorbed: false,
      consecutiveMisses: 3,
      stalled: true
    });

    heartbeat.stop();
  });

  it('tracks rejected frames, reconnects, broken pipes, and round-trip latency', () => {
    const tracker = new IpcHealthTracker();
    expect(tracker.snapshot()).toEqual({
      rejectedFrames: 0,
      reconnectCount: 0,
      brokenPipeCount: 0,
      lastRoundTripMs: null,
      avgRoundTripMs: null,
      maxRoundTripMs: null
    });

    tracker.recordRejectedFrames(3);
    tracker.recordReconnect();
    tracker.recordBrokenPipe();
    tracker.recordRoundTripMs(10);
    tracker.recordRoundTripMs(20);
    tracker.recordRoundTripMs(30);

    expect(tracker.snapshot()).toEqual({
      rejectedFrames: 3,
      reconnectCount: 1,
      brokenPipeCount: 1,
      lastRoundTripMs: 30,
      avgRoundTripMs: 20,
      maxRoundTripMs: 30
    });

    tracker.reset();
    expect(tracker.snapshot().rejectedFrames).toBe(0);
    expect(tracker.snapshot().lastRoundTripMs).toBeNull();
  });
});
