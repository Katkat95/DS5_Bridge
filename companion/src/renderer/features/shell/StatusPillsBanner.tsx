import React from 'react';
import { IconSparkles, IconVolume, IconVolumeOff } from '@tabler/icons-react';
import type { StatusPillState } from '../../../shared/app-state-store';

export interface StatusPillsBannerProps {
  donglePill: StatusPillState;
  controllerPill: StatusPillState;
  audioProfilePill: StatusPillState;
  temporaryQuietMode: boolean;
  regionLabel?: string;
  quietModeOnLabel?: string;
  quietModeOffLabel?: string;
  dongleText?: string;
  controllerText?: string;
  profileText?: string;
  onSelectTab: (tab: StatusPillState['targetTab']) => void;
  onToggleQuietMode: () => void;
}

const SEVERITY_CLASS: Record<StatusPillState['severity'], string> = {
  ok: 'status-pill--ok',
  warning: 'status-pill--warning',
  error: 'status-pill--error',
  inactive: 'status-pill--inactive'
};

export const StatusPillsBanner: React.FC<StatusPillsBannerProps> = ({
  donglePill,
  controllerPill,
  audioProfilePill,
  temporaryQuietMode,
  regionLabel = 'Bridge status summary',
  quietModeOnLabel = 'Quiet Mode: ON',
  quietModeOffLabel = 'Quiet Mode: OFF',
  dongleText,
  controllerText,
  profileText,
  onSelectTab,
  onToggleQuietMode
}) => {
  const pills = [
    { pill: donglePill, text: dongleText ?? donglePill.detailText },
    { pill: controllerPill, text: controllerText ?? controllerPill.detailText },
    { pill: audioProfilePill, text: profileText ?? audioProfilePill.detailText }
  ];
  const quietLabel = temporaryQuietMode ? quietModeOnLabel : quietModeOffLabel;

  return (
    <div className="status-pills-banner" role="region" aria-label={regionLabel}>
      {pills.map(({ pill, text }) => (
        <button
          key={pill.id}
          type="button"
          className={`status-pill ${SEVERITY_CLASS[pill.severity]}`}
          data-pill-id={pill.id}
          title={text}
          onClick={() => onSelectTab(pill.targetTab)}
        >
          {pill.id === 'audio-profile' ? (
            <IconSparkles className="status-pill__icon" size={12} stroke={2} aria-hidden="true" />
          ) : (
            <span className="status-pill__dot" aria-hidden="true" />
          )}
          <span className="status-pill__detail">{text}</span>
        </button>
      ))}
      <button
        type="button"
        className={`status-pill-quiet-toggle ${temporaryQuietMode ? 'is-active' : ''}`}
        aria-pressed={temporaryQuietMode}
        onClick={onToggleQuietMode}
      >
        {temporaryQuietMode ? (
          <IconVolumeOff className="status-pill-quiet-toggle__icon" size={13} stroke={2} aria-hidden="true" />
        ) : (
          <IconVolume className="status-pill-quiet-toggle__icon" size={13} stroke={2} aria-hidden="true" />
        )}
        <span>{quietLabel}</span>
      </button>
    </div>
  );
};
