// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { AppStateStore } from '../../../shared/app-state-store';
import { BatteryPolicyCoordinator } from '../../../shared/battery-policy';
import { ConnectionStateService } from '../../../shared/connection-state-service';
import { StatusPillsBanner } from './StatusPillsBanner';

describe('StatusPillsBanner', () => {
  it('renders 3 clickable status pills and a temporary Quiet Mode toggle', () => {
    const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
    environment.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    const conn = new ConnectionStateService().update({
      bridgeConnected: true,
      controllerConnected: true,
      controllerTransport: 'bluetooth',
      hidAccessState: 'ready'
    });
    const bat = new BatteryPolicyCoordinator().evaluate({
      rawPercent: 80,
      chargeState: 'discharging',
      ergonomicReductionEnabled: false,
      ergonomicThresholdPercent: 20
    });
    const pills = AppStateStore.buildPills({
      bridgeConnected: true,
      bridgeBoardLabel: 'Pico 2 W',
      connection: conn,
      battery: bat,
      controllerName: 'DualSense',
      activeProfileName: 'Returnal',
      temporaryQuietMode: false,
      audioActive: true,
      wasapiExclusivePaused: false
    });

    const onSelectTab = vi.fn();
    const onToggleQuietMode = vi.fn();

    try {
      act(() => {
        root.render(
          <StatusPillsBanner
            {...pills}
            temporaryQuietMode={false}
            onSelectTab={onSelectTab}
            onToggleQuietMode={onToggleQuietMode}
          />
        );
      });

      const dongleBtn = container.querySelector('[data-pill-id="dongle"]') as HTMLButtonElement;
      const audioBtn = container.querySelector('[data-pill-id="audio-profile"]') as HTMLButtonElement;
      const quietBtn = container.querySelector('.status-pill-quiet-toggle') as HTMLButtonElement;

      act(() => { dongleBtn.click(); });
      expect(onSelectTab).toHaveBeenCalledWith('devices');

      act(() => { audioBtn.click(); });
      expect(onSelectTab).toHaveBeenCalledWith('games');

      act(() => { quietBtn.click(); });
      expect(onToggleQuietMode).toHaveBeenCalledTimes(1);
    } finally {
      act(() => { root.unmount(); });
      container.remove();
    }
  });
});
