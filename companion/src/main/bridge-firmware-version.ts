import type { BridgeDiagnostics } from '../shared/types';

export function parseFirmwareVersion(version: string): { major: number; minor: number; patch: number } | null {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map((part) => Number.parseInt(part, 10));
  if (![major, minor, patch].every(Number.isFinite)) {
    return null;
  }
  return { major, minor, patch };
}

export function compareFirmwareVersions(left: string, right: string): number | null {
  const leftVersion = parseFirmwareVersion(left);
  const rightVersion = parseFirmwareVersion(right);
  if (!leftVersion || !rightVersion) {
    return null;
  }
  for (const part of ['major', 'minor', 'patch'] as const) {
    const delta = leftVersion[part] - rightVersion[part];
    if (delta !== 0) {
      return delta;
    }
  }
  return 0;
}

export function isSupportedFirmwareVersion(version: string, minSupportedVersion: string): boolean {
  const comparison = compareFirmwareVersions(version, minSupportedVersion);
  return comparison !== null && comparison >= 0;
}

export function firmwareUpdateAvailable(
  version: string,
  bundledVersion: string
): BridgeDiagnostics['firmwareUpdateAvailable'] {
  const comparison = compareFirmwareVersions(version, bundledVersion);
  if (comparison === null || comparison >= 0) {
    return null;
  }
  return {
    currentVersion: version,
    availableVersion: bundledVersion
  };
}
