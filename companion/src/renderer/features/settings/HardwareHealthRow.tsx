import { useLocalization } from '../../common/localization';
import { deriveRp2350HardwareHealth, type Rp2350HardwareHealthInput } from './hardware-health-model';

export function HardwareHealthRow({ health }: { readonly health: Rp2350HardwareHealthInput }) {
  const { translate } = useLocalization();
  const summary = deriveRp2350HardwareHealth(health, translate);

  return (
    <div className="settings-menu-row hardware-health-row" data-testid="rp2350-hardware-health">
      <div className="settings-menu-copy">
        <strong>RP2350 Hardware Health</strong>
        <span className="hardware-health-grid">
          <span className={`hardware-health-item tone-${summary.slotTone}`}>
            Active Slot: <strong>{summary.slotLabel}</strong>
          </span>
          {' · '}
          <span className={`hardware-health-item tone-${summary.bootTone}`}>
            Last Boot: <strong>{summary.bootReasonLabel}</strong>
          </span>
          {' · '}
          <span className={`hardware-health-item tone-${summary.powerTone}`}>
            Thermal/Brownout: <strong>{summary.powerAlertLabel}</strong>
          </span>
          {' · '}
          <span className={`hardware-health-item tone-${summary.linkTone}`}>
            BT/USB Link: <strong>{summary.linkQualityLabel}</strong>
          </span>
        </span>
      </div>
    </div>
  );
}
