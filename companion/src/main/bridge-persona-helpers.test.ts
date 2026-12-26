import { describe, expect, it } from 'vitest';
import {
  controllerBatteryText,
  hostPersonaModeLabel,
  normalizeHostPersonaMode,
  pathShowsOtherHostPersona
} from './bridge-persona-helpers';

describe('bridge-persona-helpers', () => {
  it('normalizes and labels host persona modes', () => {
    expect(normalizeHostPersonaMode('dualsense')).toBe('dualsense');
    expect(normalizeHostPersonaMode('dualsense-edge')).toBe('dualsense-edge');
    expect(normalizeHostPersonaMode('ds4')).toBe('ds4');
    expect(normalizeHostPersonaMode('xbox')).toBe('xbox');

    expect(hostPersonaModeLabel('dualsense')).toBe('DualSense');
    expect(hostPersonaModeLabel('dualsense-edge')).toBe('DualSense Edge');
    expect(hostPersonaModeLabel('ds4')).toBe('DualShock 4');
    expect(hostPersonaModeLabel('xbox')).toBe('Xbox Controller');
  });

  it('detects device paths belonging to another persona', () => {
    expect(pathShowsOtherHostPersona('\\\\?\\usb#vid_054c&pid_0ce6#...', 'xbox')).toBe(true);
    expect(pathShowsOtherHostPersona('\\\\?\\usb#vid_054c&pid_0ce6#...', 'dualsense')).toBe(false);
    expect(pathShowsOtherHostPersona('\\\\?\\usb#vid_1209&pid_db08#...', 'dualsense')).toBe(false);
    expect(pathShowsOtherHostPersona(null, 'dualsense')).toBe(false);
  });

  it('formats controller battery status text', () => {
    expect(controllerBatteryText(80, 0x00)).toBe('80%');
    expect(controllerBatteryText(80, 0x01)).toBe('80% (charging)');
    expect(controllerBatteryText(100, 0x02)).toBe('100% (connected to power)');
  });
});
