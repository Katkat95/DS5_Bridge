import { describe, expect, it } from 'vitest';
import {
  WIRED_HANDOFF_COOLDOWN_MS,
  WiredHandoffArbiter,
  countDirectWiredDualSenseDevices
} from './wired-handoff-arbiter';

describe('countDirectWiredDualSenseDevices', () => {
  it('subtracts active bridge DualSense persona from enumerated DualSense gamepads', () => {
    const devices = [
      {
        path: 'hid#vid_054c&pid_0ce6&mi_03#bridge',
        vendorId: 0x054c,
        productId: 0x0ce6,
        product: 'DualSense Wireless Controller',
        usagePage: 0x01,
        usage: 0x05
      },
      {
        path: 'hid#vid_054c&pid_0ce6&mi_03#bridge',
        vendorId: 0x054c,
        productId: 0x0ce6,
        product: 'DualSense Wireless Controller',
        usagePage: 0xff00,
        usage: 0x01
      }
    ];

    expect(countDirectWiredDualSenseDevices(devices, 1)).toBe(0);
    expect(countDirectWiredDualSenseDevices(devices, 0)).toBe(1);
  });

  it('detects a direct wired DualSense alongside an active bridge persona', () => {
    const devices = [
      {
        path: 'hid#vid_054c&pid_0ce6&mi_03#bridge',
        vendorId: 0x054c,
        productId: 0x0ce6,
        product: 'DualSense Wireless Controller',
        usagePage: 0x01,
        usage: 0x05
      },
      {
        path: 'hid#vid_054c&pid_0df2&mi_03#wired-pc',
        vendorId: 0x054c,
        productId: 0x0df2,
        product: 'DualSense Edge Wireless Controller',
        usagePage: 0x01,
        usage: 0x05
      }
    ];

    expect(countDirectWiredDualSenseDevices(devices, 1)).toBe(1);
  });
});

describe('WiredHandoffArbiter', () => {
  it('releases BT once when a direct wired DualSense is present during active BT', () => {
    const arbiter = new WiredHandoffArbiter();

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: true,
        directWiredDualSenseCount: 0,
        nowMs: 1000
      })
    ).toBe('none');

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: true,
        directWiredDualSenseCount: 1,
        nowMs: 2000
      })
    ).toBe('release-bt');

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: true,
        directWiredDualSenseCount: 1,
        nowMs: 2500
      })
    ).toBe('none');

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: true,
        directWiredDualSenseCount: 1,
        nowMs: 2000 + WIRED_HANDOFF_COOLDOWN_MS + 100
      })
    ).toBe('none');

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: false,
        directWiredDualSenseCount: 1,
        nowMs: 8000
      })
    ).toBe('none');

    expect(
      arbiter.evaluate({
        bridgeConnected: true,
        btControllerConnected: true,
        directWiredDualSenseCount: 1,
        nowMs: 9000
      })
    ).toBe('release-bt');
  });
});
