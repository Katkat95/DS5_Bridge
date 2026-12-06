// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LocalizationContext, type LocalizationContextValue } from '../../common/localization/context';
import { HardwareHealthRow } from './HardwareHealthRow';
import { deriveRp2350HardwareHealth } from './hardware-health-model';

describe('RP2350 Hardware Health UI (task 185)', () => {
  it('derives active slot, boot reason, thermal/brownout alerts, and BT/USB link quality', () => {
    const healthy = deriveRp2350HardwareHealth({
      firmwareVersion: '1.2.0',
      activeSlot: 'B',
      resetEvidence: {
        watchdogReset: false,
        evidenceValid: true,
        phase: 'main-loop',
        reason: 'unknown',
        consecutiveAbnormalResets: 0,
        uptimeBeforeResetMs: 0,
        detail: 0,
        uptimeMs: 12_000
      },
      radioTelemetry: {
        controllerConnected: true,
        rawRssiDbm: -52,
        smoothedRssiDbm: -54,
        linkQuality: 230,
        afhSupported: true,
        afhMapValid: true,
        afhEnabled: true,
        afhBandDegraded: false,
        afhActiveChannels: 79,
        cadenceAlertLevel: 0,
        txPacketLossCount: 0,
        txRetransmissionCount: 0,
        rxPacketLossCount: 0,
        afhDegradedEvents: 0,
        throttledDeferrals: 0,
        protocolVersion: '1.21'
      },
      powerAlert: { thermalAlert: false, brownoutAlert: false }
    });

    expect(healthy.slotLabel).toBe('Slot B');
    expect(healthy.slotTone).toBe('good');
    expect(healthy.bootReasonLabel).toBe('Normal start');
    expect(healthy.powerAlertLabel).toBe('Normal');
    expect(healthy.powerTone).toBe('good');
    expect(healthy.linkQualityLabel).toContain('USB OK · BT active');
    expect(healthy.linkQualityLabel).toContain('-54 dBm');
    expect(healthy.linkTone).toBe('good');

    const degraded = deriveRp2350HardwareHealth({
      firmwareVersion: '1.1.0',
      activeSlot: 'A',
      protocolCompatibility: {
        negotiatedProtocolVersion: '1.10',
        companionProtocolVersion: '1.21',
        rollbackDetected: true,
        degradedCompatibilityMode: false,
        unsupportedFeatures: [],
        reason: 'rollback'
      },
      powerAlert: { thermalAlert: false, brownoutAlert: true },
      radioTelemetry: {
        controllerConnected: true,
        rawRssiDbm: -78,
        smoothedRssiDbm: -76,
        linkQuality: 120,
        afhSupported: true,
        afhMapValid: true,
        afhEnabled: true,
        afhBandDegraded: true,
        afhActiveChannels: 30,
        cadenceAlertLevel: 1,
        txPacketLossCount: 4,
        txRetransmissionCount: 8,
        rxPacketLossCount: 1,
        afhDegradedEvents: 2,
        throttledDeferrals: 3,
        protocolVersion: '1.21'
      }
    });

    expect(degraded.slotLabel).toBe('Slot A (Rollback)');
    expect(degraded.slotTone).toBe('warn');
    expect(degraded.powerAlertLabel).toBe('Brownout / undervoltage alert');
    expect(degraded.powerTone).toBe('bad');
    expect(degraded.linkQualityLabel).toContain('BT degraded');
    expect(degraded.linkTone).toBe('warn');
  });

  it('renders HardwareHealthRow with all four RP2350 health fields', () => {
    const localization = {
      locale: 'en',
      direction: 'ltr',
      preference: 'en',
      options: [],
      translate: (text: string) => text,
      setPreference: () => undefined
    } as LocalizationContextValue;
    const html = renderToStaticMarkup(
      <LocalizationContext.Provider value={localization}>
        <HardwareHealthRow
          health={{
            firmwareVersion: '1.2.0',
            activeSlot: 'A',
            powerAlert: { thermalAlert: true, brownoutAlert: false }
          }}
        />
      </LocalizationContext.Provider>
    );

    expect(html).toContain('RP2350 Hardware Health');
    expect(html).toContain('Slot A');
    expect(html).toContain('Normal start');
    expect(html).toContain('Thermal throttling active');
    expect(html).toContain('USB OK · Bridge-only');
  });
});
