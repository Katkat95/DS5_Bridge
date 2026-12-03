import { describe, expect, it, vi } from 'vitest';
import { defaultIsProcessAlive, TrackedGameExitGuard } from './tracked-game-exit-guard';

describe('TrackedGameExitGuard', () => {
  it('retains active profile while tracked PID is alive', async () => {
    const guard = new TrackedGameExitGuard();
    guard.track('elden-ring', 4242, 'eldenring.exe');

    const onRestoreDefaultProfile = vi.fn(async () => {});
    const onResetAdaptiveTriggers = vi.fn(async () => {});

    const result = await guard.evaluateLiveness({
      isProcessAlive: (pid) => pid === 4242,
      onRestoreDefaultProfile,
      onResetAdaptiveTriggers
    });

    expect(result.exited).toBe(false);
    expect(onRestoreDefaultProfile).not.toHaveBeenCalled();
    expect(onResetAdaptiveTriggers).not.toHaveBeenCalled();
    expect(guard.current?.profileId).toBe('elden-ring');
  });

  it('restores default profile and emits trigger reset 093 on clean or abrupt exit', async () => {
    const guard = new TrackedGameExitGuard();
    guard.track('cyberpunk-2077', 9001, 'Cyberpunk2077.exe');

    const onRestoreDefaultProfile = vi.fn(async () => {});
    const onResetAdaptiveTriggers = vi.fn(async () => {});

    // Process terminates (crash / taskkill / clean exit -> IsProcessAlive returns false)
    const result = await guard.evaluateLiveness({
      isProcessAlive: () => false,
      onRestoreDefaultProfile,
      onResetAdaptiveTriggers
    });

    expect(result.exited).toBe(true);
    expect(result.profileId).toBe('cyberpunk-2077');
    expect(result.processId).toBe(9001);
    expect(result.restoredDefaultProfile).toBe(true);
    expect(result.triggerResetSent).toBe(true);
    expect(onRestoreDefaultProfile).toHaveBeenCalledTimes(1);
    expect(onResetAdaptiveTriggers).toHaveBeenCalledTimes(1);
    expect(guard.current).toBeNull();
  });

  it('still emits trigger reset even if profile restore throws, and validates defaultIsProcessAlive', async () => {
    const guard = new TrackedGameExitGuard();
    guard.track('hades-2', null, 'Hades2.exe');

    const onRestoreDefaultProfile = vi.fn(async () => {
      throw new Error('transient restore error');
    });
    const onResetAdaptiveTriggers = vi.fn(async () => {});

    const result = await guard.evaluateLiveness({
      isExecutableRunning: () => false,
      onRestoreDefaultProfile,
      onResetAdaptiveTriggers
    });

    expect(result.exited).toBe(true);
    expect(result.restoredDefaultProfile).toBe(false);
    expect(result.triggerResetSent).toBe(true);
    expect(onResetAdaptiveTriggers).toHaveBeenCalledTimes(1);

    expect(defaultIsProcessAlive(process.pid)).toBe(true);
    expect(defaultIsProcessAlive(-1)).toBe(false);
  });
});
