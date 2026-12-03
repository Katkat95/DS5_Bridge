/**
 * Adaptive cadence scheduler for passive game detection.
 * Lengthens polling intervals when the PC is idle, screen-locked, or suspended
 * via Electron's powerMonitor, and restores normal cadence on resume/unlock/activity.
 */

export type DetectionPowerState = 'active' | 'idle' | 'locked' | 'suspended';

export interface AdaptiveDetectionOptions {
  activeIntervalMs?: number;
  idleIntervalMs?: number;
  lockedIntervalMs?: number;
  suspendedIntervalMs?: number;
  idleThresholdSeconds?: number;
}

export interface PowerMonitorLike {
  on(event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen', listener: () => void): void;
  removeListener?(event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen', listener: () => void): void;
  off?(event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen', listener: () => void): void;
  getSystemIdleTime?(): number;
}

export const DEFAULT_ACTIVE_DETECTION_INTERVAL_MS = 3000;
export const DEFAULT_IDLE_DETECTION_INTERVAL_MS = 15000;
export const DEFAULT_LOCKED_DETECTION_INTERVAL_MS = 30000;
export const DEFAULT_SUSPENDED_DETECTION_INTERVAL_MS = 60000;
export const DEFAULT_IDLE_THRESHOLD_SECONDS = 60;

export class AdaptiveDetectionScheduler {
  private readonly activeIntervalMs: number;
  private readonly idleIntervalMs: number;
  private readonly lockedIntervalMs: number;
  private readonly suspendedIntervalMs: number;
  private readonly idleThresholdSeconds: number;

  private isSuspended = false;
  private isLocked = false;
  private idleSeconds = 0;

  constructor(options: AdaptiveDetectionOptions = {}) {
    this.activeIntervalMs = Math.max(500, options.activeIntervalMs ?? DEFAULT_ACTIVE_DETECTION_INTERVAL_MS);
    this.idleIntervalMs = Math.max(this.activeIntervalMs, options.idleIntervalMs ?? DEFAULT_IDLE_DETECTION_INTERVAL_MS);
    this.lockedIntervalMs = Math.max(this.idleIntervalMs, options.lockedIntervalMs ?? DEFAULT_LOCKED_DETECTION_INTERVAL_MS);
    this.suspendedIntervalMs = Math.max(this.lockedIntervalMs, options.suspendedIntervalMs ?? DEFAULT_SUSPENDED_DETECTION_INTERVAL_MS);
    this.idleThresholdSeconds = Math.max(5, options.idleThresholdSeconds ?? DEFAULT_IDLE_THRESHOLD_SECONDS);
  }

  get state(): DetectionPowerState {
    if (this.isSuspended) return 'suspended';
    if (this.isLocked) return 'locked';
    if (this.idleSeconds >= this.idleThresholdSeconds) return 'idle';
    return 'active';
  }

  get currentIntervalMs(): number {
    switch (this.state) {
      case 'suspended':
        return this.suspendedIntervalMs;
      case 'locked':
        return this.lockedIntervalMs;
      case 'idle':
        return this.idleIntervalMs;
      case 'active':
      default:
        return this.activeIntervalMs;
    }
  }

  get shouldPauseDetection(): boolean {
    return this.isSuspended;
  }

  setSuspended(suspended: boolean): boolean {
    const prev = this.currentIntervalMs;
    this.isSuspended = suspended;
    return this.currentIntervalMs !== prev;
  }

  setLocked(locked: boolean): boolean {
    const prev = this.currentIntervalMs;
    this.isLocked = locked;
    return this.currentIntervalMs !== prev;
  }

  updateIdleSeconds(idleSeconds: number): boolean {
    const prev = this.currentIntervalMs;
    this.idleSeconds = Number.isFinite(idleSeconds) ? Math.max(0, idleSeconds) : 0;
    return this.currentIntervalMs !== prev;
  }

  bindPowerMonitor(
    powerMonitor: PowerMonitorLike,
    onCadenceChanged?: (intervalMs: number, state: DetectionPowerState) => void
  ): () => void {
    const notify = () => onCadenceChanged?.(this.currentIntervalMs, this.state);

    const onSuspend = () => {
      if (this.setSuspended(true)) notify();
    };
    const onResume = () => {
      const a = this.setSuspended(false);
      const b = this.updateIdleSeconds(0);
      if (a || b) notify();
    };
    const onLock = () => {
      if (this.setLocked(true)) notify();
    };
    const onUnlock = () => {
      const a = this.setLocked(false);
      const b = this.updateIdleSeconds(0);
      if (a || b) notify();
    };

    powerMonitor.on('suspend', onSuspend);
    powerMonitor.on('resume', onResume);
    powerMonitor.on('lock-screen', onLock);
    powerMonitor.on('unlock-screen', onUnlock);

    return () => {
      const detach = (
        event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen',
        fn: () => void
      ) => {
        if (powerMonitor.off) {
          powerMonitor.off(event, fn);
        } else if (powerMonitor.removeListener) {
          powerMonitor.removeListener(event, fn);
        }
      };

      detach('suspend', onSuspend);
      detach('resume', onResume);
      detach('lock-screen', onLock);
      detach('unlock-screen', onUnlock);
    };
  }
}
