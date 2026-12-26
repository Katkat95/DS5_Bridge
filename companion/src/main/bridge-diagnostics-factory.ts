import type { BridgeDiagnostics, HidDeviceSummary } from '../shared/types';

export const SONY_VENDOR_ID = 0x054c;
export const DUALSENSE_PRODUCT_IDS = new Set([0x0ce6, 0x0df2]);

export function isDualSenseDevice(device: HidDeviceSummary): boolean {
  return device.vendorId === SONY_VENDOR_ID
    && DUALSENSE_PRODUCT_IDS.has(device.productId ?? 0)
    && /DualSense/i.test(device.product ?? '');
}

export function emptyDiagnostics(rawDevices: HidDeviceSummary[]): BridgeDiagnostics {
  return {
    hidPath: null,
    protocolVersion: null,
    uptimeSeconds: null,
    settingsRevision: null,
    lastAck: null,
    lastError: null,
    firmwareUpdateAvailable: null,
    lastPollAt: null,
    rawDevices,
    deviceIdentity: null,
    firmwareLogDirectory: null,
    firmwareLogPath: null,
    firmwareLogEnabled: null,
    firmwareLogDroppedBytes: 0,
    firmwareLogLastError: null,
    audioDebugLogPath: null,
    audioDebugLogLines: [],
    audioDebugDroppedCount: 0,
    audioDebugStats: null,
    triggerTraceLines: [],
    triggerTraceDroppedCount: 0,
    feedbackTraceLines: [],
    feedbackTraceDroppedCount: 0,
    audioStatus: null
  };
}
