import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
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
});
