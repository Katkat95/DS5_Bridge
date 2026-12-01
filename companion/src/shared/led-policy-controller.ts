/**
 * LedPolicyController (Single Source of Truth)
 *
 * Strict priority order:
 *   1. Reset on app shutdown / game exit (Off)
 *   2. Low battery visual alert (cleared immediately when charging)
 *   3. Active mode color code [Quiet / Chill / Profile Locked]
 *   4. Active profile color
 *
 * Always bounded by OLED LED ceiling (ledBrightnessCeilingPercent) and
 * smoothed on a 30-50 ms HID dispatch cadence.
 */

export type LedPolicyMode = 'none' | 'quiet' | 'chill' | 'locked';

export interface LedPolicyInput {
  shutdownOrGameExitReset: boolean;
  lowBatteryAlert: boolean;
  isCharging: boolean;
  activeMode: LedPolicyMode;
  profileColorHex: string;
  profileBrightnessPercent: number;
  oledCeilingPercent: number;
  ledEnabled: boolean;
}

export interface LedPolicyOutput {
  reason: 'reset-off' | 'low-battery' | 'mode-quiet' | 'mode-chill' | 'mode-locked' | 'profile';
  colorHex: string;
  effectiveBrightnessPercent: number;
  pulse: boolean;
}

export const LED_HID_SMOOTHING_INTERVAL_MS = 40; // Within 30-50 ms spec

const MODE_COLORS: Record<Exclude<LedPolicyMode, 'none'>, string> = {
  quiet: '#3B82F6',  // Soft blue for Quiet Mode
  chill: '#8B5CF6',  // Warm violet for Night / Chill Mode
  locked: '#F59E0B'  // Amber for Profile Lock
};

const LOW_BATTERY_COLOR = '#EF4444';
const OFF_COLOR = '#000000';

export function normalizeHexColor(hex: string, fallback = '#3B82F6'): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : fallback;
}

export function clampPercent(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function resolveLedPolicy(input: LedPolicyInput): LedPolicyOutput {
  const ceiling = clampPercent(input.oledCeilingPercent, 0, 100);

  // Priority 1: Reset on shutdown / game exit or LEDs disabled
  if (input.shutdownOrGameExitReset || !input.ledEnabled || ceiling === 0) {
    return {
      reason: 'reset-off',
      colorHex: OFF_COLOR,
      effectiveBrightnessPercent: 0,
      pulse: false
    };
  }

  // Priority 2: Low battery alert (immediately cleared when charging)
  if (input.lowBatteryAlert && !input.isCharging) {
    return {
      reason: 'low-battery',
      colorHex: LOW_BATTERY_COLOR,
      effectiveBrightnessPercent: Math.min(ceiling, 65),
      pulse: true
    };
  }

  // Priority 3: Active mode color code
  if (input.activeMode !== 'none') {
    const modeReason = input.activeMode === 'quiet'
      ? 'mode-quiet'
      : input.activeMode === 'chill'
        ? 'mode-chill'
        : 'mode-locked';
    return {
      reason: modeReason,
      colorHex: MODE_COLORS[input.activeMode],
      effectiveBrightnessPercent: Math.min(ceiling, 45),
      pulse: input.activeMode === 'chill'
    };
  }

  // Priority 4: Profile color bounded by OLED ceiling
  const profileBrightness = clampPercent(input.profileBrightnessPercent, 0, 100);
  return {
    reason: 'profile',
    colorHex: normalizeHexColor(input.profileColorHex),
    effectiveBrightnessPercent: Math.min(ceiling, profileBrightness),
    pulse: false
  };
}

/**
 * Coalesces continuous slider / color changes to a 30-50 ms HID cadence
 * so the RP2350 and Bluetooth link are never flooded.
 */
export class LedHidSmoother {
  private lastDispatchedAtMs = 0;
  private pending: LedPolicyOutput | null = null;

  constructor(private readonly intervalMs = LED_HID_SMOOTHING_INTERVAL_MS) {}

  enqueue(output: LedPolicyOutput, nowMs = Date.now()): LedPolicyOutput | null {
    // Immediate bypass for reset-off or low-battery transitions
    if (output.reason === 'reset-off') {
      this.pending = null;
      this.lastDispatchedAtMs = nowMs;
      return output;
    }

    if (nowMs - this.lastDispatchedAtMs >= this.intervalMs) {
      this.pending = null;
      this.lastDispatchedAtMs = nowMs;
      return output;
    }

    this.pending = output;
    return null;
  }

  flushIfDue(nowMs = Date.now()): LedPolicyOutput | null {
    if (!this.pending || nowMs - this.lastDispatchedAtMs < this.intervalMs) {
      return null;
    }
    const next = this.pending;
    this.pending = null;
    this.lastDispatchedAtMs = nowMs;
    return next;
  }

  reset(): void {
    this.pending = null;
    this.lastDispatchedAtMs = 0;
  }
}
