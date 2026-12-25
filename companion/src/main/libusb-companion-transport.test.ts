import { describe, expect, it, vi } from 'vitest';
import {
  BRIDGE_REPORT_BYTES,
  LibUsbBridgeCensus,
  LibUsbCompanionTransport,
  VENDOR_BRIDGE_CONTROL_GET_REPORT,
  VENDOR_BRIDGE_CONTROL_SET_REPORT,
  VENDOR_REQUEST_TYPE_IN,
  VENDOR_REQUEST_TYPE_OUT,
  type LibUsbDeviceLike,
  type LibUsbModuleLike
} from './libusb-companion-transport';

function createFakeDevice(overrides?: {
  vendorId?: number;
  interfaceClass?: number;
  interfaceNumber?: number;
  busNumber?: number;
  deviceAddress?: number;
  hasBulkOut?: boolean;
}) {
  const controlTransfer = vi.fn(
    (
      _bmRequestType: number,
      _bRequest: number,
      _wValue: number,
      _wIndex: number,
      dataOrLength: Buffer | number,
      cb: (error: Error | null | undefined, data?: Buffer | number) => void
    ) => {
      if (typeof dataOrLength === 'number') {
        const buf = Buffer.alloc(dataOrLength);
        buf[0] = 0x55;
        buf[1] = 0xaa;
        cb(null, buf);
      } else {
        cb(null, dataOrLength.length);
      }
    }
  );
  const transfer = vi.fn((_data: Buffer, cb: (error?: Error | null) => void) => cb(null));
  const claim = vi.fn();
  const release = vi.fn((_closeEndpoints: boolean, cb: (error?: Error | null) => void) => cb(null));
  const open = vi.fn();
  const close = vi.fn();

  const device: LibUsbDeviceLike = {
    busNumber: overrides?.busNumber ?? 1,
    deviceAddress: overrides?.deviceAddress ?? 4,
    deviceDescriptor: {
      idVendor: overrides?.vendorId ?? 0x054c,
      idProduct: 0x0ce6
    },
    interfaces: [
      {
        interfaceNumber: overrides?.interfaceNumber ?? 5,
        descriptor: {
          bInterfaceClass: overrides?.interfaceClass ?? 0xff,
          bInterfaceNumber: overrides?.interfaceNumber ?? 5
        },
        endpoints: overrides?.hasBulkOut === false
          ? []
          : [
              {
                direction: 'out',
                transferType: 2,
                transfer
              }
            ],
        claim,
        release
      }
    ],
    open,
    close,
    controlTransfer
  };

  return { device, controlTransfer, transfer, claim, release, open, close };
}

describe('LibUsbBridgeCensus & LibUsbCompanionTransport', () => {
  it('lists only vendor-class (0xFF) DS5 Bridge interfaces with Bulk OUT endpoints', async () => {
    const validDualSense = createFakeDevice({ vendorId: 0x054c, busNumber: 1, deviceAddress: 3, interfaceNumber: 5 });
    const validBridgeOnly = createFakeDevice({ vendorId: 0x1209, busNumber: 2, deviceAddress: 7, interfaceNumber: 0 });
    const ignoredVendor = createFakeDevice({ vendorId: 0x1234 });
    const ignoredClass = createFakeDevice({ vendorId: 0x054c, interfaceClass: 0x03 });
    const ignoredNoBulk = createFakeDevice({ vendorId: 0x054c, hasBulkOut: false });

    const libusb: LibUsbModuleLike = {
      getDeviceList: () => [
        validDualSense.device,
        validBridgeOnly.device,
        ignoredVendor.device,
        ignoredClass.device,
        ignoredNoBulk.device
      ]
    };

    const census = await new LibUsbBridgeCensus(() => libusb).list();
    expect(census.bridges).toEqual([
      { path: 'libusb:1:3:5', containerId: '1:3' },
      { path: 'libusb:2:7:0', containerId: '2:7' }
    ]);
    expect(census.hidDevices).toEqual([]);
  });

  it('sends GET_REPORT, SET_REPORT, and Bulk OUT transfers matching WinUsbBridgeTransport', async () => {
    const fake = createFakeDevice({ vendorId: 0x054c, interfaceNumber: 5 });
    const libusb: LibUsbModuleLike = { getDeviceList: () => [fake.device] };

    const transport = await LibUsbCompanionTransport.open({ devicePath: 'libusb:1:4:5' }, () => libusb);
    expect(fake.open).toHaveBeenCalledTimes(1);
    expect(fake.claim).toHaveBeenCalledTimes(1);
    expect(transport.path).toBe('libusb:1:4:5');

    const got = await transport.getFeatureReport(0x61, 64);
    expect(got.slice(0, 2)).toEqual([0x55, 0xaa]);
    expect(fake.controlTransfer).toHaveBeenCalledWith(
      VENDOR_REQUEST_TYPE_IN,
      VENDOR_BRIDGE_CONTROL_GET_REPORT,
      0x61,
      5,
      BRIDGE_REPORT_BYTES,
      expect.any(Function)
    );

    await transport.sendFeatureReport([0x62, 0x01, 0x02]);
    expect(fake.controlTransfer).toHaveBeenCalledWith(
      VENDOR_REQUEST_TYPE_OUT,
      VENDOR_BRIDGE_CONTROL_SET_REPORT,
      0x62,
      5,
      expect.any(Buffer),
      expect.any(Function)
    );
    const setPayload = fake.controlTransfer.mock.calls[1][4] as Buffer;
    expect(setPayload.length).toBe(BRIDGE_REPORT_BYTES);
    expect(Array.from(setPayload.subarray(0, 3))).toEqual([0x62, 0x01, 0x02]);

    await transport.write([0x07, 0x09]);
    expect(fake.transfer).toHaveBeenCalledTimes(1);
    const writePayload = fake.transfer.mock.calls[0][0] as Buffer;
    expect(writePayload.length).toBe(BRIDGE_REPORT_BYTES);
    expect(Array.from(writePayload.subarray(0, 2))).toEqual([0x07, 0x09]);

    const onClose = vi.fn();
    transport.on('close', onClose);
    transport.close();
    expect(fake.release).toHaveBeenCalledTimes(1);
    expect(fake.close).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
