import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/latin-700.css';
import { BridgeMark } from './BridgeMark';
import './shell-sidebar.css';

export function ShellSidebarHeader() {
  return (
    <div className="sidebar-brand" aria-label="SenseBridge" data-l10n="off">
      <BridgeMark />
      <span className="sidebar-brand-copy">
        <span className="sidebar-brand-primary">Sense</span>
        <span className="sidebar-brand-accent">Bridge</span>
      </span>
    </div>
  );
}
