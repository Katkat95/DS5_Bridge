import type { BridgeStatusPayload } from '@shared/protocol';
import type { CompanionSettings } from '@shared/types';

export type BatteryStatusTone = 'good' | 'warn' | 'bad' | 'idle';

const DUALSENSE_NOMINAL_MINUTES = 600; // ~10h baseline on standard DualSense
const DUALSENSE_EDGE_NOMINAL_MINUTES = 360; // ~6h baseline on DualSense Edge

export function batteryStatusTone(
  percent: number | null | undefined,
  rawPowerState: number | null | undefined
): BatteryStatusTone {
  if (percent === null || percent === undefined) {
    return 'idle';
  }
  if (rawPowerState === 0x01 || rawPowerState === 0x02) {
    return 'good';
  }
  if (percent <= 10) {
    return 'bad';
  }
  if (percent <= 20) {
    return 'warn';
  }
  return 'good';
}

/**
 * Estimates indicative remaining runtime in minutes from the current battery
 * percentage, controller model, and active power-consuming features.
 * Returns null when unknown or connected to external power / charging.
 */
export function estimateDualSenseBatteryMinutes(
  percent: number | null | undefined,
  settings: Pick<
    CompanionSettings,
    | 'lightbarEnabled'
    | 'lightbarBrightnessPercent'
    | 'hapticsEnabled'
    | 'speakerEnabled'
    | 'adaptiveTriggersEnabled'
  >,
  status: Pick<BridgeStatusPayload, 'controllerType' | 'rawPowerState' | 'quietModeEnabled'> | null | undefined
): number | null {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) {
    return null;
  }
  const clampedPercent = Math.max(0, Math.min(100, percent));
  if (status?.rawPowerState === 0x01 || status?.rawPowerState === 0x02) {
    return null;
  }

  const isEdge = status?.controllerType === 'dualsense-edge';
  const baseMinutes = isEdge ? DUALSENSE_EDGE_NOMINAL_MINUTES : DUALSENSE_NOMINAL_MINUTES;

  // Approximate relative draw multiplier (1.0 = typical mixed play).
  let draw = 0.65;
  if (settings.lightbarEnabled) {
    const brightness = Math.max(0, Math.min(100, settings.lightbarBrightnessPercent)) / 100;
    draw += 0.15 * brightness;
  }
  if (!status?.quietModeEnabled) {
    if (settings.hapticsEnabled) draw += 0.15;
    if (settings.speakerEnabled) draw += 0.08;
    if (settings.adaptiveTriggersEnabled) draw += 0.12;
  }

  return Math.max(0, Math.round((baseMinutes * (clampedPercent / 100)) / draw));
}

export function formatBatteryEstimate(minutes: number): string {
  const safeMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (hours === 0) {
    return `~${mins}m`;
  }
  if (mins === 0) {
    return `~${hours}h`;
  }
  return `~${hours}h ${String(mins).padStart(2, '0')}m`;
}
