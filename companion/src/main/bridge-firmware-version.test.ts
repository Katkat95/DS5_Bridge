import { describe, expect, it } from 'vitest';
import {
  compareFirmwareVersions,
  firmwareUpdateAvailable,
  isSupportedFirmwareVersion,
  parseFirmwareVersion
} from './bridge-firmware-version';

describe('bridge-firmware-version', () => {
  it('parses and compares semantic firmware versions', () => {
    expect(parseFirmwareVersion('1.3.1')).toEqual({ major: 1, minor: 3, patch: 1 });
    expect(parseFirmwareVersion('invalid')).toBeNull();
    expect(compareFirmwareVersions('1.3.0', '1.3.1')).toBeLessThan(0);
    expect(compareFirmwareVersions('1.3.1', '1.3.1')).toBe(0);
    expect(compareFirmwareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareFirmwareVersions('x.y.z', '1.0.0')).toBeNull();
  });

  it('checks minimum supported version and available updates', () => {
    expect(isSupportedFirmwareVersion('0.9.0', '0.9.0')).toBe(true);
    expect(isSupportedFirmwareVersion('0.8.9', '0.9.0')).toBe(false);
    expect(firmwareUpdateAvailable('1.3.0', '1.3.1')).toEqual({
      currentVersion: '1.3.0',
      availableVersion: '1.3.1'
    });
    expect(firmwareUpdateAvailable('1.3.1', '1.3.1')).toBeNull();
  });
});
