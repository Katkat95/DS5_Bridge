import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  GlobalShortcutCoordinator,
  detectGlobalShortcutConflicts,
  isSystemReservedAccelerator,
  normalizeAccelerator,
  normalizeGlobalShortcuts
} from './global-shortcuts';
import type { GlobalShortcutActionId, GlobalShortcutBinding } from '../shared/types';

describe('global-shortcuts (task 183)', () => {
  it('normalizes accelerators canonically and rejects bare non-function keys', () => {
    expect(normalizeAccelerator('ctrl+shift+c')).toBe('CommandOrControl+Shift+C');
    expect(normalizeAccelerator('Shift + Alt + f9')).toBe('Alt+Shift+F9');
    expect(normalizeAccelerator('F10')).toBe('F10');
    expect(normalizeAccelerator('a')).toBeNull();
    expect(normalizeAccelerator('Ctrl+')).toBeNull();
    expect(normalizeAccelerator('')).toBeNull();
  });

  it('detects system-reserved and duplicate-action conflicts', () => {
    const bindings: GlobalShortcutBinding[] = [
      { action: 'toggle-competitive-mode', accelerator: 'CommandOrControl+Shift+F9', enabled: true },
      { action: 'cycle-game-profile', accelerator: 'Ctrl+Shift+F9', enabled: true },
      { action: 'toggle-mic-mute', accelerator: 'Alt+Tab', enabled: true },
      { action: 'toggle-window', accelerator: null, enabled: false }
    ];

    const normalized = normalizeGlobalShortcuts(bindings);
    const conflicts = detectGlobalShortcutConflicts(normalized);

    expect(isSystemReservedAccelerator('Alt+Tab')).toBe(true);
    expect(conflicts).toEqual([
      expect.objectContaining({
        action: 'cycle-game-profile',
        accelerator: 'CommandOrControl+Shift+F9',
        kind: 'duplicate-action',
        conflictingAction: 'toggle-competitive-mode'
      }),
      expect.objectContaining({
        action: 'toggle-mic-mute',
        accelerator: 'Alt+Tab',
        kind: 'system-reserved'
      })
    ]);
  });

  it('suspends global shortcuts during fullscreen foreground when policy is suspend-in-fullscreen', () => {
    let fullscreen = true;
    const registered = new Map<string, () => void>();
    const onAction = vi.fn<(action: GlobalShortcutActionId) => void>();

    const coordinator = new GlobalShortcutCoordinator({
      register: (accel, cb) => {
        registered.set(accel, cb);
        return true;
      },
      unregisterAll: () => registered.clear(),
      isFullscreenForeground: () => fullscreen,
      onAction
    });

    const settings = {
      globalShortcutsEnabled: true,
      globalShortcutFullscreenPolicy: 'suspend-in-fullscreen' as const,
      globalShortcuts: [
        ...DEFAULT_GLOBAL_SHORTCUTS.filter((b) => b.action !== 'toggle-competitive-mode'),
        { action: 'toggle-competitive-mode' as const, accelerator: 'CommandOrControl+Shift+F9', enabled: true }
      ]
    };

    const suspendedStatus = coordinator.sync(settings);
    expect(suspendedStatus.suspendedForFullscreen).toBe(true);
    expect(suspendedStatus.registeredActions).toEqual([]);
    expect(registered.size).toBe(0);

    fullscreen = false;
    const activeStatus = coordinator.sync(settings);
    expect(activeStatus.suspendedForFullscreen).toBe(false);
    expect(activeStatus.registeredActions).toEqual(['toggle-competitive-mode']);
    expect(registered.has('CommandOrControl+Shift+F9')).toBe(true);

    registered.get('CommandOrControl+Shift+F9')?.();
    expect(onAction).toHaveBeenCalledWith('toggle-competitive-mode');
  });

  it('reports os-registration-failed when another application holds the accelerator', () => {
    const coordinator = new GlobalShortcutCoordinator({
      register: () => false,
      unregisterAll: () => undefined,
      isFullscreenForeground: () => false,
      onAction: () => undefined
    });

    const status = coordinator.sync({
      globalShortcutsEnabled: true,
      globalShortcutFullscreenPolicy: 'allow-in-fullscreen',
      globalShortcuts: [
        { action: 'toggle-window', accelerator: 'CommandOrControl+Shift+D', enabled: true }
      ]
    });

    expect(status.registeredActions).toEqual([]);
    expect(status.conflicts).toEqual([
      expect.objectContaining({
        action: 'toggle-window',
        accelerator: 'CommandOrControl+Shift+D',
        kind: 'os-registration-failed'
      })
    ]);
  });
});
