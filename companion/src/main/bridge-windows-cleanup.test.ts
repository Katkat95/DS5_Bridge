import { describe, expect, it } from 'vitest';
import {
  buildWindowsDeviceCleanupRunnerScript,
  quotePowerShellString,
  quoteWindowsCommandArgument
} from './bridge-windows-cleanup';

describe('bridge-windows-cleanup', () => {
  it('quotes PowerShell strings and Windows command arguments', () => {
    expect(quotePowerShellString("C:\\O'Reilly\\script.ps1")).toBe("'C:\\O''Reilly\\script.ps1'");
    expect(quoteWindowsCommandArgument('-NoProfile')).toBe('-NoProfile');
    expect(quoteWindowsCommandArgument('C:\\Program Files\\test.ps1')).toBe('"C:\\Program Files\\test.ps1"');
  });

  it('builds a runner script containing both paths', () => {
    const script = buildWindowsDeviceCleanupRunnerScript('C:\\script.ps1', 'C:\\cleanup.log');
    expect(script).toContain("'C:\\script.ps1'");
    expect(script).toContain("'C:\\cleanup.log'");
    expect(script).toContain('-RepeatUntilClean');
  });
});
