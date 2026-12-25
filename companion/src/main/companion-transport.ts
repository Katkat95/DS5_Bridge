/**
 * Shared transport contract for communicating with the RP2350 Companion
 * vendor-class USB control/bulk interface (`0xFF`).
 *
 * Windows uses `WinUsbCompanionTransport` (via `AudioHelper.exe`).
 * Future macOS / Linux Companion Lite builds implement the same interface
 * via `libusb` using `VENDOR_BRIDGE_CONTROL_GET_REPORT (0x31)` and
 * `VENDOR_BRIDGE_CONTROL_SET_REPORT (0x32)`.
 */
export interface CompanionTransportOpenOptions {
  retryTimeoutMs?: number;
  retryDelayMs?: number;
  devicePath?: string;
}

export interface CompanionTransport {
  readonly path: string;
  getFeatureReport(reportId: number, length?: number): Promise<number[]>;
  sendFeatureReport(report: ArrayLike<number>): Promise<void>;
  write(report: ArrayLike<number>): Promise<void>;
  close(): void;
  on(event: 'error', listener: (error: Error) => void): this;
  on(event: 'close', listener: () => void): this;
  on(event: 'status', listener: (text: string) => void): this;
  off(event: 'error', listener: (error: Error) => void): this;
  off(event: 'close', listener: () => void): this;
  off(event: 'status', listener: (text: string) => void): this;
  removeAllListeners(event?: 'error' | 'close' | 'status'): this;
}
