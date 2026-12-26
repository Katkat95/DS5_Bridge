import { describe, expect, it } from 'vitest';
import {
  LIBUSB_INSTALL_COMMAND,
  LINUX_UDEV_INSTALL_COMMAND,
  companionLiteSetupCommand,
  detectCompanionLiteSetupIssue
} from './companion-lite-setup';

describe('companion-lite-setup', () => {
  it('always returns null on Windows or unknown platform', () => {
    expect(detectCompanionLiteSetupIssue('win32', 'LIBUSB_ERROR_ACCESS')).toBeNull();
    expect(detectCompanionLiteSetupIssue(undefined, 'optional "usb" (libusb)')).toBeNull();
  });

  it('detects missing libusb on macOS and Linux', () => {
    expect(detectCompanionLiteSetupIssue(
      'darwin',
      'Companion Lite requires the optional "usb" (libusb) package on macOS/Linux.'
    )).toBe('missing-libusb');
    expect(detectCompanionLiteSetupIssue('linux', "Cannot find module 'usb'")).toBe('missing-libusb');
    expect(companionLiteSetupCommand('missing-libusb')).toBe(LIBUSB_INSTALL_COMMAND);
  });

  it('detects Linux udev permission errors only on Linux', () => {
    expect(detectCompanionLiteSetupIssue('linux', 'LIBUSB_ERROR_ACCESS')).toBe('linux-udev');
    expect(detectCompanionLiteSetupIssue('linux', 'Error: EACCES permission denied')).toBe('linux-udev');
    expect(detectCompanionLiteSetupIssue('darwin', 'LIBUSB_ERROR_ACCESS')).toBeNull();
    expect(companionLiteSetupCommand('linux-udev')).toBe(LINUX_UDEV_INSTALL_COMMAND);
  });
});
