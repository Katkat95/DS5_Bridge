import { describe, expect, it } from 'vitest';
import {
  batteryStatusTone,
  estimateDualSenseBatteryMinutes,
  formatBatteryEstimate
} from './battery-estimate';

const activeSettings = {
  lightbarEnabled: true,
  lightbarBrightnessPercent: 100,
  hapticsEnabled: true,
  speakerEnabled: true,
  adaptiveTriggersEnabled: true
};

const quietSettings = {
  lightbarEnabled: false,
  lightbarBrightnessPercent: 0,
  hapticsEnabled: false,
  speakerEnabled: false,
  adaptiveTriggersEnabled: false
};

describe('battery-estimate', () => {
  it('computes status tone from percent and power state', () => {
    expect(batteryStatusTone(null, 0)).toBe('idle');
    expect(batteryStatusTone(8, 0)).toBe('bad');
    expect(batteryStatusTone(18, 0)).toBe('warn');
    expect(batteryStatusTone(75, 0)).toBe('good');
    expect(batteryStatusTone(5, 0x01)).toBe('good');
  });

  it('returns null when charging or external power is active', () => {
    expect(estimateDualSenseBatteryMinutes(80, activeSettings, {
      controllerType: 'dualsense',
      rawPowerState: 0x01,
      quietModeEnabled: false
    })).toBeNull();
    expect(estimateDualSenseBatteryMinutes(100, activeSettings, {
      controllerType: 'dualsense',
      rawPowerState: 0x02,
      quietModeEnabled: false
    })).toBeNull();
  });

  it('gives longer runtime for quiet mode than full active features and less for Edge', () => {
    const active = estimateDualSenseBatteryMinutes(80, activeSettings, {
      controllerType: 'dualsense',
      rawPowerState: 0,
      quietModeEnabled: false
    })!;
    const quiet = estimateDualSenseBatteryMinutes(80, quietSettings, {
      controllerType: 'dualsense',
      rawPowerState: 0,
      quietModeEnabled: true
    })!;
    const edge = estimateDualSenseBatteryMinutes(80, activeSettings, {
      controllerType: 'dualsense-edge',
      rawPowerState: 0,
      quietModeEnabled: false
    })!;
    expect(quiet).toBeGreaterThan(active);
    expect(active).toBeGreaterThan(edge);
  });

  it('formats battery estimates cleanly', () => {
    expect(formatBatteryEstimate(45)).toBe('~45m');
    expect(formatBatteryEstimate(120)).toBe('~2h');
    expect(formatBatteryEstimate(385)).toBe('~6h 25m');
  });
});
