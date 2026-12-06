import type {
  CompanionSettings,
  GlobalShortcutActionId,
  GlobalShortcutBinding,
  GlobalShortcutConflict,
  GlobalShortcutFullscreenPolicy,
  GlobalShortcutStatus
} from '../shared/types';

export const GLOBAL_SHORTCUT_ACTION_IDS: readonly GlobalShortcutActionId[] = [
  'toggle-competitive-mode',
  'cycle-game-profile',
  'toggle-mic-mute',
  'toggle-window'
];

export const DEFAULT_GLOBAL_SHORTCUTS: readonly GlobalShortcutBinding[] = GLOBAL_SHORTCUT_ACTION_IDS.map((action) => ({
  action,
  accelerator: null,
  enabled: false
}));

const MODIFIER_ORDER = ['CommandOrControl', 'Alt', 'Shift', 'Super'] as const;
type CanonicalModifier = typeof MODIFIER_ORDER[number];

const MODIFIER_ALIASES: Record<string, CanonicalModifier> = {
  ctrl: 'CommandOrControl',
  control: 'CommandOrControl',
  cmd: 'CommandOrControl',
  command: 'CommandOrControl',
  cmdorctrl: 'CommandOrControl',
  commandorcontrol: 'CommandOrControl',
  alt: 'Alt',
  option: 'Alt',
  altgr: 'Alt',
  shift: 'Shift',
  win: 'Super',
  super: 'Super',
  meta: 'Super'
};

const SPECIAL_KEY_ALIASES: Record<string, string> = {
  esc: 'Escape',
  escape: 'Escape',
  enter: 'Return',
  return: 'Return',
  space: 'Space',
  spacebar: 'Space',
  ' ': 'Space',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  ins: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  arrowup: 'Up',
  up: 'Up',
  arrowdown: 'Down',
  down: 'Down',
  arrowleft: 'Left',
  left: 'Left',
  arrowright: 'Right',
  right: 'Right',
  printscreen: 'PrintScreen',
  prtsc: 'PrintScreen',
  plus: 'Plus',
  minus: '-',
  comma: ',',
  period: '.',
  mediaplaypause: 'MediaPlayPause',
  medianexttrack: 'MediaNextTrack',
  mediaprevioustrack: 'MediaPreviousTrack',
  mediastop: 'MediaStop',
  volumeup: 'VolumeUp',
  volumedown: 'VolumeDown',
  volumemute: 'VolumeMute'
};

const SYSTEM_RESERVED_ACCELERATORS = new Set<string>([
  'Alt+Tab',
  'Alt+Shift+Tab',
  'Alt+F4',
  'CommandOrControl+Alt+Delete',
  'CommandOrControl+Shift+Escape',
  'Super+L',
  'Super+D',
  'Super+E',
  'Super+R',
  'Super+Tab',
  'PrintScreen'
]);

function normalizePrimaryKey(rawKey: string): string | null {
  const trimmed = rawKey.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (SPECIAL_KEY_ALIASES[lower]) {
    return SPECIAL_KEY_ALIASES[lower];
  }
  const fnMatch = /^f([1-9]|1[0-9]|2[0-4])$/i.exec(trimmed);
  if (fnMatch) {
    return `F${fnMatch[1]}`;
  }
  if (/^[a-z0-9]$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[`\-=\[\]\\;',./]$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function isStandaloneAllowedKey(key: string): boolean {
  return /^F([1-9]|1[0-9]|2[0-4])$/.test(key)
    || key.startsWith('Media')
    || key.startsWith('Volume')
    || key === 'PrintScreen';
}

export function normalizeAccelerator(input: string | null | undefined): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const parts = trimmed.split('+').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const modifiers = new Set<CanonicalModifier>();
  let primaryKey: string | null = null;

  for (const part of parts) {
    const mod = MODIFIER_ALIASES[part.toLowerCase()];
    if (mod) {
      modifiers.add(mod);
      continue;
    }
    if (primaryKey !== null) {
      // Multiple non-modifier keys in one shortcut are invalid.
      return null;
    }
    primaryKey = normalizePrimaryKey(part);
    if (!primaryKey) {
      return null;
    }
  }

  if (!primaryKey) return null;
  if (modifiers.size === 0 && !isStandaloneAllowedKey(primaryKey)) {
    return null;
  }

  const orderedModifiers = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  return [...orderedModifiers, primaryKey].join('+');
}

export function isSystemReservedAccelerator(accelerator: string): boolean {
  const normalized = normalizeAccelerator(accelerator);
  return normalized !== null && SYSTEM_RESERVED_ACCELERATORS.has(normalized);
}

export function normalizeGlobalShortcutFullscreenPolicy(value: unknown): GlobalShortcutFullscreenPolicy {
  return value === 'allow-in-fullscreen' ? 'allow-in-fullscreen' : 'suspend-in-fullscreen';
}

export function normalizeGlobalShortcuts(value: unknown): GlobalShortcutBinding[] {
  const byAction = new Map<GlobalShortcutActionId, GlobalShortcutBinding>();
  for (const fallback of DEFAULT_GLOBAL_SHORTCUTS) {
    byAction.set(fallback.action, { ...fallback });
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as Partial<GlobalShortcutBinding>;
      if (!GLOBAL_SHORTCUT_ACTION_IDS.includes(candidate.action as GlobalShortcutActionId)) {
        continue;
      }
      const action = candidate.action as GlobalShortcutActionId;
      const accelerator = normalizeAccelerator(candidate.accelerator);
      byAction.set(action, {
        action,
        accelerator,
        enabled: Boolean(candidate.enabled) && accelerator !== null
      });
    }
  }
  return GLOBAL_SHORTCUT_ACTION_IDS.map((action) => byAction.get(action)!);
}

export function detectGlobalShortcutConflicts(bindings: readonly GlobalShortcutBinding[]): GlobalShortcutConflict[] {
  const conflicts: GlobalShortcutConflict[] = [];
  const seenAccelerators = new Map<string, GlobalShortcutActionId>();

  for (const binding of bindings) {
    if (!binding.enabled || !binding.accelerator) continue;
    const normalized = normalizeAccelerator(binding.accelerator);
    if (!normalized) continue;

    if (isSystemReservedAccelerator(normalized)) {
      conflicts.push({
        action: binding.action,
        accelerator: normalized,
        kind: 'system-reserved',
        message: `${normalized} is reserved by the operating system.`
      });
      continue;
    }

    const firstAction = seenAccelerators.get(normalized);
    if (firstAction && firstAction !== binding.action) {
      conflicts.push({
        action: binding.action,
        accelerator: normalized,
        kind: 'duplicate-action',
        conflictingAction: firstAction,
        message: `${normalized} is already assigned to another shortcut.`
      });
      continue;
    }

    seenAccelerators.set(normalized, binding.action);
  }

  return conflicts;
}

export interface GlobalShortcutCoordinatorDeps {
  register: (accelerator: string, callback: () => void) => boolean;
  unregisterAll: () => void;
  isFullscreenForeground: () => boolean;
  onAction: (action: GlobalShortcutActionId) => void;
  onStatusChange?: (status: GlobalShortcutStatus) => void;
}

export class GlobalShortcutCoordinator {
  private status: GlobalShortcutStatus = {
    registeredActions: [],
    conflicts: [],
    suspendedForFullscreen: false
  };

  constructor(private readonly deps: GlobalShortcutCoordinatorDeps) {}

  getStatus(): GlobalShortcutStatus {
    return {
      registeredActions: [...this.status.registeredActions],
      conflicts: this.status.conflicts.map((conflict) => ({ ...conflict })),
      suspendedForFullscreen: this.status.suspendedForFullscreen
    };
  }

  sync(settings: Pick<CompanionSettings, 'globalShortcutsEnabled' | 'globalShortcutFullscreenPolicy' | 'globalShortcuts'>): GlobalShortcutStatus {
    this.deps.unregisterAll();

    if (!settings.globalShortcutsEnabled) {
      return this.updateStatus({
        registeredActions: [],
        conflicts: [],
        suspendedForFullscreen: false
      });
    }

    const normalizedBindings = normalizeGlobalShortcuts(settings.globalShortcuts);
    const staticConflicts = detectGlobalShortcutConflicts(normalizedBindings);
    const conflictedActions = new Set(staticConflicts.map((conflict) => conflict.action));

    if (settings.globalShortcutFullscreenPolicy === 'suspend-in-fullscreen' && this.deps.isFullscreenForeground()) {
      return this.updateStatus({
        registeredActions: [],
        conflicts: staticConflicts,
        suspendedForFullscreen: true
      });
    }

    const registeredActions: GlobalShortcutActionId[] = [];
    const conflicts: GlobalShortcutConflict[] = [...staticConflicts];

    for (const binding of normalizedBindings) {
      if (!binding.enabled || !binding.accelerator || conflictedActions.has(binding.action)) {
        continue;
      }
      let registered = false;
      try {
        registered = this.deps.register(binding.accelerator, () => {
          this.deps.onAction(binding.action);
        });
      } catch {
        registered = false;
      }
      if (registered) {
        registeredActions.push(binding.action);
      } else {
        conflicts.push({
          action: binding.action,
          accelerator: binding.accelerator,
          kind: 'os-registration-failed',
          message: `${binding.accelerator} is already in use by another application.`
        });
      }
    }

    return this.updateStatus({
      registeredActions,
      conflicts,
      suspendedForFullscreen: false
    });
  }

  dispose(): void {
    this.deps.unregisterAll();
    this.status = {
      registeredActions: [],
      conflicts: [],
      suspendedForFullscreen: false
    };
  }

  private updateStatus(next: GlobalShortcutStatus): GlobalShortcutStatus {
    this.status = next;
    this.deps.onStatusChange?.(this.getStatus());
    return this.getStatus();
  }
}
