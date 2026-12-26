import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { CompanionDebugConfig, DEBUG_ENV } from './debug-config';
import {
  IpcFrameIngressMonitor,
  appendBoundedIpcLines,
  validateIpcJsonLine,
} from '../shared/ipc-frame-guard';
import {
  ExponentialReconnectScheduler,
  HostHeartbeatSupervisor,
  IpcChannelSupervisor,
  companionIpcHealth,
  isBrokenPipeError,
  releaseIpcProcessHandles
} from '../shared/ipc-channel-lifecycle';
import type {
  AudioReactiveHapticsSource,
  AudioReactiveHapticsAttack,
  AudioReactiveHapticsBassFocus,
  AudioReactiveHapticsRelease,
  AudioReactiveHapticsResponse,
  HostPersonaMode
} from '../shared/protocol';
import type { AudioHapticsSession } from '../shared/types';

export type AudioHelperLinkState = 'usb' | 'bluetooth' | 'disconnected' | 'suspended';

export type SystemAudioHapticsConfig = {
  source: AudioReactiveHapticsSource;
  gainPercent: number;
  bassFocus: AudioReactiveHapticsBassFocus;
  response: AudioReactiveHapticsResponse;
  attack: AudioReactiveHapticsAttack;
  release: AudioReactiveHapticsRelease;
};

export type DefaultRenderEndpointStatus = {
  deviceName: string;
  isBridgeEndpoint: boolean;
};

type AudioHelperStartFailureReason =
  | 'device-in-use'
  | 'device-invalidated'
  | 'unsupported-format'
  | 'bulk-pcm-unavailable'
  | 'app-session-unavailable'
  | 'start-timeout'
  | 'start-cancelled'
  | 'helper-exit';

class AudioHelperStartError extends Error {
  constructor(
    message: string,
    readonly reason: AudioHelperStartFailureReason
  ) {
    super(message);
    this.name = 'AudioHelperStartError';
  }
}

const HELPER_RECORDING_STARTED_MESSAGE = 'status: recording-started';
const HELPER_CAPTURE_UNAVAILABLE_PREFIX = 'status: capture-unavailable';
const HELPER_START_TIMEOUT_MS = 8000;
const HELPER_TEST_TONE_TIMEOUT_MS = 10000;
const HELPER_COMMAND_TIMEOUT_MS = 2500;
const HELPER_ENDPOINT_ENUMERATION_TIMEOUT_MS = 8000;
const HELPER_SESSION_MONITOR_START_TIMEOUT_MS = 3000;
const HELPER_SESSION_MONITOR_STOP_TIMEOUT_MS = 500;
const HELPER_STDERR_MAX_CHARS = 8192;
const HELPER_RELATIVE_PATH = path.join('native', 'AudioHelper', 'AudioHelper.exe');
const HELPER_TEST_AUDIO_FILE = 'test-speaker-tone-silence-tail.mp3';

const DEV_HELPER_RELATIVE_PATH = path.join(
  'native',
  'AudioHelper',
  'bin',
  'publish',
  'win-x64',
  'AudioHelper.exe'
);

export type AudioHelperCommand = {
  command: string;
  args: string[];
  label: string;
};

function normalizeBridgePersonaMode(mode: HostPersonaMode): HostPersonaMode {
  if (mode === 'dualsense-edge' || mode === 'xbox' || mode === 'ds4') {
    return mode;
  }
  return 'dualsense';
}

function bridgePersonaArgs(mode: HostPersonaMode): string[] {
  return ['--bridge-persona', normalizeBridgePersonaMode(mode)];
}

export interface AudioHelperBridgeTarget {
  devicePath?: string;
  containerId?: string;
}

let activeBridgeTarget: AudioHelperBridgeTarget = {};

export function setAudioHelperBridgeTarget(target: AudioHelperBridgeTarget): void {
  activeBridgeTarget = {
    ...(target.devicePath ? { devicePath: target.devicePath } : {}),
    ...(target.containerId ? { containerId: target.containerId } : {})
  };
}

function bridgeTargetKey(): string {
  return `${activeBridgeTarget.devicePath ?? ''}\n${activeBridgeTarget.containerId ?? ''}`;
}

function bridgeTargetArgs(): string[] {
  const args: string[] = [];
  if (activeBridgeTarget.containerId) {
    args.push('--bridge-container', activeBridgeTarget.containerId);
  }
  if (activeBridgeTarget.devicePath) {
    args.push('--device-path', activeBridgeTarget.devicePath);
  }
  return args;
}

export interface BridgeCensusEntry {
  path: string;
  containerId: string | null;
  /** The board ID a bridge-only receiver reports as its USB serial; controller personas have none. */
  uniqueId?: string | null;
}

export interface BridgeCensusHidDevice {
  path: string;
  productId: number;
  product: string | null;
  containerId: string | null;
  isBridge: boolean;
}

export interface BridgeCensus {
  bridges: BridgeCensusEntry[];
  hidDevices: BridgeCensusHidDevice[];
}

export async function listBridges(): Promise<BridgeCensus> {
  const result = await runAudioHelperCommand(['--list-bridges']);
  return parseBridgeCensus(result.stdout);
}

/**
 * Reads one census line from the audio helper. Bridge rows keep their exact
 * path, once each, with a lower-case container ID. Throws unless the text is
 * a census, so a helper that answers with anything else is noticed.
 */
export function parseBridgeCensus(text: string): BridgeCensus {
  const parsed = JSON.parse(text) as { bridges?: unknown; hidDevices?: unknown } | null;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.bridges)) {
    throw new Error('The audio helper did not return a bridge census.');
  }
  const seenPaths = new Set<string>();
  const bridges: BridgeCensusEntry[] = [];
  for (const entry of parsed.bridges as unknown[]) {
    const candidate = entry as { path?: unknown; containerId?: unknown; uniqueId?: unknown } | null;
    if (!candidate || typeof candidate.path !== 'string' || !candidate.path.trim()) continue;
    const path = candidate.path.trim();
    if (seenPaths.has(path.toLowerCase())) continue;
    seenPaths.add(path.toLowerCase());
    const uniqueId = typeof candidate.uniqueId === 'string' ? candidate.uniqueId.trim().toLowerCase() : '';
    bridges.push({
      path,
      containerId: typeof candidate.containerId === 'string' && candidate.containerId.trim()
        ? candidate.containerId.trim().toLowerCase()
        : null,
      ...(/^[0-9a-f]{16}$/.test(uniqueId) ? { uniqueId } : {})
    });
  }
  const hidDevices = Array.isArray(parsed.hidDevices)
    ? (parsed.hidDevices as unknown[]).filter((device): device is BridgeCensusHidDevice => (
        Boolean(device) && typeof (device as BridgeCensusHidDevice).path === 'string'
      ))
    : [];
  return { bridges, hidDevices };
}

export class SystemAudioHapticsEngine extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private supervisor: IpcChannelSupervisor | null = null;
  private starting: Promise<void> | null = null;
  private intentionallyStopped = false;
  private readonly reconnectScheduler = new ExponentialReconnectScheduler({
    baseDelayMs: 250,
    maxDelayMs: 10_000,
    maxAttempts: 8
  });
  private activeHostPersonaMode: HostPersonaMode = 'dualsense';
  private activeBridgeTargetKey = '';
  private activeLinkState: AudioHelperLinkState = 'usb';
  private activeConfig: SystemAudioHapticsConfig = {
    source: 'system-audio',
    gainPercent: 100,
    bassFocus: 'balanced',
    response: 'balanced',
    attack: 'balanced',
    release: 'balanced'
  };

  async start(config: SystemAudioHapticsConfig, hostPersonaMode: HostPersonaMode = 'dualsense'): Promise<void> {
    this.intentionallyStopped = false;
    this.reconnectScheduler.arm();
    const nextConfig = normalizeSystemAudioHapticsConfig(config);
    const nextHostPersonaMode = normalizeBridgePersonaMode(hostPersonaMode);
    if (this.process) {
      if (
        audioReactiveHapticsSourceKey(this.activeConfig.source) !== audioReactiveHapticsSourceKey(nextConfig.source)
        || this.activeHostPersonaMode !== nextHostPersonaMode
        || this.activeBridgeTargetKey !== bridgeTargetKey()
      ) {
        await this.stop();
        return this.start(nextConfig, nextHostPersonaMode);
      }
      this.setConfig(nextConfig);
      return;
    }
    if (this.starting) {
      await this.starting;
      if (this.process) {
        if (
          audioReactiveHapticsSourceKey(this.activeConfig.source) === audioReactiveHapticsSourceKey(nextConfig.source)
          && this.activeHostPersonaMode === nextHostPersonaMode
          && this.activeBridgeTargetKey === bridgeTargetKey()
        ) {
          this.setConfig(nextConfig);
          return;
        }
        await this.stop();
      }
      return this.start(nextConfig, nextHostPersonaMode);
    }

    this.starting = this.startInternal(nextConfig, nextHostPersonaMode).finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  setConfig(config: SystemAudioHapticsConfig): void {
    this.activeConfig = normalizeSystemAudioHapticsConfig(config);
    this.writeControlLine(
      `haptics-config ${this.activeConfig.gainPercent} ${this.activeConfig.bassFocus} ${this.activeConfig.response} ${this.activeConfig.attack} ${this.activeConfig.release}`
    );
  }

  getLinkState(): AudioHelperLinkState {
    return this.activeLinkState;
  }

  setLinkState(state: AudioHelperLinkState): void {
    if (this.activeLinkState === state) {
      return;
    }
    this.activeLinkState = state;
    if (this.process) {
      this.writeControlLine(`link-state ${state}`);
    }
  }

  private writeControlLine(line: string): void {
    const helper = this.process;
    if (!helper || helper.stdin.destroyed || !helper.stdin.writable) {
      this.supervisor?.trip('stdin unavailable');
      return;
    }
    try {
      helper.stdin.write(`${line}\n`, (error) => {
        if (error) {
          if (this.supervisor?.handlePipeWriteError(error)) {
            return;
          }
          if (!isExpectedHelperPipeError(error)) {
            this.emit('error', error);
          }
        }
      });
    } catch (error) {
      if (this.supervisor?.handlePipeWriteError(error)) {
        return;
      }
      if (!isExpectedHelperPipeError(error)) {
        this.emit('error', error);
      }
    }
  }

  async stop(): Promise<void> {
    this.intentionallyStopped = true;
    this.reconnectScheduler.cancel();
    const helper = this.process;
    const supervisor = this.supervisor;
    this.process = null;
    this.supervisor = null;
    if (!helper) {
      return;
    }

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (!helper.killed) {
          helper.kill('SIGKILL');
        }
        supervisor?.trip('stopped by companion (timeout)');
        releaseIpcProcessHandles(helper);
        resolve();
      }, 500);

      helper.once('exit', () => {
        clearTimeout(timeout);
        supervisor?.trip('stopped by companion');
        releaseIpcProcessHandles(helper);
        resolve();
      });

      helper.stdin?.end();
      helper.kill();
    });
  }

  isActive(): boolean {
    return this.process !== null;
  }

  private async startInternal(config: SystemAudioHapticsConfig, hostPersonaMode: HostPersonaMode): Promise<void> {
    const helperPath = resolveHelperPath();
    this.activeConfig = config;
    this.activeHostPersonaMode = hostPersonaMode;
    this.activeBridgeTargetKey = bridgeTargetKey();
    const args = [
      ...bridgePersonaArgs(hostPersonaMode),
      ...bridgeTargetArgs(),
      '--source',
      'render-loopback',
      '--haptics-only',
      '--haptics-gain',
      `${config.gainPercent}`,
      '--haptics-bass-focus',
      config.bassFocus,
      '--haptics-response',
      config.response,
      '--haptics-attack',
      config.attack,
      '--haptics-release',
      config.release
    ];
    const appSource = audioReactiveHapticsAppSource(config.source);
    if (appSource) {
      if (Number.isFinite(appSource.processId) && appSource.processId > 0) {
        args.push('--haptics-app-process-id', `${Math.round(appSource.processId)}`);
      }
      if (appSource.processPath) {
        args.push('--haptics-app-process-path', appSource.processPath);
      }
      if (appSource.executableName) {
        args.push('--haptics-app-executable', appSource.executableName);
      }
    }

    const helper = spawn(helperPath, args, {
      env: buildSystemAudioHapticsHelperEnv(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.process = helper;
    helper.stdout.resume();
    this.supervisor = new IpcChannelSupervisor(helper, {
      onUnexpectedError: (error) => this.emit('error', error),
      onBroken: (reason) => {
        if (reason.includes('broken pipe')) {
          companionIpcHealth.recordBrokenPipe();
        }
        if (this.process === helper) {
          this.process = null;
          this.supervisor = null;
          this.emit('status', `system audio haptics helper ${reason}`);
          if (!this.intentionallyStopped) {
            const delayMs = this.reconnectScheduler.schedule(
              () => {
                companionIpcHealth.recordReconnect();
                return this.start(this.activeConfig, this.activeHostPersonaMode);
              },
              (err, attempt) => {
                const detail = err instanceof Error ? err.message : String(err);
                this.emit('status', `system audio haptics helper reconnect attempt ${attempt} failed: ${detail}`);
              },
              () => {
                this.emit('status', 'system audio haptics helper reconnect exhausted');
              }
            );
            if (delayMs !== null) {
              this.emit('status', `system audio haptics helper reconnecting in ${delayMs}ms`);
            }
          }
        }
      }
    });

    await waitForHelperRecordingStarted(helper, (line) => this.emit('status', line));
    this.reconnectScheduler.reset();
    if (this.activeLinkState !== 'usb') {
      this.writeControlLine(`link-state ${this.activeLinkState}`);
    }
  }
}

export class AudioHapticsSessionMonitor extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private supervisor: IpcChannelSupervisor | null = null;
  private starting: Promise<void> | null = null;
  private intentionallyStopped = false;
  private readonly reconnectScheduler = new ExponentialReconnectScheduler({
    baseDelayMs: 250,
    maxDelayMs: 10_000,
    maxAttempts: 8
  });
  private readonly heartbeat = new HostHeartbeatSupervisor({
    intervalMs: 5_000,
    missToleranceCount: 3,
    cpuSpikeGraceMs: 5_000
  });
  private readonly stoppingHelpers = new WeakSet<ChildProcessWithoutNullStreams>();
  private stdoutBuffer = '';
  private readonly ingressMonitor = new IpcFrameIngressMonitor((summary) => {
    companionIpcHealth.recordRejectedFrames(1);
    this.emit('status', summary);
  });
  private stderrBuffer = '';
  private sessions: AudioHapticsSession[] = [];
  private haveSnapshot = false;

  async start(): Promise<void> {
    this.intentionallyStopped = false;
    this.reconnectScheduler.arm();
    if (this.process && this.haveSnapshot) {
      return;
    }
    if (this.starting) {
      return this.starting;
    }

    this.starting = this.startInternal().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  async listSessions(): Promise<AudioHapticsSession[]> {
    await this.start();
    return cloneAudioHapticsSessions(this.sessions);
  }

  async refresh(): Promise<AudioHapticsSession[]> {
    await this.start();
    this.writeControlLine('refresh');
    return cloneAudioHapticsSessions(this.sessions);
  }

  async stop(): Promise<void> {
    this.intentionallyStopped = true;
    this.reconnectScheduler.cancel();
    this.heartbeat.stop();
    const helper = this.process;
    const supervisor = this.supervisor;
    this.process = null;
    this.supervisor = null;
    this.stdoutBuffer = '';
    this.stderrBuffer = '';
    this.haveSnapshot = false;
    if (!helper) {
      return;
    }

    this.stoppingHelpers.add(helper);
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (!helper.killed) {
          helper.kill('SIGKILL');
        }
        supervisor?.trip('stopped by companion (timeout)');
        releaseIpcProcessHandles(helper);
        resolve();
      }, HELPER_SESSION_MONITOR_STOP_TIMEOUT_MS);

      helper.once('exit', () => {
        clearTimeout(timeout);
        this.stoppingHelpers.delete(helper);
        supervisor?.trip('stopped by companion');
        releaseIpcProcessHandles(helper);
        resolve();
      });

      this.writeControlLine('stop', helper);
      helper.stdin?.end();
      helper.kill();
    });
  }

  isActive(): boolean {
    return this.process !== null;
  }

  private async startInternal(): Promise<void> {
    const helperPath = resolveHelperPath();
    const helper = spawn(helperPath, ['--monitor-audio-sessions'], {
      env: buildSystemAudioHapticsHelperEnv(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.process = helper;
    this.stdoutBuffer = '';
    this.stderrBuffer = '';
    this.haveSnapshot = false;
    const supervisor = new IpcChannelSupervisor(helper, {
      onUnexpectedError: (error) => this.emit('error', error),
      onBroken: (reason) => {
        this.heartbeat.stop();
        if (reason.includes('broken pipe')) {
          companionIpcHealth.recordBrokenPipe();
        }
        const wasStoppedByCompanion = this.stoppingHelpers.has(helper);
        this.stoppingHelpers.delete(helper);
        if (this.process === helper) {
          this.process = null;
          this.supervisor = null;
          this.stdoutBuffer = '';
          this.stderrBuffer = '';
          this.haveSnapshot = false;
        }
        if (!wasStoppedByCompanion) {
          this.emit('status', `audio session monitor ${reason}`);
          if (!this.intentionallyStopped) {
            const delayMs = this.reconnectScheduler.schedule(
              () => {
                companionIpcHealth.recordReconnect();
                return this.start();
              },
              (err, attempt) => {
                const detail = err instanceof Error ? err.message : String(err);
                this.emit('status', `audio session monitor reconnect attempt ${attempt} failed: ${detail}`);
              },
              () => {
                this.emit('status', 'audio session monitor reconnect exhausted');
              }
            );
            if (delayMs !== null) {
              this.emit('status', `audio session monitor reconnecting in ${delayMs}ms`);
            }
          }
        }
      }
    });
    this.supervisor = supervisor;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let requestId = -1;
      const finish = (error?: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        if (requestId >= 0) {
          supervisor.requests.complete(requestId);
        }
        clearTimeout(timeout);
        if (error) {
          if (this.process === helper) {
            this.process = null;
            this.supervisor = null;
          }
          if (!helper.killed) {
            helper.kill();
          }
          releaseIpcProcessHandles(helper);
          reject(error);
        } else {
          this.reconnectScheduler.reset();
          this.heartbeat.start(
            () => this.writeControlLine('refresh', helper),
            (detail) => {
              this.emit('status', `audio session monitor ${detail}`);
              if (!helper.killed) {
                helper.kill();
              }
              supervisor.trip(detail);
            }
          );
          resolve();
        }
      };
      const timeout = setTimeout(() => {
        finish(new Error(`Audio haptics session monitor did not produce a snapshot within ${HELPER_SESSION_MONITOR_START_TIMEOUT_MS}ms.`));
      }, HELPER_SESSION_MONITOR_START_TIMEOUT_MS);
      requestId = supervisor.requests.track({
        reject: (err) => finish(err),
        timer: timeout
      });

      helper.stdout.on('data', (chunk: Buffer) => {
        this.processMonitorStdout(chunk, () => finish());
      });
      helper.stderr.on('data', (chunk: Buffer) => {
        this.processMonitorStderr(chunk);
      });
      helper.once('error', finish);
      helper.once('exit', (code, signal) => {
        const detail = this.stderrBuffer.trim() || `helper exited (${signal ?? code ?? 'unknown'})`;
        finish(new Error(`Audio haptics session monitor failed to start: ${detail}`));
      });
    });
  }

  private writeControlLine(line: string, helper = this.process): void {
    if (!helper || helper.stdin.destroyed || !helper.stdin.writable) {
      if (helper === this.process) {
        this.supervisor?.trip('stdin unavailable');
      }
      return;
    }
    try {
      helper.stdin.write(`${line}\n`, (error) => {
        if (error) {
          if (helper === this.process && this.supervisor?.handlePipeWriteError(error)) {
            return;
          }
          if (!isExpectedHelperPipeError(error)) {
            this.emit('error', error);
          }
        }
      });
    } catch (error) {
      if (helper === this.process && this.supervisor?.handlePipeWriteError(error)) {
        return;
      }
      if (!isExpectedHelperPipeError(error)) {
        this.emit('error', error);
      }
    }
  }

  private processMonitorStdout(chunk: Buffer, onSnapshot?: () => void): void {
    this.heartbeat.recordActivity();
    const framed = appendBoundedIpcLines(this.stdoutBuffer, chunk.toString('utf8'));
    this.stdoutBuffer = framed.nextBuffer;
    this.ingressMonitor.recordOversizeDrop(framed.droppedOversize);
    for (const line of framed.lines) {
      const checked = this.ingressMonitor.acceptLine<{ type?: unknown; sessions?: unknown }>(line);
      if (!checked.ok || !checked.payload) {
        continue;
      }
      const sessions = parseAudioHapticsSessionMonitorLine(line);
      if (!sessions) {
        continue;
      }
      this.sessions = sessions;
      this.haveSnapshot = true;
      this.emit('sessions', cloneAudioHapticsSessions(sessions));
      onSnapshot?.();
    }
  }

  private processMonitorStderr(chunk: Buffer): void {
    this.stderrBuffer = (this.stderrBuffer + chunk.toString('utf8')).slice(-HELPER_STDERR_MAX_CHARS);
    const lines = this.stderrBuffer.split(/\r?\n/);
    this.stderrBuffer = lines.pop() ?? '';
    for (const line of lines) {
      const text = line.trim();
      if (text) {
        this.emit('status', text);
      }
    }
  }
}

function normalizeSpeakerVolumePercent(percent: number): number {
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function normalizeTestHapticsGainPercent(percent: number): number {
  return Math.max(0, Math.min(200, Math.round(percent)));
}

function normalizeSystemAudioHapticsConfig(config: SystemAudioHapticsConfig): SystemAudioHapticsConfig {
  return {
    source: normalizeAudioReactiveHapticsSource(config.source),
    gainPercent: Math.max(0, Math.min(200, Math.round(config.gainPercent))),
    bassFocus: config.bassFocus === 'deep' || config.bassFocus === 'punchy' || config.bassFocus === 'wide'
      ? config.bassFocus
      : 'balanced',
    response: config.response === 'subtle' || config.response === 'strong'
      ? config.response
      : 'balanced',
    attack: config.attack === 'soft' || config.attack === 'fast' || config.attack === 'sharp'
      ? config.attack
      : 'balanced',
    release: config.release === 'tight' || config.release === 'smooth' || config.release === 'long'
      ? config.release
      : 'balanced'
  };
}

function parseAudioHapticsSessionMonitorLine(raw: string): AudioHapticsSession[] | null {
  const checked = validateIpcJsonLine<{ type?: unknown; sessions?: unknown }>(raw);
  if (!checked.ok || !checked.payload) {
    return null;
  }
  const message = checked.payload;
  if (message.type !== 'snapshot') {
    return null;
  }
  return normalizeAudioHapticsSessionArray(message.sessions);
}

function normalizeAudioHapticsSessionArray(parsed: unknown): AudioHapticsSession[] {
  if (!Array.isArray(parsed)) {
    return [];
  }
  const sessions: AudioHapticsSession[] = [];
  for (const value of parsed) {
    if (!value || typeof value !== 'object') {
      continue;
    }
    const candidate = value as Partial<AudioHapticsSession>;
    const processId = Number.isFinite(candidate.processId)
      ? Math.max(0, Math.round(candidate.processId!))
      : 0;
    const displayName = normalizeOptionalText(candidate.displayName);
    if (processId <= 0 || !displayName) {
      continue;
    }
    sessions.push({
      processId,
      displayName,
      executableName: normalizeOptionalText(candidate.executableName) ?? null,
      processPath: normalizeOptionalText(candidate.processPath) ?? null,
      iconPath: normalizeOptionalText(candidate.iconPath) ?? null,
      iconDataUrl: normalizeOptionalText(candidate.iconDataUrl) ?? null,
      sessionIdentifier: normalizeOptionalText(candidate.sessionIdentifier) ?? null,
      sessionInstanceIdentifier: normalizeOptionalText(candidate.sessionInstanceIdentifier) ?? null,
      state: normalizeOptionalText(candidate.state) ?? 'inactive',
      endpointName: normalizeOptionalText(candidate.endpointName) ?? '',
      isSelected: Boolean(candidate.isSelected)
    });
  }
  return sessions;
}

function cloneAudioHapticsSessions(sessions: AudioHapticsSession[]): AudioHapticsSession[] {
  return sessions.map((session) => ({ ...session }));
}

function normalizeAudioReactiveHapticsSource(source: AudioReactiveHapticsSource | undefined): AudioReactiveHapticsSource {
  if (source === 'controller-audio' || source === 'system-audio') {
    return source;
  }
  const appSource = audioReactiveHapticsAppSource(source);
  if (!appSource) {
    return 'system-audio';
  }
  const processId = Number.isFinite(appSource.processId) ? Math.max(0, Math.round(appSource.processId)) : 0;
  return {
    kind: 'app-session',
    processId,
    displayName: normalizeOptionalText(appSource.displayName),
    executableName: normalizeOptionalText(appSource.executableName),
    processPath: normalizeOptionalText(appSource.processPath),
    sessionIdentifier: normalizeOptionalText(appSource.sessionIdentifier),
    sessionInstanceIdentifier: normalizeOptionalText(appSource.sessionInstanceIdentifier)
  };
}

function audioReactiveHapticsAppSource(source: AudioReactiveHapticsSource | undefined) {
  return source && typeof source === 'object' && source.kind === 'app-session'
    ? source
    : null;
}

function audioReactiveHapticsSourceKey(source: AudioReactiveHapticsSource): string {
  const appSource = audioReactiveHapticsAppSource(source);
  if (!appSource) {
    return source === 'controller-audio' ? 'controller-audio' : 'system-audio';
  }
  if (appSource.processPath) {
    return `app-path:${appSource.processPath.toLowerCase()}`;
  }
  if (appSource.executableName) {
    return `app-exe:${appSource.executableName.toLowerCase()}`;
  }
  return `app-pid:${Math.max(0, Math.round(appSource.processId))}`;
}

function normalizeOptionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isExpectedHelperPipeError(error: unknown): boolean {
  return isBrokenPipeError(error);
}

function parseCaptureUnavailableReason(line: string): AudioHelperStartFailureReason | null {
  if (!line.startsWith(HELPER_CAPTURE_UNAVAILABLE_PREFIX)) {
    return null;
  }
  if (
    line.includes('reason=device-in-use')
    || line.includes('reason=exclusive-mode-not-allowed')
  ) {
    return 'device-in-use';
  }
  if (line.includes('reason=device-invalidated')) {
    return 'device-invalidated';
  }
  if (line.includes('reason=unsupported-format')) {
    return 'unsupported-format';
  }
  if (line.includes('reason=bulk-pcm-unavailable')) {
    return 'bulk-pcm-unavailable';
  }
  if (
    line.includes('reason=app-session-unavailable')
    || line.includes('reason=app-loopback-unavailable')
    || line.includes('reason=app-loopback-timeout')
  ) {
    return 'app-session-unavailable';
  }
  return 'helper-exit';
}

function audioHelperStartFailureMessage(reason: AudioHelperStartFailureReason): string {
  switch (reason) {
    case 'device-in-use':
      return 'DualSense audio endpoint is in exclusive use by another application.';
    case 'device-invalidated':
      return 'DualSense audio endpoint changed while audio helper capture was starting.';
    case 'unsupported-format':
      return 'DualSense raw PCM capture endpoint format is not usable by Windows. Re-enumerate or clean stale DualSense audio devices.';
    case 'bulk-pcm-unavailable':
      return 'DS5 Bridge WinUSB PCM pipe is unavailable. Re-enumerate or clean stale DS5 Bridge devices.';
    case 'app-session-unavailable':
      return 'Selected audio app is not available for haptics yet.';
    case 'start-timeout':
      return `Audio helper did not start recording within ${HELPER_START_TIMEOUT_MS}ms.`;
    case 'start-cancelled':
      return 'Audio helper startup was cancelled.';
    case 'helper-exit':
      return 'Audio helper exited before recording started.';
  }
}

function buildSystemAudioHapticsHelperEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  env[DEBUG_ENV.audioHelperDiagnostics] ??= CompanionDebugConfig.audioHelperDiagnosticsEnabled ? '1' : '0';
  return env;
}

function assertWindowsAudioHelperSupported(): void {
  if (process.platform !== 'win32') {
    throw new Error('Windows AudioHelper (WASAPI) is only available on Windows.');
  }
}

async function runAudioHelperCommand(
  args: string[],
  timeoutMs = HELPER_COMMAND_TIMEOUT_MS
): Promise<{ stdout: string; stderr: string }> {
  assertWindowsAudioHelperSupported();
  const commands = resolveAudioHelperCommands(args);
  let lastError: Error | null = null;
  for (const command of commands) {
    try {
      return await runAudioHelperCommandOnce(command.command, command.args, timeoutMs);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError ?? new Error('Audio helper command failed.');
}

function runAudioHelperCommandOnce(
  command: string,
  args: string[],
  timeoutMs: number
): Promise<{ stdout: string; stderr: string }> {
  const startedAtMs = Date.now();
  const helper = spawn(command, args, {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      releaseIpcProcessHandles(helper);
      if (error) {
        if (!helper.killed) {
          helper.kill();
        }
        reject(error);
      } else {
        companionIpcHealth.recordRoundTripMs(Date.now() - startedAtMs);
        resolve({ stdout, stderr });
      }
    };
    const timeout = setTimeout(() => {
      finish(new Error(`Audio helper command timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    helper.stdout.on('data', (chunk: Buffer) => {
      stdout = (stdout + chunk.toString('utf8')).slice(-HELPER_STDERR_MAX_CHARS);
    });
    helper.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-HELPER_STDERR_MAX_CHARS);
    });
    helper.on('error', (error) => finish(error));
    helper.on('exit', (code, signal) => {
      if (code === 0) {
        finish();
        return;
      }
      const detail = stderr.trim() || `helper exited (${signal ?? code ?? 'unknown'})`;
      finish(new Error(detail));
    });
  });
}

function parseDefaultRenderEndpointStatus(stdout: string): DefaultRenderEndpointStatus {
  const text = stdout.trim();
  if (!text) {
    throw new Error('Audio helper did not report the default render endpoint.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Audio helper reported invalid default render endpoint status.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Audio helper reported invalid default render endpoint status.');
  }
  const value = parsed as Partial<DefaultRenderEndpointStatus>;
  return {
    deviceName: typeof value.deviceName === 'string' ? value.deviceName : '',
    isBridgeEndpoint: Boolean(value.isBridgeEndpoint)
  };
}

async function waitForHelperRecordingStarted(
  helper: ChildProcessWithoutNullStreams,
  onStatus: (line: string) => void
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let stderr = '';
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      if (error) {
        if (!helper.killed) {
          helper.kill();
        }
        reject(error);
      } else {
        resolve();
      }
    };
    const timeout = setTimeout(() => {
      finish(new AudioHelperStartError(
        `Audio helper did not start recording within ${HELPER_START_TIMEOUT_MS}ms.`,
        'start-timeout'
      ));
    }, HELPER_START_TIMEOUT_MS);

    helper.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      const lines = stderr.split(/\r?\n/);
      stderr = lines.pop() ?? '';
      for (const line of lines) {
        const text = line.trim();
        if (!text) {
          continue;
        }
        onStatus(text);
        if (text.includes(HELPER_RECORDING_STARTED_MESSAGE)) {
          finish();
          continue;
        }
        const reason = parseCaptureUnavailableReason(text);
        if (reason) {
          finish(new AudioHelperStartError(
            audioHelperStartFailureMessage(reason),
            reason
          ));
        }
      }
    });
    helper.once('exit', (code, signal) => {
      finish(new AudioHelperStartError(
        `Audio helper exited before recording started: helper exited (${signal ?? code ?? 'unknown'}).`,
        'helper-exit'
      ));
    });
  });
}

export async function playBridgeSpeakerTestTone(
  speakerVolumePercent = 100,
  hostPersonaMode: HostPersonaMode = 'dualsense'
): Promise<void> {
  const helperPath = resolveHelperPath();
  const testAudioPath = resolveHelperTestAudioPath(helperPath);
  const helper = spawn(helperPath, [
    '--play-test-tone',
    ...bridgePersonaArgs(hostPersonaMode),
    ...bridgeTargetArgs(),
    '--test-audio-path',
    testAudioPath,
    '--speaker-volume',
    `${normalizeSpeakerVolumePercent(speakerVolumePercent)}`
  ], {
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe']
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let stderr = '';
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    const timeout = setTimeout(() => {
      if (!helper.killed) {
        helper.kill('SIGKILL');
      }
      finish(new Error('Speaker test helper timed out.'));
    }, HELPER_TEST_TONE_TIMEOUT_MS);

    helper.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > HELPER_STDERR_MAX_CHARS) {
        stderr = stderr.slice(-HELPER_STDERR_MAX_CHARS);
      }
    });
    helper.on('error', (error) => finish(error));
    helper.on('exit', (code, signal) => {
      if (code === 0) {
        finish();
        return;
      }
      const detail = stderr.trim() || `helper exited (${signal ?? code ?? 'unknown'})`;
      finish(new Error(detail));
    });
  });
}

export async function playBridgeHapticsTestPattern(
  hapticsGainPercent = 100,
  hostPersonaMode: HostPersonaMode = 'dualsense'
): Promise<void> {
  const helperPath = resolveHelperPath();
  const helper = spawn(helperPath, [
    '--play-test-haptics',
    ...bridgePersonaArgs(hostPersonaMode),
    ...bridgeTargetArgs(),
    '--haptics-gain',
    `${normalizeTestHapticsGainPercent(hapticsGainPercent)}`
  ], {
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe']
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let stderr = '';
    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    const timeout = setTimeout(() => {
      if (!helper.killed) {
        helper.kill('SIGKILL');
      }
      finish(new Error('Haptics test helper timed out.'));
    }, HELPER_TEST_TONE_TIMEOUT_MS);

    helper.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > HELPER_STDERR_MAX_CHARS) {
        stderr = stderr.slice(-HELPER_STDERR_MAX_CHARS);
      }
    });
    helper.on('error', (error) => finish(error));
    helper.on('exit', (code, signal) => {
      if (code === 0) {
        finish();
        return;
      }
      const detail = stderr.trim() || `helper exited (${signal ?? code ?? 'unknown'})`;
      finish(new Error(detail));
    });
  });
}

export async function getDefaultRenderEndpointStatus(): Promise<DefaultRenderEndpointStatus> {
  const result = await runAudioHelperCommand(
    ['--default-render-status', ...bridgeTargetArgs()],
    HELPER_ENDPOINT_ENUMERATION_TIMEOUT_MS
  );
  return parseDefaultRenderEndpointStatus(result.stdout);
}

export async function setDefaultRenderBridgeEndpoint(mode: HostPersonaMode): Promise<void> {
  await runAudioHelperCommand([
    '--set-default-render-bridge',
    '--bridge-persona',
    mode,
    ...bridgeTargetArgs()
  ], HELPER_ENDPOINT_ENUMERATION_TIMEOUT_MS);
}

export class MicKeepaliveEngine extends EventEmitter {
  private process: ChildProcess | null = null;
  private starting: Promise<void> | null = null;
  private activeBridgeTargetKey = '';

  async start(): Promise<void> {
    if (this.process && this.activeBridgeTargetKey === bridgeTargetKey()) {
      return;
    }
    if (this.process) {
      await this.stop();
    }
    if (this.starting) {
      return this.starting;
    }

    this.starting = this.startInternal().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  async stop(): Promise<void> {
    const helper = this.process;
    this.process = null;
    if (!helper) {
      return;
    }

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (!helper.killed) {
          helper.kill('SIGKILL');
        }
        resolve();
      }, 500);

      helper.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });

      helper.stdin?.end();
      helper.kill();
    });
  }

  isActive(): boolean {
    return this.process !== null;
  }

  private async startInternal(): Promise<void> {
    const helperPath = resolveHelperPath();
    this.activeBridgeTargetKey = bridgeTargetKey();
    const helper = spawn(helperPath, [
      '--mic-keepalive-only',
      '--mic-device-name',
      'DS5 Bridge',
      ...bridgeTargetArgs()
    ], {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'pipe']
    });

    this.process = helper;
    helper.stdin?.on('error', () => undefined);
    helper.stderr.on('error', () => undefined);
    helper.stderr.on('data', (chunk: Buffer) => {
      this.emit('status', chunk.toString('utf8').trim());
    });
    helper.on('error', (error) => this.emit('error', error));
    helper.on('exit', (code, signal) => {
      if (this.process === helper) {
        this.process = null;
        this.emit('status', `mic keepalive helper exited (${signal ?? code ?? 'unknown'})`);
      }
    });
  }
}

export function resolveAudioHelperPath(): string {
  const packagedCandidate = process.resourcesPath ? path.join(process.resourcesPath, HELPER_RELATIVE_PATH) : null;
  const devCandidates = [
    path.resolve(process.cwd(), DEV_HELPER_RELATIVE_PATH),
    path.resolve(__dirname, '..', '..', '..', DEV_HELPER_RELATIVE_PATH)
  ];
  const candidates = [
    packagedCandidate,
    ...(isDevelopmentRuntime() ? devCandidates : [])
  ].filter((candidate): candidate is string => Boolean(candidate));

  const helperPath = candidates.find((candidate) => existsSync(candidate));
  if (!helperPath) {
    throw new Error('Audio helper is missing. Run npm run build:audio-helper from companion/.');
  }
  return helperPath;
}

export function resolveAudioHelperCommands(args: string[]): AudioHelperCommand[] {
  const helperPath = resolveAudioHelperPath();
  const commands: AudioHelperCommand[] = [{
    command: helperPath,
    args,
    label: helperPath
  }];
  for (const dllPath of audioHelperDllFallbackCandidates(helperPath)) {
    commands.push({
      command: 'dotnet',
      args: [dllPath, ...args],
      label: `dotnet ${dllPath}`
    });
  }
  return commands;
}

function resolveHelperPath(): string {
  assertWindowsAudioHelperSupported();
  return resolveAudioHelperPath();
}

function audioHelperDllFallbackCandidates(helperPath: string): string[] {
  const seen = new Set<string>();
  const candidates = [
    path.join(path.dirname(helperPath), 'AudioHelper.dll'),
    ...audioHelperBuildDllFallbackCandidates(helperPath)
  ];
  return candidates.filter((candidate) => {
    const normalized = path.normalize(candidate).toLowerCase();
    if (seen.has(normalized) || !existsSync(candidate)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}

function audioHelperBuildDllFallbackCandidates(helperPath: string): string[] {
  const binDirectory = path.resolve(path.dirname(helperPath), '..', '..');
  const candidates: string[] = [];
  for (const configuration of ['Release', 'Debug']) {
    const configurationDirectory = path.join(binDirectory, configuration);
    for (const targetFramework of safeReadDirectory(configurationDirectory)) {
      if (!targetFramework.startsWith('net')) {
        continue;
      }
      candidates.push(
        path.join(configurationDirectory, targetFramework, 'win-x64', 'AudioHelper.dll'),
        path.join(configurationDirectory, targetFramework, 'AudioHelper.dll')
      );
    }
  }
  return candidates;
}

function safeReadDirectory(directoryPath: string): string[] {
  try {
    return readdirSync(directoryPath);
  } catch {
    return [];
  }
}

function resolveHelperTestAudioPath(helperPath: string): string {
  const candidates = [
    path.join(path.dirname(helperPath), HELPER_TEST_AUDIO_FILE),
    ...(isDevelopmentRuntime()
      ? [
          path.resolve(process.cwd(), 'src', 'renderer', 'assets', HELPER_TEST_AUDIO_FILE),
          path.resolve(__dirname, '..', '..', '..', 'src', 'renderer', 'assets', HELPER_TEST_AUDIO_FILE)
        ]
      : [])
  ];

  const audioPath = candidates.find((candidate) => existsSync(candidate));
  if (!audioPath) {
    throw new Error(`Speaker test audio is missing: ${HELPER_TEST_AUDIO_FILE}`);
  }
  return audioPath;
}

function isDevelopmentRuntime(): boolean {
  const processWithElectronFlags = process as NodeJS.Process & { defaultApp?: boolean };
  return Boolean(processWithElectronFlags.defaultApp)
    || process.env.NODE_ENV === 'development'
    || process.env.VITEST === 'true';
}
