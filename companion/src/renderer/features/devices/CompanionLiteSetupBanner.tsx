import { useState } from 'react';
import { IconCheck, IconCopy, IconTerminal2 } from '@tabler/icons-react';
import {
  companionLiteSetupCommand,
  type CompanionLiteSetupIssue
} from './companion-lite-setup';

export interface CompanionLiteSetupBannerProps {
  readonly issue: CompanionLiteSetupIssue;
}

export function CompanionLiteSetupBanner({ issue }: CompanionLiteSetupBannerProps) {
  const [copied, setCopied] = useState(false);
  const command = companionLiteSetupCommand(issue);
  const isMissingLibUsb = issue === 'missing-libusb';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      className="devices-guided-repairing"
      role="status"
      aria-label="Companion Lite setup"
      data-l10n="off"
    >
      <div className="devices-guided-repairing-copy">
        <h3>
          <IconTerminal2 size={16} aria-hidden="true" />{' '}
          {isMissingLibUsb ? 'Install libusb support' : 'Install Linux udev rules'}
        </h3>
        <p>
          {isMissingLibUsb
            ? 'Run this command in companion/ to enable USB communication on macOS and Linux:'
            : 'Run this command to allow unprivileged access to your RP2350 bridge, then unplug and replug it:'}
        </p>
        <code>{command}</code>
      </div>
      <button type="button" className="secondary-action" onClick={() => void handleCopy()}>
        {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </section>
  );
}
