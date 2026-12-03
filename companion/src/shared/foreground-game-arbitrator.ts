/**
 * Deterministic multi-instance game arbitrator based on the foreground window
 * with temporal hysteresis (1.5-2.0 s) to prevent profile flicker during rapid Alt-Tab.
 */

export const MIN_SWITCH_HYSTERESIS_MS = 1500;
export const MAX_SWITCH_HYSTERESIS_MS = 2000;
export const DEFAULT_SWITCH_HYSTERESIS_MS = 1750;

export interface RunningGameCandidate {
  profileId: string;
  processId: number;
  executableName: string;
  isForeground: boolean;
  startedAtMs?: number;
}

export interface ArbitrationDecision {
  activeCandidate: RunningGameCandidate | null;
  pendingCandidate: RunningGameCandidate | null;
  switched: boolean;
  reason:
    | 'none-running'
    | 'initial-foreground'
    | 'initial-fallback'
    | 'retained-active'
    | 'hysteresis-pending'
    | 'hysteresis-committed'
    | 'active-exited-fallback';
}

function isSameCandidate(a: RunningGameCandidate, b: RunningGameCandidate): boolean {
  return a.processId === b.processId && a.profileId === b.profileId;
}

function pickDeterministicFallback(candidates: ReadonlyArray<RunningGameCandidate>): RunningGameCandidate {
  return [...candidates].sort((a, b) => {
    const startDiff = (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0);
    if (startDiff !== 0) return startDiff;
    if (a.processId !== b.processId) return a.processId - b.processId;
    return a.profileId.localeCompare(b.profileId);
  })[0]!;
}

export class ForegroundGameArbitrator {
  private readonly hysteresisMs: number;
  private active: RunningGameCandidate | null = null;
  private pending: RunningGameCandidate | null = null;
  private pendingSinceMs: number | null = null;

  constructor(hysteresisMs = DEFAULT_SWITCH_HYSTERESIS_MS) {
    this.hysteresisMs = Math.min(
      MAX_SWITCH_HYSTERESIS_MS,
      Math.max(MIN_SWITCH_HYSTERESIS_MS, Math.round(hysteresisMs))
    );
  }

  get configuredHysteresisMs(): number {
    return this.hysteresisMs;
  }

  get currentActive(): RunningGameCandidate | null {
    return this.active;
  }

  reset(): void {
    this.active = null;
    this.pending = null;
    this.pendingSinceMs = null;
  }

  evaluate(candidates: ReadonlyArray<RunningGameCandidate>, nowMs: number): ArbitrationDecision {
    if (candidates.length === 0) {
      const hadActive = this.active !== null;
      this.reset();
      return {
        activeCandidate: null,
        pendingCandidate: null,
        switched: hadActive,
        reason: 'none-running'
      };
    }

    const foregroundCandidates = candidates.filter((c) => c.isForeground);
    const foreground = foregroundCandidates.length > 0 ? pickDeterministicFallback(foregroundCandidates) : null;

    if (!this.active) {
      const chosen = foreground ?? pickDeterministicFallback(candidates);
      this.active = chosen;
      this.pending = null;
      this.pendingSinceMs = null;
      return {
        activeCandidate: chosen,
        pendingCandidate: null,
        switched: true,
        reason: foreground ? 'initial-foreground' : 'initial-fallback'
      };
    }

    const activeStillRunning = candidates.find((c) => isSameCandidate(c, this.active!)) ?? null;
    if (!activeStillRunning) {
      const chosen = foreground ?? pickDeterministicFallback(candidates);
      this.active = chosen;
      this.pending = null;
      this.pendingSinceMs = null;
      return {
        activeCandidate: chosen,
        pendingCandidate: null,
        switched: true,
        reason: 'active-exited-fallback'
      };
    }

    // Active game is still running. Update reference and check foreground.
    this.active = activeStillRunning;

    if (!foreground || isSameCandidate(foreground, activeStillRunning)) {
      this.pending = null;
      this.pendingSinceMs = null;
      return {
        activeCandidate: activeStillRunning,
        pendingCandidate: null,
        switched: false,
        reason: 'retained-active'
      };
    }

    // Another game is in foreground: apply temporal hysteresis.
    if (!this.pending || !isSameCandidate(this.pending, foreground) || this.pendingSinceMs === null) {
      this.pending = foreground;
      this.pendingSinceMs = nowMs;
      return {
        activeCandidate: activeStillRunning,
        pendingCandidate: foreground,
        switched: false,
        reason: 'hysteresis-pending'
      };
    }

    if (nowMs - this.pendingSinceMs >= this.hysteresisMs) {
      this.active = foreground;
      this.pending = null;
      this.pendingSinceMs = null;
      return {
        activeCandidate: foreground,
        pendingCandidate: null,
        switched: true,
        reason: 'hysteresis-committed'
      };
    }

    return {
      activeCandidate: activeStillRunning,
      pendingCandidate: foreground,
      switched: false,
      reason: 'hysteresis-pending'
    };
  }
}
