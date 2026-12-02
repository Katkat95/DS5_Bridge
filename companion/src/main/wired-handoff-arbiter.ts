import type { HidDeviceSummary } from '../shared/types';

const SONY_VENDOR_ID = 0x054c;
const DUALSENSE_PRODUCT_IDS = new Set([0x0ce6, 0x0df2]);

export const WIRED_HANDOFF_COOLDOWN_MS = 5000;

export interface WiredHandoffEvaluationInput {
  bridgeConnected: boolean;
  btControllerConnected: boolean;
  directWiredDualSenseCount: number;
  nowMs: number;
}

export type WiredHandoffDecision = 'none' | 'release-bt';

export function isDualSenseHidDevice(device: HidDeviceSummary): boolean {
  return device.vendorId === SONY_VENDOR_ID
    && DUALSENSE_PRODUCT_IDS.has(device.productId ?? 0)
    && /DualSense/i.test(device.product ?? '');
}

/**
 * Counts directly connected DualSense controllers on the host by subtracting
 * the expected number of active bridge DualSense USB personas from the
 * distinct DualSense gamepad HID paths enumerated by the OS.
 */
export function countDirectWiredDualSenseDevices(
  rawDevices: readonly HidDeviceSummary[],
  expectedBridgeDualSenseCount: number
): number {
  const distinctGamepadKeys = new Set<string>();
  let fallbackCount = 0;

  for (const device of rawDevices) {
    if (!isDualSenseHidDevice(device)) {
      continue;
    }
    if (
      device.usagePage !== undefined
      && device.usage !== undefined
      && (device.usagePage !== 0x01 || device.usage !== 0x05)
    ) {
      continue;
    }

    const key = device.path?.trim().toLowerCase();
    if (key) {
      distinctGamepadKeys.add(key);
    } else {
      fallbackCount += 1;
    }
  }

  const totalDetected = distinctGamepadKeys.size + fallbackCount;
  const clampedExpected = Math.max(0, Math.floor(expectedBridgeDualSenseCount));
  return Math.max(0, totalDetected - clampedExpected);
}

/**
 * Deterministic arbiter between an active Bluetooth bridge link and a direct
 * USB-C DualSense connection on Windows. Issues a single BT-release /
 * bridge-only handoff command with cooldown and resets cleanly once BT drops.
 */
export class WiredHandoffArbiter {
  private lastReleaseIssuedAtMs: number | null = null;
  private handoffCompletedForSession = false;

  constructor(private readonly cooldownMs = WIRED_HANDOFF_COOLDOWN_MS) {}

  reset(): void {
    this.lastReleaseIssuedAtMs = null;
    this.handoffCompletedForSession = false;
  }

  evaluate(input: WiredHandoffEvaluationInput): WiredHandoffDecision {
    if (!input.bridgeConnected || !input.btControllerConnected) {
      this.lastReleaseIssuedAtMs = null;
      this.handoffCompletedForSession = false;
      return 'none';
    }

    if (input.directWiredDualSenseCount <= 0) {
      this.handoffCompletedForSession = false;
      return 'none';
    }

    if (
      this.lastReleaseIssuedAtMs !== null
      && input.nowMs - this.lastReleaseIssuedAtMs < this.cooldownMs
    ) {
      return 'none';
    }

    if (this.handoffCompletedForSession) {
      return 'none';
    }

    this.lastReleaseIssuedAtMs = input.nowMs;
    this.handoffCompletedForSession = true;
    return 'release-bt';
  }
}
