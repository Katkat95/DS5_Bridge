/**
 * Monitors the tracked game process (via IsProcessAlive / executable presence)
 * and triggers automatic restoration to the default profile plus adaptive
 * trigger reset (093) on clean or abrupt process termination.
 */

export interface TrackedGameProcess {
  profileId: string;
  processId: number | null;
  executableName: string | null;
}

export interface GameExitEvaluationResult {
  exited: boolean;
  profileId: string | null;
  processId: number | null;
  restoredDefaultProfile: boolean;
  triggerResetSent: boolean;
}

export interface EvaluateLivenessOptions {
  isProcessAlive?: (pid: number) => boolean;
  isExecutableRunning?: (executableName: string) => boolean;
  onRestoreDefaultProfile: () => Promise<void>;
  onResetAdaptiveTriggers: () => Promise<void>;
}

export function defaultIsProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    // EPERM means the process exists but we lack permission to signal it.
    return code === 'EPERM';
  }
}

export class TrackedGameExitGuard {
  private tracked: TrackedGameProcess | null = null;

  get current(): TrackedGameProcess | null {
    return this.tracked;
  }

  track(profileId: string, processId: number | null, executableName: string | null): void {
    this.tracked = {
      profileId,
      processId: processId !== null && Number.isInteger(processId) && processId > 0 ? processId : null,
      executableName: executableName?.trim() || null
    };
  }

  clear(): void {
    this.tracked = null;
  }

  async evaluateLiveness(options: EvaluateLivenessOptions): Promise<GameExitEvaluationResult> {
    const current = this.tracked;
    if (!current) {
      return {
        exited: false,
        profileId: null,
        processId: null,
        restoredDefaultProfile: false,
        triggerResetSent: false
      };
    }

    const checkAlive = options.isProcessAlive ?? defaultIsProcessAlive;
    let stillAlive = false;

    if (current.processId !== null) {
      stillAlive = checkAlive(current.processId);
    } else if (current.executableName && options.isExecutableRunning) {
      stillAlive = options.isExecutableRunning(current.executableName);
    } else {
      // No verifiable handle; keep tracking until explicitly cleared.
      stillAlive = true;
    }

    if (stillAlive) {
      return {
        exited: false,
        profileId: current.profileId,
        processId: current.processId,
        restoredDefaultProfile: false,
        triggerResetSent: false
      };
    }

    this.tracked = null;
    let restoredDefaultProfile = false;
    let triggerResetSent = false;

    try {
      await options.onRestoreDefaultProfile();
      restoredDefaultProfile = true;
    } catch {
      // Best-effort restore; still attempt trigger reset.
    }

    try {
      await options.onResetAdaptiveTriggers();
      triggerResetSent = true;
    } catch {
      // Best-effort trigger reset.
    }

    return {
      exited: true,
      profileId: current.profileId,
      processId: current.processId,
      restoredDefaultProfile,
      triggerResetSent
    };
  }
}
