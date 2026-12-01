import type { ConnectionStateSnapshot } from './connection-state-service';
import type { BatteryPolicyDecision } from './battery-policy';
import type { LedPolicyOutput } from './led-policy-controller';
import type { ProfileSelectionState } from './profile-selection-coordinator';

/**
 * AppStateStore (Single Source of Truth)
 *
 * Reactive state store synchronizing:
 * - Main window (Electron/React)
 * - 3 clickable status pills (Dongle, Controller, Audio/Profile)
 * - System Tray tooltip & quick actions
 */

export type PillSeverity = 'ok' | 'warning' | 'error' | 'inactive';

export interface StatusPillState {
  id: 'dongle' | 'controller' | 'audio-profile';
  severity: PillSeverity;
  labelKey: string;
  detailText: string;
  targetTab: 'devices' | 'overview' | 'audio' | 'games';
}

export interface UnifiedAppState {
  donglePill: StatusPillState;
  controllerPill: StatusPillState;
  audioProfilePill: StatusPillState;
  connection: ConnectionStateSnapshot;
  battery: BatteryPolicyDecision;
  led: LedPolicyOutput;
  profileSelection: ProfileSelectionState;
  temporaryQuietMode: boolean;
  isWindowMinimizedToTray: boolean;
  gpuSleepActive: boolean;
}

export type AppStateListener = (state: UnifiedAppState) => void;

export class AppStateStore {
  private state: UnifiedAppState;
  private readonly listeners = new Set<AppStateListener>();

  constructor(initialState: UnifiedAppState) {
    this.state = initialState;
  }

  getState(): UnifiedAppState {
    return this.state;
  }

  update(patch: Partial<UnifiedAppState>): UnifiedAppState {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
    return this.state;
  }

  subscribe(listener: AppStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  static buildPills(params: {
    bridgeConnected: boolean;
    bridgeBoardLabel: string;
    connection: ConnectionStateSnapshot;
    battery: BatteryPolicyDecision;
    controllerName: string | null;
    activeProfileName: string | null;
    temporaryQuietMode: boolean;
    audioActive: boolean;
    wasapiExclusivePaused: boolean;
  }): {
    donglePill: StatusPillState;
    controllerPill: StatusPillState;
    audioProfilePill: StatusPillState;
  } {
    const donglePill: StatusPillState = !params.bridgeConnected
      ? {
          id: 'dongle',
          severity: params.connection.hidAccessState === 'locked-by-third-party' ? 'warning' : 'error',
          labelKey: params.connection.chargeOnlyCableSuspected
            ? 'pill.dongle.chargeOnly'
            : params.connection.hidAccessState === 'locked-by-third-party'
              ? 'pill.dongle.locked'
              : 'pill.dongle.disconnected',
          detailText: params.connection.hidLockHolderName ?? params.bridgeBoardLabel,
          targetTab: 'devices'
        }
      : {
          id: 'dongle',
          severity: params.connection.usbBtDuplicateDetected ? 'warning' : 'ok',
          labelKey: params.connection.usbBtDuplicateDetected ? 'pill.dongle.usbBtDuplicate' : 'pill.dongle.ready',
          detailText: params.bridgeBoardLabel,
          targetTab: 'devices'
        };

    const controllerPill: StatusPillState = params.connection.linkMode === 'disconnected'
      ? {
          id: 'controller',
          severity: 'inactive',
          labelKey: 'pill.controller.disconnected',
          detailText: '—',
          targetTab: 'devices'
        }
      : {
          id: 'controller',
          severity: params.battery.criticalSafetyActive
            ? 'error'
            : params.battery.lowBatteryLedAlert || params.connection.radioInterferenceWarning
              ? 'warning'
              : 'ok',
          labelKey: params.connection.linkMode === 'usb-wired'
            ? 'pill.controller.usb'
            : 'pill.controller.bluetooth',
          detailText: [
            params.controllerName ?? 'DualSense',
            params.battery.smoothedPercent !== null ? `${params.battery.smoothedPercent}%` : null
          ].filter(Boolean).join(' · '),
          targetTab: 'overview'
        };

    const audioProfilePill: StatusPillState = {
      id: 'audio-profile',
      severity: params.wasapiExclusivePaused
        ? 'warning'
        : params.temporaryQuietMode
          ? 'inactive'
          : params.audioActive
            ? 'ok'
            : 'inactive',
      labelKey: params.wasapiExclusivePaused
        ? 'pill.audio.exclusivePaused'
        : params.temporaryQuietMode
          ? 'pill.audio.quiet'
          : 'pill.audio.active',
      detailText: params.activeProfileName ?? 'Default',
      targetTab: 'games'
    };

    return { donglePill, controllerPill, audioProfilePill };
  }
}
