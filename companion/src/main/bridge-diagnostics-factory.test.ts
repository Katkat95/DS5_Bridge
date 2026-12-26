import { describe, expect, it } from 'vitest';
import { emptyDiagnostics, isDualSenseDevice } from './bridge-diagnostics-factory';

describe('bridge-diagnostics-factory', () => {
  it('recognizes DualSense and DualSense Edge HID devices', () => {
    expect(isDualSenseDevice({ path: 'a', vendorId: 0x054c, productId: 0x0ce6, product: 'DualSense Wireless Controller' } as never)).toBe(true);
    expect(isDualSenseDevice({ path: 'b', vendorId: 0x054c, productId: 0x0df2, product: 'DualSense Edge' } as never)).toBe(true);
    expect(isDualSenseDevice({ path: 'c', vendorId: 0x054c, productId: 0x09cc, product: 'DUALSHOCK 4' } as never)).toBe(false);
    expect(isDualSenseDevice({ path: 'd', vendorId: 0x1209, productId: 0xdb08, product: 'DualSense Bridge' } as never)).toBe(false);
  });

  it('creates an empty diagnostics snapshot preserving rawDevices', () => {
    const raw = [{ path: 'p1', vendorId: 1, productId: 2 }] as never;
    const diag = emptyDiagnostics(raw);
    expect(diag.rawDevices).toBe(raw);
    expect(diag.hidPath).toBeNull();
    expect(diag.audioDebugLogLines).toEqual([]);
    expect(diag.firmwareLogDroppedBytes).toBe(0);
  });
});
