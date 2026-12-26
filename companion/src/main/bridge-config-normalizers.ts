import type {
  AdaptiveTriggerPreviewEffect,
  AudioReactiveHapticsAttack,
  AudioReactiveHapticsBassFocus,
  AudioReactiveHapticsConfig,
  AudioReactiveHapticsMode,
  AudioReactiveHapticsRelease,
  AudioReactiveHapticsResponse,
  AudioReactiveHapticsSource,
  PollingRateMode,
  TriggerTestMode,
  TriggerTestTarget
} from '../shared/protocol';
import type { AudioHapticsSession, CompanionSettings } from '../shared/types';

export const AUDIO_REACTIVE_HAPTICS_FIXED_GAIN_PERCENT = 100;

export function normalizeTriggerTestMode(mode: unknown): TriggerTestMode {
  if (mode === 'weapon' || mode === 'vibration') {
    return mode;
  }
  return 'feedback';
}

export function normalizeTriggerTestTarget(target: unknown): TriggerTestTarget {
  if (target === 'l2' || target === 'r2') {
    return target;
  }
  return 'both';
}

export function normalizePercent(value: unknown): number {
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? Math.max(0, Math.min(100, Math.round(numericValue)))
    : 0;
}

export function normalizeAdaptiveTriggerPreviewEffect(
  effect: Partial<AdaptiveTriggerPreviewEffect> | null | undefined
): AdaptiveTriggerPreviewEffect {
  const candidate = effect ?? {};
  return {
    mode: normalizeTriggerTestMode(candidate.mode),
    target: normalizeTriggerTestTarget(candidate.target),
    startPercent: normalizePercent(candidate.startPercent),
    wallPercent: normalizePercent(candidate.wallPercent),
    forcePercent: normalizePercent(candidate.forcePercent)
  };
}

export function normalizePollingRateMode(mode: PollingRateMode): PollingRateMode {
  if (mode === '250' || mode === '500') {
    return mode;
  }
  return '1000';
}

export function normalizeAudioReactiveHapticsMode(mode: unknown): AudioReactiveHapticsMode {
  return mode === 'replace' ? 'replace' : 'mix';
}

export function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function normalizeAudioReactiveHapticsSource(source: unknown): AudioReactiveHapticsSource {
  if (source === 'controller-audio' || source === 'system-audio') {
    return source;
  }
  if (!source || typeof source !== 'object') {
    return 'system-audio';
  }
  const candidate = source as Partial<Extract<AudioReactiveHapticsSource, { kind: 'app-session' }>>;
  if (candidate.kind !== 'app-session') {
    return 'system-audio';
  }
  const processId = Number.isFinite(candidate.processId)
    ? Math.max(0, Math.round(candidate.processId!))
    : 0;
  const displayName = normalizeOptionalString(candidate.displayName);
  const executableName = normalizeOptionalString(candidate.executableName);
  const processPath = normalizeOptionalString(candidate.processPath);
  if (processId <= 0 && !processPath && !executableName) {
    return 'system-audio';
  }
  const sessionIdentifier = normalizeOptionalString(candidate.sessionIdentifier);
  const sessionInstanceIdentifier = normalizeOptionalString(candidate.sessionInstanceIdentifier);
  return {
    kind: 'app-session',
    processId,
    ...(displayName ? { displayName } : {}),
    ...(executableName ? { executableName } : {}),
    ...(processPath ? { processPath } : {}),
    ...(sessionIdentifier ? { sessionIdentifier } : {}),
    ...(sessionInstanceIdentifier ? { sessionInstanceIdentifier } : {})
  };
}

export function audioReactiveHapticsSourceKey(source: AudioReactiveHapticsSource): string {
  if (source === 'controller-audio' || source === 'system-audio') {
    return source;
  }
  if (source.processPath) {
    return `app-path:${source.processPath.toLowerCase()}`;
  }
  if (source.executableName) {
    return `app-exe:${source.executableName.toLowerCase()}`;
  }
  return `app-pid:${Math.max(0, Math.round(source.processId))}`;
}

export function cloneAudioHapticsSessions(sessions: AudioHapticsSession[]): AudioHapticsSession[] {
  return sessions.map((session) => ({ ...session }));
}

export function normalizeAudioReactiveHapticsBassFocus(focus: unknown): AudioReactiveHapticsBassFocus {
  if (focus === 'deep' || focus === 'punchy' || focus === 'wide') {
    return focus;
  }
  return 'balanced';
}

export function normalizeAudioReactiveHapticsResponse(response: unknown): AudioReactiveHapticsResponse {
  if (response === 'subtle' || response === 'strong') {
    return response;
  }
  return 'balanced';
}

export function normalizeAudioReactiveHapticsAttack(attack: unknown): AudioReactiveHapticsAttack {
  if (attack === 'soft' || attack === 'fast' || attack === 'sharp') {
    return attack;
  }
  return 'balanced';
}

export function normalizeAudioReactiveHapticsRelease(release: unknown): AudioReactiveHapticsRelease {
  if (release === 'tight' || release === 'smooth' || release === 'long') {
    return release;
  }
  return 'balanced';
}

export function normalizeAudioReactiveHapticsConfig(
  config: Partial<AudioReactiveHapticsConfig>,
  settings: CompanionSettings
): AudioReactiveHapticsConfig {
  return {
    enabled: typeof config.enabled === 'boolean' ? config.enabled : settings.audioReactiveHapticsEnabled,
    source: normalizeAudioReactiveHapticsSource(config.source ?? settings.audioReactiveHapticsSource),
    mode: normalizeAudioReactiveHapticsMode(config.mode ?? settings.audioReactiveHapticsMode),
    gainPercent: Number.isFinite(config.gainPercent ?? settings.audioReactiveHapticsGainPercent)
      ? Math.max(0, Math.min(200, Math.round(config.gainPercent ?? settings.audioReactiveHapticsGainPercent)))
      : AUDIO_REACTIVE_HAPTICS_FIXED_GAIN_PERCENT,
    bassFocus: normalizeAudioReactiveHapticsBassFocus(config.bassFocus ?? settings.audioReactiveHapticsBassFocus),
    response: normalizeAudioReactiveHapticsResponse(config.response ?? settings.audioReactiveHapticsResponse),
    attack: normalizeAudioReactiveHapticsAttack(config.attack ?? settings.audioReactiveHapticsAttack),
    release: normalizeAudioReactiveHapticsRelease(config.release ?? settings.audioReactiveHapticsRelease)
  };
}
