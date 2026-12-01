/**
 * Dual Battery Threshold Policy & UI Smoothing (Single Source of Truth).
 *
 * 1. Mandatory Hardware Safety (< 5%, Lot A):
 *    Automatically reduces haptics and adaptive trigger intensity when battery
 *    is critically low (< 5%) and NOT charging, preventing brownout cutoffs.
 *
 * 2. Ergonomic Opt-in Reduction (Lot D, OFF by default):
 *    Optional user-configurable threshold (e.g. < 20%) to scale down haptics
 *    for longer wireless sessions.
 *
 * 3. UI Hysteresis Smoothing (75% <-> 80%):
 *    Prevents battery percentage oscillation in UI badges and tray icons.
 */

export const CRITICAL_BATTERY_THRESHOLD_PERCENT = 5;
export const LOW_BATTERY_LED_THRESHOLD_PERCENT = 15;
export const DEFAULT_ERGONOMIC_BATTERY_THRESHOLD_PERCENT = 20;

export type BatteryChargeState = 'discharging' | 'charging' | 'full' | 'unknown';

export interface BatteryPolicyInput {
  rawPercent: number | null;
  chargeState: BatteryChargeState;
  ergonomicReductionEnabled: boolean;
  ergonomicThresholdPercent: number;
  ergonomicHapticsScalePercent?: number;
}

export interface BatteryPolicyDecision {
  smoothedPercent: number | null;
  chargeState: BatteryChargeState;
  isChargingOrFull: boolean;
  lowBatteryLedAlert: boolean;
  criticalSafetyActive: boolean;
  ergonomicReductionActive: boolean;
  effectiveHapticsScalePercent: number;
  effectiveTriggerScalePercent: number;
  estimatedRemainingMinutes: number | null;
}

export function clampBatteryPercent(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return Math.round(value);
}

/**
 * Estimates remaining wireless runtime in minutes based on DualSense typical
 * ~10h (600 min) active profile when discharging.
 */
export function estimateBatteryRemainingMinutes(
  percent: number | null,
  chargeState: BatteryChargeState
): number | null {
  if (percent === null || chargeState !== 'discharging') {
    return null;
  }
  return Math.max(0, Math.round((percent / 100) * 600));
}

export class BatteryPolicyCoordinator {
  private lastSmoothedPercent: number | null = null;
  private lastRawPercent: number | null = null;

  reset(): void {
    this.lastSmoothedPercent = null;
    this.lastRawPercent = null;
  }

  /**
   * Applies hysteresis anti-oscillation (5% band, e.g. 75% <-> 80%):
   * - While discharging, percentage only steps up if raw >= last + 5%,
   *   and steps down immediately on real drops.
   * - While charging, percentage only steps down if raw <= last - 5%.
   */
  smoothPercent(rawPercent: number | null, chargeState: BatteryChargeState): number | null {
    const clamped = clampBatteryPercent(rawPercent);
    if (clamped === null) {
      this.lastSmoothedPercent = null;
      this.lastRawPercent = null;
      return null;
    }

    if (this.lastSmoothedPercent === null) {
      this.lastSmoothedPercent = clamped;
      this.lastRawPercent = clamped;
      return clamped;
    }

    const prev = this.lastSmoothedPercent;
    if (chargeState === 'discharging') {
      if (clamped < prev) {
        this.lastSmoothedPercent = clamped;
      } else if (clamped >= prev + 5) {
        this.lastSmoothedPercent = clamped;
      }
    } else if (chargeState === 'charging' || chargeState === 'full') {
      if (clamped > prev) {
        this.lastSmoothedPercent = clamped;
      } else if (clamped <= prev - 5) {
        this.lastSmoothedPercent = clamped;
      }
    } else if (Math.abs(clamped - prev) >= 5) {
      this.lastSmoothedPercent = clamped;
    }

    this.lastRawPercent = clamped;
    return this.lastSmoothedPercent;
  }

  evaluate(input: BatteryPolicyInput): BatteryPolicyDecision {
    const smoothedPercent = this.smoothPercent(input.rawPercent, input.chargeState);
    const isChargingOrFull = input.chargeState === 'charging' || input.chargeState === 'full';

    // Immediate cut-off of low battery LED alert as soon as controller starts charging.
    const lowBatteryLedAlert = !isChargingOrFull
      && smoothedPercent !== null
      && smoothedPercent < LOW_BATTERY_LED_THRESHOLD_PERCENT;

    const criticalSafetyActive = !isChargingOrFull
      && smoothedPercent !== null
      && smoothedPercent < CRITICAL_BATTERY_THRESHOLD_PERCENT;

    const ergonomicThreshold = Math.max(5, Math.min(50, Math.round(input.ergonomicThresholdPercent)));
    const ergonomicReductionActive = !isChargingOrFull
      && !criticalSafetyActive
      && input.ergonomicReductionEnabled
      && smoothedPercent !== null
      && smoothedPercent <= ergonomicThreshold;

    let effectiveHapticsScalePercent = 100;
    let effectiveTriggerScalePercent = 100;

    if (criticalSafetyActive) {
      // Mandatory hardware safety < 5%: aggressively reduce actuator draw.
      effectiveHapticsScalePercent = 25;
      effectiveTriggerScalePercent = 35;
    } else if (ergonomicReductionActive) {
      effectiveHapticsScalePercent = Math.max(
        10,
        Math.min(100, Math.round(input.ergonomicHapticsScalePercent ?? 50))
      );
    }

    return {
      smoothedPercent,
      chargeState: input.chargeState,
      isChargingOrFull,
      lowBatteryLedAlert,
      criticalSafetyActive,
      ergonomicReductionActive,
      effectiveHapticsScalePercent,
      effectiveTriggerScalePercent,
      estimatedRemainingMinutes: estimateBatteryRemainingMinutes(smoothedPercent, input.chargeState)
    };
  }
}
