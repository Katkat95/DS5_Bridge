import { describe, expect, it } from 'vitest';
import { AppStateStore } from './app-state-store';
import { BatteryPolicyCoordinator } from './battery-policy';
import { ConnectionStateService } from './connection-state-service';
import { LedHidSmoother, resolveLedPolicy } from './led-policy-controller';
import { ProfileSelectionCoordinator } from './profile-selection-coordinator';

describe('6 Single Sources of Truth', () => {
  it('BatteryPolicyCoordinator enforces <5% mandatory safety, opt-in ergonomic threshold, and 75<->80% hysteresis', () => {
    const coordinator = new BatteryPolicyCoordinator();

    // Hysteresis: 75% -> 78% stays 75%, 80% steps up
    expect(coordinator.smoothPercent(75, 'discharging')).toBe(75);
    expect(coordinator.smoothPercent(78, 'discharging')).toBe(75);
    expect(coordinator.smoothPercent(80, 'discharging')).toBe(80);

    // Mandatory <5% safety when discharging
    const critical = coordinator.evaluate({
      rawPercent: 4,
      chargeState: 'discharging',
      ergonomicReductionEnabled: false,
      ergonomicThresholdPercent: 20
    });
    expect(critical.criticalSafetyActive).toBe(true);
    expect(critical.lowBatteryLedAlert).toBe(true);
    expect(critical.effectiveHapticsScalePercent).toBe(25);
    expect(critical.effectiveTriggerScalePercent).toBe(35);

    // Immediate cut-off of low battery alert and safety when charging
    const charging = coordinator.evaluate({
      rawPercent: 4,
      chargeState: 'charging',
      ergonomicReductionEnabled: true,
      ergonomicThresholdPercent: 20
    });
    expect(charging.lowBatteryLedAlert).toBe(false);
    expect(charging.criticalSafetyActive).toBe(false);
    expect(charging.effectiveHapticsScalePercent).toBe(100);
  });

  it('LedPolicyController enforces strict priority, OLED ceiling, and 30-50 ms HID smoothing', () => {
    const reset = resolveLedPolicy({
      shutdownOrGameExitReset: true,
      lowBatteryAlert: true,
      isCharging: false,
      activeMode: 'quiet',
      profileColorHex: '#00FF00',
      profileBrightnessPercent: 100,
      oledCeilingPercent: 40,
      ledEnabled: true
    });
    expect(reset.reason).toBe('reset-off');
    expect(reset.effectiveBrightnessPercent).toBe(0);

    const lowBat = resolveLedPolicy({
      shutdownOrGameExitReset: false,
      lowBatteryAlert: true,
      isCharging: false,
      activeMode: 'quiet',
      profileColorHex: '#00FF00',
      profileBrightnessPercent: 100,
      oledCeilingPercent: 40,
      ledEnabled: true
    });
    expect(lowBat.reason).toBe('low-battery');
    expect(lowBat.effectiveBrightnessPercent).toBe(40);

    const smoother = new LedHidSmoother(40);
    const profileLed = resolveLedPolicy({
      shutdownOrGameExitReset: false,
      lowBatteryAlert: false,
      isCharging: false,
      activeMode: 'none',
      profileColorHex: '#123456',
      profileBrightnessPercent: 90,
      oledCeilingPercent: 50,
      ledEnabled: true
    });
    expect(profileLed.effectiveBrightnessPercent).toBe(50);
    expect(smoother.enqueue(profileLed, 1000)).not.toBeNull();
    expect(smoother.enqueue(profileLed, 1020)).toBeNull();
    expect(smoother.flushIfDue(1045)).not.toBeNull();
  });

  it('ProfileSelectionCoordinator separates active vs inspected profile, pauses auto-switch, and supports Undo', () => {
    const coord = new ProfileSelectionCoordinator<{ name: string }>();
    coord.setActiveAppliedProfile('game-1');
    coord.setInspectedProfile('game-2');
    expect(coord.canAutoSwitchTo('game-3')).toBe(true);

    coord.markDraft(true, { name: 'Before Edit' });
    expect(coord.getState().isAutoSwitchPaused).toBe(true);
    expect(coord.getState().pauseReason).toBe('unsaved-draft');
    expect(coord.canAutoSwitchTo('game-3')).toBe(false);

    const undone = coord.undoLastEdit();
    expect(undone).toEqual({ name: 'Before Edit' });
    expect(coord.getState().isAutoSwitchPaused).toBe(false);
  });

  it('ConnectionStateService & AppStateStore synchronize 3 status pills', () => {
    const conn = new ConnectionStateService();
    const connSnap = conn.update({
      bridgeConnected: true,
      controllerConnected: true,
      controllerTransport: 'bluetooth',
      hidAccessState: 'ready',
      simultaneousUsbAndBtDetected: false,
      radioLinkQualityPercent: 85
    });

    const bat = new BatteryPolicyCoordinator().evaluate({
      rawPercent: 70,
      chargeState: 'discharging',
      ergonomicReductionEnabled: false,
      ergonomicThresholdPercent: 20
    });

    const pills = AppStateStore.buildPills({
      bridgeConnected: true,
      bridgeBoardLabel: 'Pico 2 W',
      connection: connSnap,
      battery: bat,
      controllerName: 'DualSense Edge',
      activeProfileName: 'Astro Bot',
      temporaryQuietMode: false,
      audioActive: true,
      wasapiExclusivePaused: false
    });

    expect(pills.donglePill.severity).toBe('ok');
    expect(pills.controllerPill.labelKey).toBe('pill.controller.bluetooth');
    expect(pills.audioProfilePill.detailText).toBe('Astro Bot');
  });
});
