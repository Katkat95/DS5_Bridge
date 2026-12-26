export type CompanionLiteSetupIssue = 'missing-libusb' | 'linux-udev';

export const LIBUSB_INSTALL_COMMAND = 'npm install --no-save usb';
export const LINUX_UDEV_INSTALL_COMMAND =
  'sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/ && sudo udevadm control --reload-rules && sudo udevadm trigger';

/**
 * Detects actionable macOS/Linux Companion Lite setup issues from the current
 * host platform and latest bridge diagnostic error. Always returns null on Windows.
 */
export function detectCompanionLiteSetupIssue(
  hostPlatform: string | undefined,
  lastError: string | null | undefined
): CompanionLiteSetupIssue | null {
  if (!hostPlatform || hostPlatform === 'win32') {
    return null;
  }
  const message = lastError ?? '';
  if (/optional "usb" \(libusb\)|cannot find module ['"]usb['"]|module_not_found/i.test(message)) {
    return 'missing-libusb';
  }
  if (
    hostPlatform === 'linux'
    && /LIBUSB_ERROR_ACCESS|permission denied|EACCES/i.test(message)
  ) {
    return 'linux-udev';
  }
  return null;
}

export function companionLiteSetupCommand(issue: CompanionLiteSetupIssue): string {
  return issue === 'missing-libusb' ? LIBUSB_INSTALL_COMMAND : LINUX_UDEV_INSTALL_COMMAND;
}
