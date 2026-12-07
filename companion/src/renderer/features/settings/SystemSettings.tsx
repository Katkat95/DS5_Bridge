import {
  IconBrandGithub,
  IconChevronRight,
  IconDownload,
  IconHeart,
  IconRadioactive,
  IconUpload,
  IconUsb
} from '@tabler/icons-react';
import { SearchableSetting, type SettingsCategoryProps } from './SettingsCategoryContentSupport';
import { HardwareHealthRow } from './HardwareHealthRow';
import { LastRestartRow } from './LastRestartRow';

export const SENSE_BRIDGE_GITHUB_URL = 'https://github.com/Katkat95';
export const ORIGINAL_DS5_BRIDGE_GITHUB_URL = 'https://github.com/SundayMoments/DS5_Bridge';

export function FirmwareSettings({ model, actions, matchingSettingIds }: SettingsCategoryProps) {
  const { pendingAction } = model;
  const boardTarget = model.bridgeHealth.boardTarget ?? null;
  const boardTargetLabel = !model.connected
    ? 'No bridge detected'
    : boardTarget === 'waveshare-16mb'
      ? 'Waveshare RP2350B-Plus-W (16 MB)'
      : boardTarget === 'pico2w-4mb'
        ? 'Pico 2 W (4 MB)'
        : 'Unknown target (use manual Flash)';
  return <>
    <h3 className="settings-menu-section-label">Bridge Firmware</h3>
    <SearchableSetting id="pico-tools" matchingSettingIds={matchingSettingIds}>
      <div className="settings-menu-row pico-firmware-row">
        <div className="pico-firmware-header">
          <div className="settings-menu-copy pico-firmware-copy">
            <strong>Firmware Tools</strong>
            <span>Mount reboots the Pico into UF2 mode. Flash copies a selected firmware UF2. Nuke wipes flash with Pico Universal Flash Nuke.</span>
            <span>Detected board: {boardTargetLabel}</span>
            {model.picoFirmware.message ? (
              <span className="pico-firmware-message good" role="status">{model.picoFirmware.message}</span>
            ) : null}
            {model.picoFirmware.error ? (
              <span className="pico-firmware-message bad" role="alert">{model.picoFirmware.error}</span>
            ) : null}
          </div>
          <div className="pico-firmware-actions">
            <button
              type="button"
              className="heading-action"
              disabled={model.busy || boardTarget === null}
              onClick={actions.updatePicoFirmwareOneClick}
            >
              <IconDownload size={14} />
              {pendingAction === 'pico-firmware-one-click' ? 'Updating…' : 'Check & Update'}
            </button>
            <button type="button" className="heading-action danger" disabled={model.busy} onClick={actions.nukePicoFlash}>
              <IconRadioactive size={14} />
              {pendingAction === 'pico-firmware-nuke' ? 'Nuking…' : 'Nuke'}
            </button>
            <div className="pico-firmware-dual-action" role="group" aria-label="Pico firmware bootloader actions">
              <button type="button" className="heading-action" disabled={model.busy || !model.connected} onClick={actions.mountPicoBootloader}>
                <IconUsb size={14} />
                {pendingAction === 'pico-firmware-mount' ? 'Mounting…' : 'Mount'}
              </button>
              <button type="button" className="heading-action" disabled={model.busy} onClick={actions.flashPicoFirmware}>
                <IconUpload size={14} />
                {pendingAction === 'pico-firmware-flash' ? 'Flashing…' : 'Flash'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </SearchableSetting>
    <SearchableSetting id="hardware-health" matchingSettingIds={matchingSettingIds}>
      <HardwareHealthRow health={model.bridgeHealth} />
    </SearchableSetting>
    {model.bridgeHealth.resetEvidence ? (
      <SearchableSetting id="last-restart" matchingSettingIds={matchingSettingIds}>
        <LastRestartRow evidence={model.bridgeHealth.resetEvidence} firmwareVersion={model.bridgeHealth.firmwareVersion} />
      </SearchableSetting>
    ) : null}
  </>;
}

export function AboutSettings({ model, actions, matchingSettingIds }: SettingsCategoryProps) {
  const firmwareVersion = model.bridgeHealth.firmwareVersion;
  const versionText = firmwareVersion
    ? `App v${model.appVersion} · Firmware v${firmwareVersion}`
    : model.bridgeHealth.firmwareUpdateRequired
      ? `App v${model.appVersion} · Firmware update required`
      : `App v${model.appVersion} · Firmware not connected`;
  return <>
    <h3 className="settings-menu-section-label">Help &amp; About</h3>
    {model.appVersion ? (
      <SearchableSetting id="version" matchingSettingIds={matchingSettingIds}>
        <div className="settings-menu-row">
          <div className="settings-menu-copy">
            <strong>Version</strong>
            <span>{versionText}</span>
          </div>
        </div>
      </SearchableSetting>
    ) : null}
    <SearchableSetting id="github" matchingSettingIds={matchingSettingIds}>
      <button type="button" className="settings-menu-link-row" onClick={() => actions.openExternal(SENSE_BRIDGE_GITHUB_URL)}>
        <span className="settings-menu-link-icon" aria-hidden="true"><IconBrandGithub size={18} /></span>
        <span className="settings-menu-link-copy">
          <strong>GitHub</strong>
          <span>Katkat95</span>
        </span>
        <IconChevronRight className="settings-menu-link-chevron" size={16} aria-hidden="true" />
      </button>
    </SearchableSetting>
    <SearchableSetting id="credits" matchingSettingIds={matchingSettingIds}>
      <button type="button" className="settings-menu-link-row" onClick={() => actions.openExternal(ORIGINAL_DS5_BRIDGE_GITHUB_URL)}>
        <span className="settings-menu-link-icon" aria-hidden="true"><IconHeart size={18} /></span>
        <span className="settings-menu-link-copy">
          <strong>Credits &amp; Thanks</strong>
          <span>Special thanks to SundayMoments for the original DS5 Bridge project</span>
        </span>
        <IconChevronRight className="settings-menu-link-chevron" size={16} aria-hidden="true" />
      </button>
    </SearchableSetting>
  </>;
}
