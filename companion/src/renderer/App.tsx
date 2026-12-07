import { useMemo, useState } from 'react';
import controllerImage from '../../../assets/controllers/dualsense-edge-front.svg';
import { AppStateStore } from '../shared/app-state-store';
import { BatteryPolicyCoordinator } from '../shared/battery-policy';
import { ConnectionStateService } from '../shared/connection-state-service';
import { useLocalization } from './common/localization';
import { useDocumentVisible } from './common/use-document-visible';
import { DeferredPage } from './common/DeferredPage';
import { StatusPillsBanner } from './features/shell/StatusPillsBanner';
import type { AppRuntime } from './composition/app-runtime';
import { useAppActionLock } from './composition/use-app-action-lock';
import { useAppAppearance } from './composition/use-app-appearance';
import { useBridgeSnapshots } from './composition/use-bridge-snapshots';
// Pages that load on first visit come from composition/lazy-pages; their
// controllers and dialogs are imported from their own modules so the pages stay
// out of the main chunk.
import {
  LazyButtonRemappingPage,
  LazyChordsPage,
  LazyDevicesPage,
  LazyGameProfilesPage,
  LazySettingsPage,
  LazyStickDeadzonesPage,
  LazySystemPage
} from './composition/lazy-pages';
import { MainAppShell } from './features/shell/MainAppShell';
import { ShellBridgeSelector } from './features/shell/ShellBridgeSelector';
import { ShellNotifications, type ShellNotificationFocusTarget } from './features/shell/ShellNotifications';
import { ShellSidebarDevice } from './features/shell/ShellSidebarDevice';
import { ShellSidebarHeader } from './features/shell/ShellSidebarHeader';
import { DualSenseSectionTabs } from './features/shell/DualSenseSectionTabs';
import {
  CONTROL_TAB_DEFINITIONS,
  controlPanelIdFor,
  isDualSenseSection,
  type ControlTab,
  type DualSenseSection
} from './features/shell/control-tabs';
import { bridgeSelectorModel, sidebarDevicePresentation } from './features/shell/sidebar-device';
import { useNotificationsMenu } from './features/shell/use-notifications-menu';
import { SettingsSidebar } from './features/settings/SettingsSidebar';
import type { SettingsFocusTarget } from './features/settings/settings-navigation';
import { useSettingsNavigation } from './features/settings/use-settings-navigation';
import { useSettingsPage } from './features/settings/use-settings-page';
import {
  STARTING_BRIDGE_LABEL,
  StartupPlaceholderPage,
  StartupTutorial,
  startingDevicePresentation,
  useStartupTutorial
} from './features/startup';
import { OverviewPage, useOverviewController } from './features/overview';
import { useStickDeadzonesController } from './features/stick-deadzones/use-stick-deadzones-controller';
import { useDevicesController } from './features/devices/use-devices-controller';
import { ControllerLightingPage, useControllerLightingController } from './features/controller-lighting';
import { ControllerAudioPage, useControllerAudioController } from './features/controller-audio';
import { AdaptiveTriggersPage, useAdaptiveTriggersController } from './features/adaptive-triggers';
import { TriggerLabProfileDialog, useTriggerLabController } from './features/trigger-lab';
import { ButtonRemappingProfileDialog } from './features/button-remapping/ButtonRemappingProfileDialog';
import { useButtonRemappingController } from './features/button-remapping/use-button-remapping-controller';
import { ChordFunctionDialog } from './features/chords/ChordFunctionDialog';
import { useChordsController } from './features/chords/use-chords-controller';
import { BootloaderConfirmationDialog } from './features/bootloader-confirmation';
import { ControllerFeedbackPage, useControllerFeedbackController } from './features/controller-feedback';
import { useAudioHapticsLabController } from './features/audio-haptics-lab';
import { useSystemController } from './features/system-controls/use-system-controller';
import type { BridgeSnapshot } from '../shared/types';

export function App() {
  const [snapshot, setSnapshot] = useState<BridgeSnapshot | null>(null);
  const [activeControlTab, setActiveControlTab] = useState<ControlTab>('overview');
  // The DualSense sidebar entry reopens the section last used, like Kitsune Input's Controller Studio.
  const [dualSenseSection, setDualSenseSection] = useState<DualSenseSection>('audio');
  const [settingsReturnTab, setSettingsReturnTab] = useState<ControlTab>('overview');
  const { pendingAction, setPendingAction, beginAppAction, endAppAction } = useAppActionLock(snapshot !== null);
  const triggerLabOpen = activeControlTab === 'trigger-lab';
  const audioHapticsOpen = activeControlTab === 'audio-haptics';
  // Hidden or minimized, the app stops rendering snapshots and pauses its polling.
  const windowVisible = useDocumentVisible();
  const appearance = useAppAppearance(snapshot);
  const startupTutorial = useStartupTutorial();

  const connected = snapshot?.state === 'connected';
  const controllerConnected = Boolean(snapshot?.status?.controllerConnected);
  const controllerControlsAvailable = connected && controllerConnected;

  async function runAction(label: string, action: () => Promise<BridgeSnapshot>) {
    if (!beginAppAction(label)) {
      return;
    }
    try {
      setSnapshot(await action());
    } catch {
      setSnapshot(await window.bridge.getStatus());
    } finally {
      endAppAction(label);
    }
  }

  async function runQuietAction(action: () => Promise<BridgeSnapshot>) {
    if (!snapshot) {
      return;
    }
    try {
      setSnapshot(await action());
    } catch {
      setSnapshot(await window.bridge.getStatus());
    }
  }

  const runtime: AppRuntime = {
    snapshot,
    connected,
    controllerConnected,
    controllerControlsAvailable,
    pendingAction,
    setSnapshot,
    setPendingAction,
    applySnapshot,
    runAction,
    runQuietAction
  };
  const stickDeadzones = useStickDeadzonesController(runtime, activeControlTab === 'deadzones' && windowVisible);
  const devices = useDevicesController(runtime);
  const lighting = useControllerLightingController(runtime);
  const audio = useControllerAudioController(runtime, { lightbarCommitPending: lighting.lightbarCommitPending });
  const triggers = useAdaptiveTriggersController(runtime);
  const triggerLab = useTriggerLabController(runtime, triggers);
  const buttonRemapping = useButtonRemappingController(runtime, activeControlTab === 'remapping');
  const chords = useChordsController(runtime, {
    active: activeControlTab === 'chords',
    showDualSenseEdgeRemapButtons: buttonRemapping.showDualSenseEdgeRemapButtons
  });
  const feedback = useControllerFeedbackController(runtime, {
    speakerVolumeCommitPending: audio.speakerVolumeCommitPending,
    lightbarCommitPending: lighting.lightbarCommitPending
  });
  const audioHapticsLab = useAudioHapticsLabController(runtime, { active: audioHapticsOpen });
  const system = useSystemController(runtime, { active: activeControlTab === 'system' && windowVisible });
  const overview = useOverviewController(runtime);
  const notifications = useNotificationsMenu(runtime);
  const settingsPage = useSettingsPage(runtime, { notifications });
  const settingsNavigation = useSettingsNavigation({ focusTarget: settingsPage.focusTarget });
  const { windowDragging, beginWindowDrag } = useBridgeSnapshots(applySnapshot);

  function applySnapshot(next: BridgeSnapshot) {
    setSnapshot(next);
    buttonRemapping.syncSnapshot(next);
    feedback.syncSnapshot(next);
    stickDeadzones.syncSnapshot(next);
    audio.syncSnapshot(next);
    lighting.syncSnapshot(next);
    triggers.syncSnapshot(next);
  }

  function selectControlTab(requestedTab: ControlTab) {
    const tab = requestedTab === 'dualsense' ? dualSenseSection : requestedTab;
    if (isDualSenseSection(tab)) {
      setDualSenseSection(tab);
    }
    if (tab === activeControlTab) {
      return;
    }
    if (tab === 'settings') {
      setSettingsReturnTab(activeControlTab);
    }
    lighting.closeCustomColorPicker();
    notifications.close();
    devices.closeMenu();
    setActiveControlTab(tab);
  }

  /** The DualSense entry controls whichever section it would open. */
  function panelIdForSidebarTab(tab: ControlTab): string {
    return controlPanelIdFor(tab === 'dualsense' ? dualSenseSection : tab);
  }

  /** Opens Settings with one setting highlighted, for links from Overview. */
  function focusBridgeSettings(target: SettingsFocusTarget) {
    notifications.close();
    notifications.clearFocus();
    selectControlTab('settings');
    settingsPage.requestFocus(target);
  }

  function focusNotificationSettings(target: ShellNotificationFocusTarget) {
    settingsPage.clearFocus();
    notifications.focus(target);
  }

  const { translate } = useLocalization();
  const batteryCoordinator = useMemo(() => new BatteryPolicyCoordinator(), []);
  const connectionService = useMemo(() => new ConnectionStateService(), []);

  const statusPills = useMemo(() => {
    if (!snapshot) {
      return null;
    }
    const connSnap = connectionService.update({
      bridgeConnected: connected,
      controllerConnected,
      controllerTransport: controllerConnected ? 'bluetooth' : 'none',
      hidAccessState: connected ? 'ready' : 'disconnected'
    });
    const rawPowerState = snapshot.status?.rawPowerState ?? 0;
    const chargeState = rawPowerState === 1 ? 'charging' : rawPowerState === 2 ? 'full' : 'discharging';
    const batDecision = batteryCoordinator.evaluate({
      rawPercent: snapshot.status?.batteryPercent ?? null,
      chargeState,
      ergonomicReductionEnabled: false,
      ergonomicThresholdPercent: 20
    });
    const activeProfileName = snapshot.settings.gameProfiles.find(
      (p) => p.id === snapshot.settings.activeGameProfileId
    )?.name ?? null;
    const controllerName = snapshot.status?.controllerType === 'dualsense-edge'
      ? 'DualSense Edge'
      : snapshot.status?.controllerType === 'dualsense'
        ? 'DualSense'
        : null;
    const selectedBridgeName = snapshot.bridgeDevices?.bridges?.find((b) => b.selected)?.name ?? 'DS5 Bridge';
    const wasapiExclusivePaused = Boolean(snapshot.diagnostics.wasapiExclusivePaused);
    const temporaryQuietMode = Boolean(snapshot.status?.quietModeEnabled || !snapshot.settings.speakerEnabled);
    const pills = AppStateStore.buildPills({
      bridgeConnected: connected,
      bridgeBoardLabel: selectedBridgeName,
      connection: connSnap,
      battery: batDecision,
      controllerName,
      activeProfileName,
      temporaryQuietMode,
      audioActive: Boolean(snapshot.status?.audioRecent),
      wasapiExclusivePaused
    });
    const dongleLabel = translate('Dongle');
    const dongleText = connected
      ? `${dongleLabel}: ${selectedBridgeName}`
      : `${dongleLabel}: ${translate('Offline')}`;
    const controllerText = controllerConnected
      ? [controllerName ?? 'DualSense', batDecision.smoothedPercent !== null ? `${batDecision.smoothedPercent}%` : null]
          .filter(Boolean)
          .join(' · ')
      : `${translate('Controller')}: ${translate('Waiting')}`;
    const baseProfileText = activeProfileName
      ? `${translate('Profile')}: ${activeProfileName}`
      : `${translate('Profile')}: ${translate('Default')}`;
    const profileText = wasapiExclusivePaused
      ? `${baseProfileText} · ${translate('WASAPI Exclusive Paused')}`
      : baseProfileText;
    return { ...pills, dongleText, controllerText, profileText };
  }, [batteryCoordinator, connectionService, connected, controllerConnected, snapshot, translate]);

  // The shell renders at once; until the first snapshot arrives the device card
  // and page area show placeholders instead of a full-window splash screen.
  if (!snapshot || !settingsPage.model) {
    return (
      <MainAppShell
        className="shell starting"
        textScale={appearance.textScale}
        activeTab={activeControlTab}
        panelIdForTab={panelIdForSidebarTab}
        onSelectTab={selectControlTab}
        onWindowChromeMouseDown={() => undefined}
        onBeginWindowDrag={beginWindowDrag}
        onMinimize={() => void window.bridge.minimizeWindow()}
        onToggleMaximize={() => void window.bridge.toggleMaximizeWindow()}
        onHide={() => void window.bridge.hideWindow()}
        sidebarDevice={(
          <ShellSidebarDevice
            device={startingDevicePresentation(controllerImage)}
            bridgeSelector={(
              <ShellBridgeSelector
                bridges={[]}
                selectedPath=""
                selectedName={null}
                selectedUniqueId={null}
                directControllers={[]}
                busy
                emptyLabel={STARTING_BRIDGE_LABEL}
                onSelect={() => undefined}
                onRefresh={() => undefined}
                onRename={() => undefined}
              />
            )}
          />
        )}
        pages={<StartupPlaceholderPage title={CONTROL_TAB_DEFINITIONS[activeControlTab].label} />}
      />
    );
  }

  const dualSenseNavigation = (
    <DualSenseSectionTabs
      activeSection={isDualSenseSection(activeControlTab) ? activeControlTab : dualSenseSection}
      onSelect={selectControlTab}
    />
  );
  const sidebarDeviceNode = (
    <ShellSidebarDevice
      device={sidebarDevicePresentation(snapshot, devices.model.cards, controllerImage)}
      onOpenDevices={() => selectControlTab('devices')}
      bridgeSelector={(
        <ShellBridgeSelector
          {...bridgeSelectorModel(snapshot)}
          busy={pendingAction !== null}
          onSelect={(devicePath) => void runAction('bridge-select', () => window.bridge.selectBridge(devicePath))}
          onRefresh={() => runAction('bridge-refresh', () => window.bridge.refreshBridgeDevices())}
          onRename={(uniqueId, name) => runAction('bridge-rename', () => window.bridge.setBridgeLabel(uniqueId, name))}
        />
      )}
    />
  );
  const shellClassName = [
    'shell',
    windowDragging ? 'window-dragging' : '',
    controllerControlsAvailable ? '' : 'controller-unavailable'
  ].filter(Boolean).join(' ');

  return (
    <MainAppShell
      className={shellClassName}
      appActionPending={pendingAction !== null}
      textScale={appearance.textScale}
      activeTab={activeControlTab}
      panelIdForTab={panelIdForSidebarTab}
      onSelectTab={selectControlTab}
      onWindowChromeMouseDown={notifications.close}
      onBeginWindowDrag={beginWindowDrag}
      onMinimize={() => void window.bridge.minimizeWindow()}
      onToggleMaximize={() => void window.bridge.toggleMaximizeWindow()}
      onHide={() => void window.bridge.hideWindow()}
      closeButtonQuits={snapshot.settings.closeButtonQuits}
      windowBarCenter={statusPills ? (
        <StatusPillsBanner
          {...statusPills}
          temporaryQuietMode={Boolean(snapshot.status?.quietModeEnabled || !snapshot.settings.speakerEnabled)}
          regionLabel={translate('Bridge status summary')}
          quietModeOnLabel={translate('Quiet Mode: ON')}
          quietModeOffLabel={translate('Quiet Mode: OFF')}
          onSelectTab={(tab) => selectControlTab(tab)}
          onToggleQuietMode={() => {
            const currentlyQuiet = Boolean(snapshot.status?.quietModeEnabled || !snapshot.settings.speakerEnabled);
            const nextQuiet = !currentlyQuiet;
            void runAction('quiet-mode', async () => {
              if (!nextQuiet) {
                let latest = snapshot;
                if (snapshot.status?.quietModeEnabled) {
                  latest = await window.bridge.setQuietMode(false);
                }
                if (!snapshot.settings.speakerEnabled) {
                  latest = await window.bridge.setSpeakerEnabled(true);
                }
                return latest;
              }
              if (connected && snapshot.status?.firmwareFlags.companion) {
                return window.bridge.setQuietMode(true);
              }
              return window.bridge.setSpeakerEnabled(false);
            });
          }}
        />
      ) : null}
      windowBarTools={(
        <ShellNotifications
          rootRef={notifications.rootRef}
          notifications={notifications.model}
          onToggle={notifications.toggle}
          onToggleController={notifications.toggleControllerNotifications}
          onToggleLowBattery={notifications.toggleLowBatteryNotifications}
          onTest={notifications.testNotification}
        />
      )}
      sidebarDevice={sidebarDeviceNode}
      pages={(
        <>
          {/* Each page mounts on its first visit; hidden pages skip re-rendering on new snapshots. */}
          <DeferredPage active={activeControlTab === 'overview'}>
            <OverviewPage
              active={activeControlTab === 'overview'}
              snapshot={snapshot}
              connected={connected}
              pendingAction={pendingAction}
              overview={overview}
              feedback={feedback}
              audio={audio}
              lighting={lighting}
              system={system}
              onOpenPage={selectControlTab}
              onSettingsFocusRequest={focusBridgeSettings}
              onNotificationFocusRequest={focusNotificationSettings}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'devices'}>
            <LazyDevicesPage active={activeControlTab === 'devices'} controller={devices} pendingAction={pendingAction} />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'games'}>
            <LazyGameProfilesPage
              active={activeControlTab === 'games'}
              snapshot={snapshot}
              busy={pendingAction !== null}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'deadzones'}>
            <LazyStickDeadzonesPage
              active={activeControlTab === 'deadzones'}
              controller={stickDeadzones}
              stickInputPreview={snapshot.stickInputPreview}
              locked={!controllerControlsAvailable || pendingAction !== null}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'haptics' || audioHapticsOpen}>
            <ControllerFeedbackPage
              active={activeControlTab === 'haptics' || audioHapticsOpen}
              audioHapticsOpen={audioHapticsOpen}
              navigation={dualSenseNavigation}
              feedback={feedback}
              lab={audioHapticsLab}
              snapshot={snapshot}
              connected={connected}
              controllerControlsAvailable={controllerControlsAvailable}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'audio'}>
            <ControllerAudioPage
              active={activeControlTab === 'audio'}
              navigation={dualSenseNavigation}
              controller={audio}
              snapshot={snapshot}
              connected={connected}
              controllerControlsAvailable={controllerControlsAvailable}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'triggers' || triggerLabOpen}>
            <AdaptiveTriggersPage
              active={activeControlTab === 'triggers' || triggerLabOpen}
              triggerLabOpen={triggerLabOpen}
              navigation={dualSenseNavigation}
              triggers={triggers}
              lab={triggerLab}
              snapshot={snapshot}
              connected={connected}
              controllerControlsAvailable={controllerControlsAvailable}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'lighting'}>
            <ControllerLightingPage
              active={activeControlTab === 'lighting'}
              navigation={dualSenseNavigation}
              controller={lighting}
              snapshot={snapshot}
              connected={connected}
              controllerControlsAvailable={controllerControlsAvailable}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'remapping'}>
            <LazyButtonRemappingPage
              active={activeControlTab === 'remapping'}
              controller={buttonRemapping}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'chords'}>
            <LazyChordsPage
              active={activeControlTab === 'chords'}
              controller={chords}
              snapshot={snapshot}
              pendingAction={pendingAction}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'system'}>
            <LazySystemPage
              active={activeControlTab === 'system'}
              controller={system}
              snapshot={snapshot}
              connected={connected}
              controllerConnected={controllerConnected}
              pendingAction={pendingAction}
              controllerPowerSavingActive={feedback.controllerPowerSavingActive}
              restoreBlocked={feedback.hapticsCommitPending || audio.speakerVolumeCommitPending || lighting.lightbarCommitPending}
            />
          </DeferredPage>

          <DeferredPage active={activeControlTab === 'settings'}>
            <LazySettingsPage
              active={activeControlTab === 'settings'}
              navigation={settingsNavigation}
              model={settingsPage.model}
              actions={settingsPage.actions}
            />
          </DeferredPage>
        </>
      )}
      settingsSidebar={(
        <SettingsSidebar
          navigation={settingsNavigation}
          onBack={() => selectControlTab(settingsReturnTab)}
          header={<><ShellSidebarHeader />{sidebarDeviceNode}</>}
        />
      )}
      overlays={(
        <>
          {startupTutorial.step !== 'done' && (
            <StartupTutorial
              featureExampleActive={startupTutorial.featureExampleActive}
              onFeatureExampleToggle={startupTutorial.toggleFeatureExample}
              onFinish={startupTutorial.finish}
            />
          )}

          <ChordFunctionDialog controller={chords} pendingAction={pendingAction} />
          <TriggerLabProfileDialog lab={triggerLab} pendingAction={pendingAction} />
          <ButtonRemappingProfileDialog controller={buttonRemapping} pendingAction={pendingAction} />
          <BootloaderConfirmationDialog
            confirmation={snapshot.bootloaderConfirmation}
            onCancel={() => void runQuietAction(() => window.bridge.cancelBootloaderConfirmation())}
          />
        </>
      )}
    />
  );
}
