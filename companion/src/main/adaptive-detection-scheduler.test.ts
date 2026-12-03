import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  AdaptiveDetectionScheduler,
  DEFAULT_ACTIVE_DETECTION_INTERVAL_MS,
  DEFAULT_IDLE_DETECTION_INTERVAL_MS,
  DEFAULT_LOCKED_DETECTION_INTERVAL_MS,
  DEFAULT_SUSPENDED_DETECTION_INTERVAL_MS
} from './adaptive-detection-scheduler';

describe('AdaptiveDetectionScheduler', () => {
  it('lengthens cadence on idle, lock-screen, and suspend and restores on resume/unlock', () => {
    const scheduler = new AdaptiveDetectionScheduler();
    const emitter = new EventEmitter();
    const onChange = vi.fn();

    const unbind = scheduler.bindPowerMonitor(emitter, onChange);

    expect(scheduler.state).toBe('active');
    expect(scheduler.currentIntervalMs).toBe(DEFAULT_ACTIVE_DETECTION_INTERVAL_MS);
    expect(scheduler.shouldPauseDetection).toBe(false);

    // PC becomes idle
    expect(scheduler.updateIdleSeconds(65)).toBe(true);
    expect(scheduler.state).toBe('idle');
    expect(scheduler.currentIntervalMs).toBe(DEFAULT_IDLE_DETECTION_INTERVAL_MS);

    // Screen locked -> even longer interval
    emitter.emit('lock-screen');
    expect(scheduler.state).toBe('locked');
    expect(scheduler.currentIntervalMs).toBe(DEFAULT_LOCKED_DETECTION_INTERVAL_MS);

    // System suspended -> longest interval & pause flag
    emitter.emit('suspend');
    expect(scheduler.state).toBe('suspended');
    expect(scheduler.currentIntervalMs).toBe(DEFAULT_SUSPENDED_DETECTION_INTERVAL_MS);
    expect(scheduler.shouldPauseDetection).toBe(true);

    // Resume & unlock -> back to active cadence
    emitter.emit('resume');
    emitter.emit('unlock-screen');
    expect(scheduler.state).toBe('active');
    expect(scheduler.currentIntervalMs).toBe(DEFAULT_ACTIVE_DETECTION_INTERVAL_MS);
    expect(scheduler.shouldPauseDetection).toBe(false);
    expect(onChange).toHaveBeenCalled();

    unbind();
    emitter.emit('suspend');
    expect(scheduler.state).toBe('active');
  });
});
