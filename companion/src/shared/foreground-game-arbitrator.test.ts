import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SWITCH_HYSTERESIS_MS,
  ForegroundGameArbitrator,
  type RunningGameCandidate
} from './foreground-game-arbitrator';

describe('ForegroundGameArbitrator', () => {
  const gameA: RunningGameCandidate = {
    profileId: 'elden-ring',
    processId: 1001,
    executableName: 'eldenring.exe',
    isForeground: true,
    startedAtMs: 100
  };

  const gameB: RunningGameCandidate = {
    profileId: 'rocket-league',
    processId: 2002,
    executableName: 'RocketLeague.exe',
    isForeground: false,
    startedAtMs: 200
  };

  it('clamps hysteresis within 1.5s-2.0s and avoids flicker on rapid Alt-Tab', () => {
    const arbitrator = new ForegroundGameArbitrator(1750);
    expect(arbitrator.configuredHysteresisMs).toBe(DEFAULT_SWITCH_HYSTERESIS_MS);

    // Initial foreground selection
    const d1 = arbitrator.evaluate([gameA, gameB], 1000);
    expect(d1.activeCandidate?.profileId).toBe('elden-ring');
    expect(d1.switched).toBe(true);

    // Rapid Alt-Tab to gameB for 1000ms (< 1750ms) then back to gameA
    const d2 = arbitrator.evaluate(
      [
        { ...gameA, isForeground: false },
        { ...gameB, isForeground: true }
      ],
      2000
    );
    expect(d2.activeCandidate?.profileId).toBe('elden-ring');
    expect(d2.pendingCandidate?.profileId).toBe('rocket-league');
    expect(d2.switched).toBe(false);
    expect(d2.reason).toBe('hysteresis-pending');

    // Still under hysteresis at +1500ms
    const d3 = arbitrator.evaluate(
      [
        { ...gameA, isForeground: false },
        { ...gameB, isForeground: true }
      ],
      3500
    );
    expect(d3.activeCandidate?.profileId).toBe('elden-ring');
    expect(d3.switched).toBe(false);

    // User Alt-Tabs back to gameA at +1600ms -> pending switch cancelled
    const d4 = arbitrator.evaluate([gameA, gameB], 3600);
    expect(d4.activeCandidate?.profileId).toBe('elden-ring');
    expect(d4.pendingCandidate).toBeNull();
    expect(d4.reason).toBe('retained-active');
  });

  it('commits switch once another game holds foreground past hysteresis', () => {
    const arbitrator = new ForegroundGameArbitrator(1500);
    arbitrator.evaluate([gameA, gameB], 1000);

    arbitrator.evaluate(
      [
        { ...gameA, isForeground: false },
        { ...gameB, isForeground: true }
      ],
      2000
    );

    const committed = arbitrator.evaluate(
      [
        { ...gameA, isForeground: false },
        { ...gameB, isForeground: true }
      ],
      3500
    );
    expect(committed.switched).toBe(true);
    expect(committed.activeCandidate?.profileId).toBe('rocket-league');
    expect(committed.reason).toBe('hysteresis-committed');
  });

  it('deterministically falls back when active game exits or no game is foreground', () => {
    const arbitrator = new ForegroundGameArbitrator(1750);
    arbitrator.evaluate([gameA, gameB], 1000);

    // Alt-Tab to desktop (neither foreground) -> retains gameA
    const desktop = arbitrator.evaluate(
      [
        { ...gameA, isForeground: false },
        { ...gameB, isForeground: false }
      ],
      2000
    );
    expect(desktop.activeCandidate?.profileId).toBe('elden-ring');
    expect(desktop.switched).toBe(false);

    // gameA exits -> immediately switches to gameB
    const exited = arbitrator.evaluate([{ ...gameB, isForeground: false }], 3000);
    expect(exited.activeCandidate?.profileId).toBe('rocket-league');
    expect(exited.switched).toBe(true);
    expect(exited.reason).toBe('active-exited-fallback');
  });
});
