import type { BridgeRadioTelemetryPayload, ResetEvidencePayload } from '@shared/protocol';
import type { BridgeStateKind, IpcHealthCounters, ProtocolCompatibilityState } from '@shared/types';
import { lastRestartText } from './reset-evidence';

export type HealthTone = 'good' | 'warn' | 'bad' | 'idle';

export interface Rp2350HardwareHealthInput {
  readonly firmwareVersion: string | null;
  readonly connected?: boolean;
  readonly connectionState?: BridgeStateKind | null;
  readonly activeSlot?: 'A' | 'B' | null;
  readonly resetEvidence?: ResetEvidencePayload | null;
  readonly protocolCompatibility?: ProtocolCompatibilityState | null;
  readonly radioTelemetry?: BridgeRadioTelemetryPayload | null;
  readonly ipcHealth?: IpcHealthCounters | null;
  readonly powerAlert?: {
    readonly thermalAlert: boolean;
    readonly brownoutAlert: boolean;
  } | null;
  readonly lastError?: string | null;
}

export interface Rp2350HardwareHealthSummary {
  readonly slotLabel: string;
  readonly slotTone: HealthTone;
  readonly bootReasonLabel: string;
  readonly bootTone: HealthTone;
  readonly powerAlertLabel: string;
  readonly powerTone: HealthTone;
  readonly linkQualityLabel: string;
  readonly linkTone: HealthTone;
}

export function deriveRp2350HardwareHealth(
  input: Rp2350HardwareHealthInput,
  translate: (text: string) => string = (text) => text
): Rp2350HardwareHealthSummary {
  const rollbackDetected = Boolean(input.protocolCompatibility?.rollbackDetected);
  const slotLabel = input.activeSlot
    ? rollbackDetected
      ? `Slot ${input.activeSlot} (Rollback)`
      : `Slot ${input.activeSlot}`
    : rollbackDetected
      ? 'Rollback active'
      : input.firmwareVersion
        ? 'Slot A'
        : 'Unknown';
  const slotTone: HealthTone = rollbackDetected
    ? 'warn'
    : input.firmwareVersion
      ? 'good'
      : 'idle';

  const evidence = input.resetEvidence ?? null;
  const bootReasonLabel = evidence ? lastRestartText(evidence, translate) : 'Normal start';
  const bootTone: HealthTone = evidence?.watchdogReset ? 'warn' : input.firmwareVersion ? 'good' : 'idle';

  const errorText = (input.lastError ?? '').toLowerCase();
  const reasonText = (evidence?.reason ?? '').toLowerCase();
  const thermalAlert = Boolean(input.powerAlert?.thermalAlert) || errorText.includes('thermal') || reasonText.includes('thermal');
  const brownoutAlert = Boolean(input.powerAlert?.brownoutAlert) || errorText.includes('brownout') || reasonText.includes('brownout');

  let powerAlertLabel = 'Normal';
  let powerTone: HealthTone = input.firmwareVersion ? 'good' : 'idle';
  if (brownoutAlert && thermalAlert) {
    powerAlertLabel = 'Thermal + Brownout alert';
    powerTone = 'bad';
  } else if (brownoutAlert) {
    powerAlertLabel = 'Brownout / undervoltage alert';
    powerTone = 'bad';
  } else if (thermalAlert) {
    powerAlertLabel = 'Thermal throttling active';
    powerTone = 'warn';
  }

  const isBridgeConnected = input.connected ?? (input.firmwareVersion !== null);
  const radio = input.radioTelemetry ?? null;
  const ipc = input.ipcHealth ?? null;
  const hasIpcIssue = Boolean(ipc && (ipc.brokenPipeCount > 0 || ipc.rejectedFrames > 0));

  let linkQualityLabel = 'Disconnected';
  let linkTone: HealthTone = 'idle';

  if (isBridgeConnected) {
    if (radio?.controllerConnected) {
      const qualityParts: string[] = [];
      if (radio.linkQuality !== null) {
        const pct = Math.round((radio.linkQuality / 255) * 100);
        qualityParts.push(`${pct}%`);
      }
      if (radio.smoothedRssiDbm !== null) {
        qualityParts.push(`${radio.smoothedRssiDbm} dBm`);
      }
      const radioSuffix = qualityParts.length > 0 ? ` (${qualityParts.join(', ')})` : '';
      if (radio.afhBandDegraded || radio.cadenceAlertLevel > 0) {
        linkQualityLabel = `USB OK · BT degraded${radioSuffix}`;
        linkTone = 'warn';
      } else {
        linkQualityLabel = `USB OK · BT active${radioSuffix}`;
        linkTone = hasIpcIssue ? 'warn' : 'good';
      }
    } else {
      linkQualityLabel = hasIpcIssue ? 'USB degraded · Bridge-only' : 'USB OK · Bridge-only';
      linkTone = hasIpcIssue ? 'warn' : 'good';
    }
  }

  return {
    slotLabel,
    slotTone,
    bootReasonLabel,
    bootTone,
    powerAlertLabel,
    powerTone,
    linkQualityLabel,
    linkTone
  };
}
