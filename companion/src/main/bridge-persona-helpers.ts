import type { HostPersonaMode } from '../shared/protocol';

export function normalizeHostPersonaMode(mode: HostPersonaMode): HostPersonaMode {
  if (mode === 'dualsense-edge' || mode === 'xbox' || mode === 'ds4') {
    return mode;
  }
  return 'dualsense';
}

// The USB IDs each persona attaches with (usb_descriptors.c). Without a
// controller the bridge attaches bridge-only (1209:DB08) in every persona.
export const HOST_PERSONA_USB_IDS: Record<HostPersonaMode, string> = {
  dualsense: 'vid_054c&pid_0ce6',
  'dualsense-edge': 'vid_054c&pid_0df2',
  ds4: 'vid_054c&pid_09cc',
  xbox: 'vid_1209&pid_db05'
};

/** True when the path is a persona's attachment other than `mode`'s. */
export function pathShowsOtherHostPersona(path: string | null, mode: HostPersonaMode): boolean {
  const lowered = path?.toLowerCase() ?? '';
  return Object.entries(HOST_PERSONA_USB_IDS)
    .some(([persona, usbIds]) => persona !== mode && lowered.includes(usbIds));
}

/** "80%", "80% (charging)", or "80% (connected to power)". */
export function controllerBatteryText(batteryPercent: number, rawPowerState: number): string {
  if (rawPowerState === 0x01) return `${batteryPercent}% (charging)`;
  if (rawPowerState === 0x02) return `${batteryPercent}% (connected to power)`;
  return `${batteryPercent}%`;
}

export function hostPersonaModeLabel(mode: HostPersonaMode): string {
  if (mode === 'dualsense-edge') return 'DualSense Edge';
  if (mode === 'ds4') return 'DualShock 4';
  return mode === 'xbox' ? 'Xbox Controller' : 'DualSense';
}
