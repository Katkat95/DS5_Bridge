import type {
  BridgeAckPayload,
  AudioDebugStatsPayload,
  BridgeStatusPayload,
  ChordAssignment,
  ChordFunction,
  ButtonRemapMap,
  ButtonRemapProfile,
  ControllerProfile,
  CompanionDeviceIdentityPayload,
  AudioStatusPayload,
  BridgePresetId,
  HostPersonaMode,
  AudioReactiveHapticsSource,
  AudioReactiveHapticsBassFocus,
  AudioReactiveHapticsMode,
  AudioReactiveHapticsResponse,
  AudioReactiveHapticsAttack,
  AudioReactiveHapticsRelease,
  MuteButtonMode,
  MuteKeyboardBehavior,
  PollingRateMode,
  BridgeRadioTelemetryPayload,
  ResetEvidencePayload,
  StickInputPreviewPayload,
  TriggerTestMode
} from './protocol';

/** Window scale. 100% renders the 1120x630 CSS layout at the 1.25 base zoom. */
export type UiScalePercent = 60 | 80 | 100 | 120;
/** Text-only accessibility scale; geometry stays on the window scale. */
export type UiTextScalePercent = 80 | 90 | 100 | 110 | 120;
export type UiLocalePreference = import('./ui-locale-matching').UiLocalePreference;

export const UI_SCALE_PERCENTS: readonly UiScalePercent[] = [60, 80, 100, 120];
export const UI_TEXT_SCALE_PERCENTS: readonly UiTextScalePercent[] = [80, 90, 100, 110, 120];
export const UI_SCALE_BASE_ZOOM_FACTOR = 1.25;

export function uiScalePercentToZoomFactor(value: UiScalePercent): number {
  return (value / 100) * UI_SCALE_BASE_ZOOM_FACTOR;
}

export function isUiScalePercent(value: unknown): value is UiScalePercent {
  return UI_SCALE_PERCENTS.some((candidate) => candidate === value);
}

export function isUiTextScalePercent(value: unknown): value is UiTextScalePercent {
  return UI_TEXT_SCALE_PERCENTS.some((candidate) => candidate === value);
}

export type GameProfileSupportTier = 'native' | 'calibrated';

export type GameProfileSourceKind = 'catalog' | 'auto-rom' | 'auto-recomp' | 'manual';

export interface GameProfile {
  id: string;
  name: string;
  presetId?: string | null;
  supportTier?: GameProfileSupportTier | null;
  steamAppId?: string | null;
  executableName?: string | null;
  executableAliases?: string[];
  bannerPath?: string | null;
  autoDetected?: boolean;
  sourceKind?: GameProfileSourceKind;
  sourceFilePath?: string | null;
  userCustomized?: boolean;
  lightbarColor: string;
  lightbarBrightnessPercent: number;
  speakerVolumePercent: number;
  quietMode: boolean;
  hapticsGainPercent: number;
  triggerEffectIntensityPercent: number;
  leftStickRadialDeadzonePercent: number;
  rightStickRadialDeadzonePercent: number;
  pollingRateMode: PollingRateMode;
  hostPersonaMode: HostPersonaMode | null;
  competitiveFastPath?: boolean;
  /** Optional controller-model filter for auto-detection ('any' by default). */
  targetControllerType?: 'any' | 'dualsense' | 'dualsense-edge';
}

export type PresetCatalogSource = 'embedded' | 'cache-up-to-date' | 'update-available';

export interface PresetCatalogStatus {
  activeVersion: string;
  presetCount: number;
  source: PresetCatalogSource;
  autoCheckEnabled: boolean;
  checking: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
  availableVersion: string | null;
}

export interface GameLibraryScanResult {
  addedCount: number;
  totalDetected: number;
  detectedNames: string[];
  scannedDrives?: string[];
  matchedExecutable?: string | null;
  matchedBannerPath?: string | null;
  timedOut?: boolean;
  snapshot: BridgeSnapshot;
}

export interface CompanionSettings {
  selectedPresetId: BridgePresetId;
  uiScalePercent: UiScalePercent;
  uiTextScalePercent: UiTextScalePercent;
  uiLocale: UiLocalePreference;
  launchAtStartupEnabled: boolean;
  showBatteryPercentTrayIcon: boolean;
  /** The window's close button quits the app instead of hiding it to the tray. */
  closeButtonQuits: boolean;
  firmwareLogDirectory: string | null;
  leftStickRadialDeadzonePercent: number;
  rightStickRadialDeadzonePercent: number;
  hapticsEnabled: boolean;
  hapticsGainPercent: number;
  feedbackBoostEnabled: boolean;
  hapticsBufferLength: number;
  audioInterleaveMaxConsecutiveAudioSends: number;
  audioInterleaveStateMaxAgeUs: number;
  classicRumbleEnabled: boolean;
  classicRumbleGainPercent: number;
  classicRumbleV1Enabled: boolean;
  adaptiveTriggersEnabled: boolean;
  triggerEffectIntensityPercent: number;
  triggerTestMode: TriggerTestMode;
  speakerEnabled: boolean;
  speakerVolumePercent: number;
  speakerGainLevel: number;
  selectedBridgePath: string | null;
  /** The selected bridge's firmware ID once known; with the path, it keys that bridge's workspace. */
  selectedBridgeUniqueId: string | null;
  bridgeIdentities: Record<string, BridgeIdentityRecord>;
  /** Each bridge's own profiles and controller settings, keyed by unique ID or `path:`. */
  bridgeWorkspaces: Record<string, BridgeWorkspace>;
  controllerBindings: Record<string, string>;
  micVolumePercent: number;
  micMuted: boolean;
  audioReactiveHapticsEnabled: boolean;
  audioReactiveHapticsSource: AudioReactiveHapticsSource;
  audioReactiveHapticsMode: AudioReactiveHapticsMode;
  audioReactiveHapticsGainPercent: number;
  audioReactiveHapticsBassFocus: AudioReactiveHapticsBassFocus;
  audioReactiveHapticsResponse: AudioReactiveHapticsResponse;
  audioReactiveHapticsAttack: AudioReactiveHapticsAttack;
  audioReactiveHapticsRelease: AudioReactiveHapticsRelease;
  lightbarEnabled: boolean;
  lightbarColor: string;
  lightbarBrightnessPercent: number;
  lightbarOverrideEnabled: boolean;
  lightbarRestoreEnabled: boolean;
  muteButtonMode: MuteButtonMode;
  muteKeyboardUsage: number;
  muteKeyboardModifiers: number;
  muteKeyboardBehavior: MuteKeyboardBehavior;
  muteKeyboardChordStarterEnabled: boolean;
  edgeProfileSwitchingBlocked: boolean;
  ledEnabled: boolean;
  playerLedEnabled: boolean;
  idleDisconnectEnabled: boolean;
  idleDisconnectTimeoutMinutes: number;
  usbSuspendDisconnectEnabled: boolean;
  wakeOnConnectEnabled: boolean;
  sleepKeybindEnabled: boolean;
  speakerVolumeShortcutEnabled: boolean;
  pollingRateMode: PollingRateMode;
  hostPersonaMode: HostPersonaMode;
  notifyControllerConnection: boolean;
  notifyLowBattery: boolean;
  notifyPersonaChange: boolean;
  notifyHardwareProfileChange: boolean;
  notifyGameProfileChange: boolean;
  notifyMicMute: boolean;
  notifyCompetitiveModeChange: boolean;
  visualFeedbackMode: VisualFeedbackMode;
  globalShortcutsEnabled: boolean;
  globalShortcutFullscreenPolicy: GlobalShortcutFullscreenPolicy;
  globalShortcuts: GlobalShortcutBinding[];
  gameAutoDetectEnabled: boolean;
  autoCreateEmulatorProfiles: boolean;
  presetCatalogAutoCheckEnabled: boolean;
  gameInitialScanDone: boolean;
  activeGameProfileId: string | null;
  gameProfiles: GameProfile[];
  duplexMicEnabled: boolean;
  controllerPowerSavingEnabled: boolean;
  selectedControllerProfileId: string;
  controllerProfiles: ControllerProfile[];
  selectedButtonRemappingProfileId: string;
  buttonRemappingProfiles: ButtonRemapProfile[];
  buttonRemappingDraft: ButtonRemapMap;
  chordFunctions: ChordFunction[];
  chordAssignments: ChordAssignment[];
}

/**
 * The settings that belong to one bridge, as in Kitsune Input: its profiles,
 * button maps, chords, controller bindings and every controller setting. The
 * live CompanionSettings hold the selected bridge's workspace; all other
 * settings stay app-wide.
 */
export type BridgeWorkspace = Pick<CompanionSettings,
  | 'leftStickRadialDeadzonePercent' | 'rightStickRadialDeadzonePercent'
  | 'hapticsEnabled' | 'hapticsGainPercent' | 'feedbackBoostEnabled' | 'hapticsBufferLength'
  | 'classicRumbleEnabled' | 'classicRumbleGainPercent' | 'classicRumbleV1Enabled'
  | 'adaptiveTriggersEnabled' | 'triggerEffectIntensityPercent' | 'triggerTestMode'
  | 'speakerEnabled' | 'speakerVolumePercent' | 'speakerGainLevel'
  | 'micVolumePercent' | 'micMuted'
  | 'audioReactiveHapticsEnabled' | 'audioReactiveHapticsSource' | 'audioReactiveHapticsMode'
  | 'audioReactiveHapticsGainPercent' | 'audioReactiveHapticsBassFocus' | 'audioReactiveHapticsResponse'
  | 'audioReactiveHapticsAttack' | 'audioReactiveHapticsRelease'
  | 'lightbarEnabled' | 'lightbarColor' | 'lightbarBrightnessPercent'
  | 'lightbarOverrideEnabled' | 'lightbarRestoreEnabled'
  | 'muteButtonMode' | 'muteKeyboardUsage' | 'muteKeyboardModifiers' | 'muteKeyboardBehavior'
  | 'muteKeyboardChordStarterEnabled' | 'edgeProfileSwitchingBlocked'
  | 'ledEnabled' | 'playerLedEnabled' | 'idleDisconnectEnabled' | 'idleDisconnectTimeoutMinutes'
  | 'usbSuspendDisconnectEnabled' | 'wakeOnConnectEnabled'
  | 'sleepKeybindEnabled' | 'speakerVolumeShortcutEnabled'
  | 'pollingRateMode' | 'hostPersonaMode' | 'duplexMicEnabled' | 'controllerPowerSavingEnabled'
  | 'controllerBindings'
  | 'selectedControllerProfileId' | 'controllerProfiles'
  | 'selectedButtonRemappingProfileId' | 'buttonRemappingProfiles' | 'buttonRemappingDraft'
  | 'chordFunctions' | 'chordAssignments'
>;

export interface HidDeviceSummary {
  path?: string;
  vendorId?: number;
  productId?: number;
  usagePage?: number;
  usage?: number;
  product?: string;
  manufacturer?: string;
  interface?: number;
}

export interface AudioHapticsSession {
  processId: number;
  displayName: string;
  executableName: string | null;
  processPath: string | null;
  iconPath: string | null;
  iconDataUrl?: string | null;
  sessionIdentifier: string | null;
  sessionInstanceIdentifier: string | null;
  state: 'active' | 'inactive' | 'expired' | string;
  endpointName: string;
  isSelected: boolean;
}

export type BridgeStateKind =
  | 'no-bridge'
  | 'normal-firmware'
  | 'transitioning'
  | 'connected'
  | 'incompatible'
  | 'error';

export interface BridgeDiagnostics {
  hidPath: string | null;
  protocolVersion: string | null;
  uptimeSeconds: number | null;
  settingsRevision: number | null;
  lastAck: BridgeAckPayload | null;
  lastError: string | null;
  firmwareUpdateAvailable: {
    currentVersion: string;
    availableVersion: string;
  } | null;
  lastPollAt: number | null;
  rawDevices: HidDeviceSummary[];
  deviceIdentity: CompanionDeviceIdentityPayload | null;
  /** Why the bridge last reset; null for firmware without the report. */
  resetEvidence?: ResetEvidencePayload | null;
  firmwareLogDirectory: string | null;
  firmwareLogPath: string | null;
  firmwareLogEnabled: boolean | null;
  firmwareLogDroppedBytes: number;
  firmwareLogLastError: string | null;
  audioDebugLogPath: string | null;
  audioDebugLogLines: string[];
  audioDebugDroppedCount: number;
  audioDebugStats: AudioDebugStatsPayload | null;
  triggerTraceLines: string[];
  triggerTraceDroppedCount: number;
  feedbackTraceLines: string[];
  feedbackTraceDroppedCount: number;
  audioStatus: AudioStatusPayload | null;
  wasapiExclusivePaused?: boolean;
  learnedGameExecutable?: string | null;
  lastGamePresetMatch?: GamePresetMatchLogEntry | null;
  gamePresetMatchLogs?: GamePresetMatchLogEntry[];
  protocolCompatibility?: ProtocolCompatibilityState | null;
  ipcHealth?: IpcHealthCounters;
  activeSlot?: 'A' | 'B' | null;
  radioTelemetry?: BridgeRadioTelemetryPayload | null;
  powerAlert?: {
    thermalAlert: boolean;
    brownoutAlert: boolean;
  } | null;
}

export interface ProtocolCompatibilityState {
  negotiatedProtocolVersion: string;
  companionProtocolVersion: string;
  rollbackDetected: boolean;
  degradedCompatibilityMode: boolean;
  unsupportedFeatures: string[];
  reason: string | null;
}

export type GamePresetMatchRuleKind =
  | 'steam-app-id'
  | 'executable-name'
  | 'executable-alias'
  | 'normalized-title'
  | 'emulator-rom-title'
  | 'foreground-title'
  | 'manual-selection';

export interface GamePresetMatchLogEntry {
  timestamp: string;
  rule: GamePresetMatchRuleKind;
  matchedValue: string;
  profileId: string;
  profileName: string;
  presetId: string | null;
  source: 'steam-scan' | 'drive-scan' | 'process-poll' | 'catalog-reconcile' | 'manual';
}

export interface IpcHealthCounters {
  rejectedFrames: number;
  reconnectCount: number;
  brokenPipeCount: number;
  lastRoundTripMs: number | null;
  avgRoundTripMs: number | null;
  maxRoundTripMs: number | null;
}

export interface BridgeSnapshot {
  state: BridgeStateKind;
  message: string;
  status: BridgeStatusPayload | null;
  settings: CompanionSettings;
  diagnostics: BridgeDiagnostics;
  personaTransition?: HostPersonaTransition | null;
  bridgeDevices?: BridgeDeviceCensus | null;
  stickInputPreview?: StickInputPreviewPayload | null;
  presetCatalogStatus?: PresetCatalogStatus | null;
  globalShortcutStatus?: GlobalShortcutStatus | null;
  /** Set while the user must enter a face-button sequence to allow UF2 mode. */
  bootloaderConfirmation?: BootloaderConfirmationPresentation | null;
  /** Runtime host OS platform ('win32', 'darwin', 'linux'); non-win32 runs Companion Lite. */
  hostPlatform?: string;
}

export type GlobalShortcutActionId =
  | 'toggle-competitive-mode'
  | 'cycle-game-profile'
  | 'toggle-mic-mute'
  | 'toggle-window';

export type GlobalShortcutFullscreenPolicy = 'suspend-in-fullscreen' | 'allow-in-fullscreen';

export interface GlobalShortcutBinding {
  action: GlobalShortcutActionId;
  accelerator: string | null;
  enabled: boolean;
}

export type GlobalShortcutConflictKind =
  | 'duplicate-action'
  | 'system-reserved'
  | 'os-registration-failed';

export interface GlobalShortcutConflict {
  action: GlobalShortcutActionId;
  accelerator: string;
  kind: GlobalShortcutConflictKind;
  conflictingAction?: GlobalShortcutActionId;
  message: string;
}

export interface GlobalShortcutStatus {
  registeredActions: GlobalShortcutActionId[];
  conflicts: GlobalShortcutConflict[];
  suspendedForFullscreen: boolean;
}

export type VisualFeedbackMode = 'osd' | 'tray' | 'both' | 'off';

export interface OsdFeedbackEvent {
  kind: 'profile-change' | 'competitive-mode';
  title: string;
  subtitle: string;
  accent?: 'default' | 'competitive';
  durationMs?: number;
}

export type BootloaderConfirmationFaceButton = 'triangle' | 'circle' | 'cross' | 'square';

export interface BootloaderConfirmationPresentation {
  /** Enrollment pairs this computer with the bridge once; entry repeats per UF2 mount. */
  purpose: 'enrollment' | 'bootloader-entry';
  sequence: BootloaderConfirmationFaceButton[];
  /** Buttons of the sequence entered correctly so far. */
  progress: number;
  /** Wrong presses so far; each restarts the sequence. */
  mistakes: number;
  expiresAtUnixMs: number;
}

export interface BridgeDeviceInfo {
  path: string;
  containerId: string | null;
  selected: boolean;
  connected: boolean;
  uniqueId: string | null;
  name: string | null;
}

export interface DirectControllerInfo {
  path: string;
  product: string | null;
  productId: number;
}

export interface BridgeIdentityRecord {
  label: string | null;
  /** The Windows container of the bridge's latest controller persona. */
  containerId: string | null;
  /**
   * Every container the bridge has been seen on, kept once there is more than
   * one: it reattaches as a different device when a controller connects or
   * disconnects.
   */
  containerIds?: string[];
}

export interface BridgeDeviceCensus {
  bridges: BridgeDeviceInfo[];
  directControllers: DirectControllerInfo[];
  selectedBridgePath: string | null;
}

export interface HostPersonaTransition {
  from: HostPersonaMode;
  to: HostPersonaMode;
  startedAt: number;
  deadlineAt: number;
}

export interface WindowsDeviceCleanupResult {
  scriptPath: string;
  logPath: string;
  includedBluetooth: boolean;
  message: string;
}

export type PicoFirmwareAction = 'mount' | 'flash' | 'nuke' | 'one-click-update';

export interface PicoFirmwareActionResult {
  ok: boolean;
  action: PicoFirmwareAction;
  cancelled?: boolean;
  driveRoot?: string;
  sourcePath?: string;
  targetPath?: string;
  firmwareVersion?: string | null;
  boardTarget?: import('./protocol').BridgeBoardTarget | null;
  activeSlot?: 'A' | 'B' | null;
  rolledBack?: boolean;
  message: string;
}
