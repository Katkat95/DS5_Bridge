import { EventEmitter } from 'node:events';
import type { BridgeCensus, BridgeCensusEntry } from './audio-helper';
import type { BridgeCensusPort } from './bridge-census-client';
import type { CompanionTransport, CompanionTransportOpenOptions } from './companion-transport';

/** USB Vendor IDs exposed by the RP2350 DS5 Bridge firmware. */
export const BRIDGE_VENDOR_IDS = new Set<number>([0x054c, 0x1209]);
/** USB Vendor-Specific interface class used by the Companion control bridge. */
export const BRIDGE_INTERFACE_CLASS = 0xff;
export const VENDOR_BRIDGE_CONTROL_GET_REPORT = 0x31;
export const VENDOR_BRIDGE_CONTROL_SET_REPORT = 0x32;
/** Device-to-Host | Vendor | Interface */
export const VENDOR_REQUEST_TYPE_IN = 0xc1;
/** Host-to-Device | Vendor | Interface */
export const VENDOR_REQUEST_TYPE_OUT = 0x41;
export const BRIDGE_REPORT_BYTES = 64;

const DEFAULT_OPEN_RETRY_DELAY_MS = 50;
const LIBUSB_ENDPOINT_DIRECTION_MASK = 0x80;
const LIBUSB_ENDPOINT_TRANSFER_TYPE_BULK = 0x02;

export interface LibUsbEndpointLike {
  direction?: 'in' | 'out';
  transferType: number;
  bEndpointAddress?: number;
  transfer(data: Buffer, callback: (error?: Error | null) => void): void;
}

export interface LibUsbInterfaceDescriptorLike {
  bInterfaceClass: number;
  bInterfaceNumber: number;
}

export interface LibUsbInterfaceLike {
  interfaceNumber: number;
  descriptor: LibUsbInterfaceDescriptorLike;
  endpoints: LibUsbEndpointLike[];
  claim(): void;
  release(closeEndpoints: boolean, callback: (error?: Error | null) => void): void;
  isKernelDriverActive?(): boolean;
  detachKernelDriver?(): void;
}

export interface LibUsbDeviceDescriptorLike {
  idVendor: number;
  idProduct: number;
  iSerialNumber?: number;
}

export interface LibUsbDeviceLike {
  busNumber: number;
  deviceAddress: number;
  deviceDescriptor: LibUsbDeviceDescriptorLike;
  interfaces?: LibUsbInterfaceLike[];
  open(): void;
  close(): void;
  controlTransfer(
    bmRequestType: number,
    bRequest: number,
    wValue: number,
    wIndex: number,
    dataOrLength: Buffer | number,
    callback: (error: Error | null | undefined, data?: Buffer | number) => void
  ): void;
}

export interface LibUsbModuleLike {
  getDeviceList(): LibUsbDeviceLike[];
}

export interface LibUsbBridgeCandidate {
  path: string;
  device: LibUsbDeviceLike;
  interfaceNumber: number;
  iface: LibUsbInterfaceLike;
  outEndpoint: LibUsbEndpointLike;
}

const MISSING_LIBUSB_ERROR_MESSAGE =
  'Companion Lite requires the optional "usb" (libusb) package on macOS/Linux. Install it in companion/ with "npm install --no-save usb" (on Linux, also copy tools/linux/99-ds5-bridge.rules to /etc/udev/rules.d/ and reload udev).';

function defaultLoadLibUsb(): LibUsbModuleLike {
  // Loaded lazily so Windows builds and unit tests do not require node-usb.
  let mod: { getDeviceList?: () => LibUsbDeviceLike[]; usb?: LibUsbModuleLike };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('usb') as { getDeviceList?: () => LibUsbDeviceLike[]; usb?: LibUsbModuleLike };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'MODULE_NOT_FOUND') {
      throw new Error(MISSING_LIBUSB_ERROR_MESSAGE);
    }
    throw error;
  }
  if (typeof mod.getDeviceList === 'function') {
    return mod as LibUsbModuleLike;
  }
  if (mod.usb && typeof mod.usb.getDeviceList === 'function') {
    return mod.usb;
  }
  throw new Error(MISSING_LIBUSB_ERROR_MESSAGE);
}

function isBulkOutEndpoint(endpoint: LibUsbEndpointLike): boolean {
  if (endpoint.transferType !== LIBUSB_ENDPOINT_TRANSFER_TYPE_BULK) {
    return false;
  }
  if (endpoint.direction) {
    return endpoint.direction === 'out';
  }
  if (typeof endpoint.bEndpointAddress === 'number') {
    return (endpoint.bEndpointAddress & LIBUSB_ENDPOINT_DIRECTION_MASK) === 0;
  }
  return false;
}

export function formatLibUsbBridgePath(device: LibUsbDeviceLike, interfaceNumber: number): string {
  return `libusb:${device.busNumber}:${device.deviceAddress}:${interfaceNumber}`;
}

export function findLibUsbBridgeCandidates(libusb: LibUsbModuleLike): LibUsbBridgeCandidate[] {
  const candidates: LibUsbBridgeCandidate[] = [];
  for (const device of libusb.getDeviceList()) {
    const vid = device.deviceDescriptor?.idVendor;
    if (!BRIDGE_VENDOR_IDS.has(vid)) {
      continue;
    }
    const interfaces = device.interfaces ?? [];
    for (const iface of interfaces) {
      if (iface.descriptor?.bInterfaceClass !== BRIDGE_INTERFACE_CLASS) {
        continue;
      }
      const outEndpoint = (iface.endpoints ?? []).find(isBulkOutEndpoint);
      if (!outEndpoint) {
        continue;
      }
      const interfaceNumber = iface.descriptor.bInterfaceNumber ?? iface.interfaceNumber;
      candidates.push({
        path: formatLibUsbBridgePath(device, interfaceNumber),
        device,
        interfaceNumber,
        iface,
        outEndpoint
      });
    }
  }
  return candidates;
}

function normalizeReportBuffer(report: ArrayLike<number>): Buffer {
  const buf = Buffer.alloc(BRIDGE_REPORT_BYTES);
  const copyLen = Math.min(report.length, BRIDGE_REPORT_BYTES);
  for (let i = 0; i < copyLen; i++) {
    buf[i] = Number(report[i]) & 0xff;
  }
  return buf;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Non-Windows (`darwin` / `linux`) `BridgeCensusPort` backed by `libusb`.
 * Enumerates vendor-class (`0xFF`) DS5 Bridge interfaces on VIDs `0x054C` / `0x1209`.
 */
export class LibUsbBridgeCensus implements BridgeCensusPort {
  private readonly loadLibUsb: () => LibUsbModuleLike;

  constructor(loadLibUsb: () => LibUsbModuleLike = defaultLoadLibUsb) {
    this.loadLibUsb = loadLibUsb;
  }

  async list(): Promise<BridgeCensus> {
    const libusb = this.loadLibUsb();
    const candidates = findLibUsbBridgeCandidates(libusb);
    const bridges: BridgeCensusEntry[] = candidates.map((entry) => ({
      path: entry.path,
      containerId: `${entry.device.busNumber}:${entry.device.deviceAddress}`
    }));
    return {
      bridges,
      hidDevices: []
    };
  }

  isResident(): boolean {
    return false;
  }

  stop(): void {
    // Stateless enumeration; no resident helper process to stop.
  }
}

/**
 * Non-Windows (`darwin` / `linux`) `CompanionTransport` backed by `libusb`.
 * Mirrors the exact wire protocol of `WinUsbBridgeTransport.cs`:
 * - GET_REPORT: `0xC1` / `0x31` / `wValue = reportId` / `wIndex = interfaceNumber` / 64 B
 * - SET_REPORT: `0x41` / `0x32` / `wValue = report[0]` / `wIndex = interfaceNumber` / 64 B
 * - write(): Bulk OUT transfer of 64 B on the bridge interface endpoint
 */
export class LibUsbCompanionTransport extends EventEmitter implements CompanionTransport {
  private closed = false;

  private constructor(
    private readonly candidate: LibUsbBridgeCandidate
  ) {
    super();
  }

  get path(): string {
    return this.candidate.path;
  }

  static async open(
    options: CompanionTransportOpenOptions = {},
    loadLibUsb: () => LibUsbModuleLike = defaultLoadLibUsb
  ): Promise<LibUsbCompanionTransport> {
    const retryTimeoutMs = Math.max(0, options.retryTimeoutMs ?? 0);
    const retryDelayMs = Math.max(1, options.retryDelayMs ?? DEFAULT_OPEN_RETRY_DELAY_MS);
    const startedAt = Date.now();
    let lastError: Error | null = null;

    while (true) {
      try {
        return LibUsbCompanionTransport.openOnce(options.devicePath, loadLibUsb);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const elapsedMs = Date.now() - startedAt;
        if (retryTimeoutMs <= 0 || elapsedMs >= retryTimeoutMs) {
          throw lastError;
        }
        await delay(Math.min(retryDelayMs, retryTimeoutMs - elapsedMs));
      }
    }
  }

  private static openOnce(
    devicePath: string | undefined,
    loadLibUsb: () => LibUsbModuleLike
  ): LibUsbCompanionTransport {
    const libusb = loadLibUsb();
    const candidates = findLibUsbBridgeCandidates(libusb);
    const candidate = devicePath
      ? candidates.find((entry) => entry.path === devicePath)
      : candidates[0];

    if (!candidate) {
      throw new Error(
        devicePath
          ? `DS5 Bridge libusb device not found at ${devicePath}.`
          : 'No DS5 Bridge libusb device found.'
      );
    }

    candidate.device.open();
    try {
      if (candidate.iface.isKernelDriverActive?.()) {
        candidate.iface.detachKernelDriver?.();
      }
      candidate.iface.claim();
    } catch (error) {
      try {
        candidate.device.close();
      } catch {
        // Ignore close errors while unwinding a failed open.
      }
      throw error;
    }

    return new LibUsbCompanionTransport(candidate);
  }

  async getFeatureReport(reportId: number, length = BRIDGE_REPORT_BYTES): Promise<number[]> {
    if (this.closed) {
      throw new Error('libusb bridge transport is closed.');
    }
    const requestLength = Math.max(1, Math.min(length, BRIDGE_REPORT_BYTES));
    return new Promise<number[]>((resolve, reject) => {
      this.candidate.device.controlTransfer(
        VENDOR_REQUEST_TYPE_IN,
        VENDOR_BRIDGE_CONTROL_GET_REPORT,
        reportId & 0xff,
        this.candidate.interfaceNumber,
        requestLength,
        (error, data) => {
          if (error) {
            reject(error);
            return;
          }
          if (!Buffer.isBuffer(data)) {
            reject(new Error('libusb bridge GET_REPORT did not return a buffer.'));
            return;
          }
          resolve(Array.from(data));
        }
      );
    });
  }

  async sendFeatureReport(report: ArrayLike<number>): Promise<void> {
    if (this.closed) {
      throw new Error('libusb bridge transport is closed.');
    }
    const payload = normalizeReportBuffer(report);
    return new Promise<void>((resolve, reject) => {
      this.candidate.device.controlTransfer(
        VENDOR_REQUEST_TYPE_OUT,
        VENDOR_BRIDGE_CONTROL_SET_REPORT,
        payload[0] ?? 0,
        this.candidate.interfaceNumber,
        payload,
        (error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        }
      );
    });
  }

  async write(report: ArrayLike<number>): Promise<void> {
    if (this.closed) {
      throw new Error('libusb bridge transport is closed.');
    }
    const payload = normalizeReportBuffer(report);
    return new Promise<void>((resolve, reject) => {
      this.candidate.outEndpoint.transfer(payload, (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    const finishClose = () => {
      try {
        this.candidate.device.close();
      } catch {
        // Ignore close errors during teardown.
      }
      this.emit('close');
    };
    try {
      this.candidate.iface.release(true, () => finishClose());
    } catch {
      finishClose();
    }
  }
}
