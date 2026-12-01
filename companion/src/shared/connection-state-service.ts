/**
 * ConnectionStateService (Single Source of Truth)
 *
 * Centralizes transport link state:
 * - USB wired vs Bluetooth wireless vs disconnected
 * - HID handle status: disconnected vs locked-by-third-party vs ready
 * - Charge-only USB-C cable suspicion
 * - Simultaneous USB + Bluetooth duplicate controller detection
 */

export type TransportLinkMode = 'disconnected' | 'usb-wired' | 'bluetooth-wireless';
export type HidAccessState = 'disconnected' | 'locked-by-third-party' | 'ready';

export interface ConnectionStateInput {
  bridgeConnected: boolean;
  controllerConnected: boolean;
  controllerTransport: 'none' | 'usb' | 'bluetooth';
  hidAccessState: HidAccessState;
  hidLockHolderName?: string | null;
  usbPowerPresentWithoutData?: boolean;
  simultaneousUsbAndBtDetected?: boolean;
  radioLinkQualityPercent?: number | null;
}

export interface ConnectionStateSnapshot {
  linkMode: TransportLinkMode;
  hidAccessState: HidAccessState;
  hidLockHolderName: string | null;
  chargeOnlyCableSuspected: boolean;
  usbBtDuplicateDetected: boolean;
  radioLinkQualityPercent: number | null;
  radioInterferenceWarning: boolean;
}

export class ConnectionStateService {
  private current: ConnectionStateSnapshot = {
    linkMode: 'disconnected',
    hidAccessState: 'disconnected',
    hidLockHolderName: null,
    chargeOnlyCableSuspected: false,
    usbBtDuplicateDetected: false,
    radioLinkQualityPercent: null,
    radioInterferenceWarning: false
  };

  update(input: ConnectionStateInput): ConnectionStateSnapshot {
    let linkMode: TransportLinkMode = 'disconnected';
    if (input.bridgeConnected && input.controllerConnected) {
      linkMode = input.controllerTransport === 'usb' ? 'usb-wired' : 'bluetooth-wireless';
    }

    const radioQuality = typeof input.radioLinkQualityPercent === 'number' && Number.isFinite(input.radioLinkQualityPercent)
      ? Math.max(0, Math.min(100, Math.round(input.radioLinkQualityPercent)))
      : null;

    this.current = {
      linkMode,
      hidAccessState: input.hidAccessState,
      hidLockHolderName: input.hidLockHolderName ?? null,
      chargeOnlyCableSuspected: Boolean(input.usbPowerPresentWithoutData && !input.bridgeConnected),
      usbBtDuplicateDetected: Boolean(input.simultaneousUsbAndBtDetected),
      radioLinkQualityPercent: radioQuality,
      radioInterferenceWarning: radioQuality !== null && radioQuality < 55
    };

    return this.getSnapshot();
  }

  getSnapshot(): ConnectionStateSnapshot {
    return { ...this.current };
  }
}
