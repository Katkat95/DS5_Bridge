import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH = path.join('tools', 'windows', 'clean-ds5bridge-devices.ps1');
export const POWERSHELL_ERROR_OUTPUT_MAX_CHARS = 8192;
export const CLEANUP_LOG_EXCERPT_MAX_CHARS = 3000;

export function quotePowerShellString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function quoteWindowsCommandArgument(value: string): string {
  if (!/[\s"]/.test(value)) {
    return value;
  }
  return `"${value.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/g, '$&$&')}"`;
}

export function createWindowsDeviceCleanupLogPath(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(tmpdir(), `ds5-bridge-device-cleanup-${process.pid}-${stamp}.log`);
}

export function createWindowsDeviceCleanupRunnerPath(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(tmpdir(), `ds5-bridge-device-cleanup-runner-${process.pid}-${stamp}.ps1`);
}

export function readCleanupLogExcerpt(logPath: string): string {
  try {
    if (!existsSync(logPath)) {
      return '';
    }
    const text = readFileSync(logPath, 'utf8').trim();
    if (text.length <= CLEANUP_LOG_EXCERPT_MAX_CHARS) {
      return text;
    }
    return text.slice(-CLEANUP_LOG_EXCERPT_MAX_CHARS);
  } catch {
    return '';
  }
}

export function buildWindowsDeviceCleanupRunnerScript(scriptPath: string, logPath: string): string {
  const quotedScriptPath = quotePowerShellString(scriptPath);
  const quotedLogPath = quotePowerShellString(logPath);
  return [
    "$ErrorActionPreference = 'Stop'",
    `$logPath = ${quotedLogPath}`,
    `$scriptPath = ${quotedScriptPath}`,
    'try {',
    "  \"DS5 Bridge emergency cleanup started: $(Get-Date -Format o)\" | Out-File -LiteralPath $logPath -Encoding UTF8",
    '  & $scriptPath -Apply -IncludeBluetooth -RepeatUntilClean -Force -Confirm:$false *>&1 | Tee-Object -FilePath $logPath -Append',
    '  $exitCode = if ($null -eq $global:LASTEXITCODE) { 0 } else { $global:LASTEXITCODE }',
    "  \"DS5 Bridge emergency cleanup exited: $exitCode\" | Out-File -LiteralPath $logPath -Encoding UTF8 -Append",
    '  exit $exitCode',
    '} catch {',
    '  $message = if ($_.Exception) { $_.Exception.Message } else { $_ | Out-String }',
    "  \"ERROR: $message\" | Out-File -LiteralPath $logPath -Encoding UTF8 -Append",
    '  $_ | Out-String | Out-File -LiteralPath $logPath -Encoding UTF8 -Append',
    '  exit 1',
    '}'
  ].join('\r\n');
}

export function resolveWindowsDeviceCleanupScriptPath(): string {
  const packagedCandidate = process.resourcesPath
    ? path.join(process.resourcesPath, WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH)
    : null;
  const candidates = [
    packagedCandidate,
    path.resolve(process.cwd(), WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH),
    path.resolve(process.cwd(), '..', WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH),
    path.resolve(__dirname, '..', '..', '..', WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH),
    path.resolve(__dirname, '..', '..', '..', '..', WINDOWS_DEVICE_CLEANUP_RELATIVE_PATH)
  ].filter((candidate): candidate is string => Boolean(candidate));

  const scriptPath = candidates.find((candidate) => existsSync(candidate));
  if (!scriptPath) {
    throw new Error('Windows device cleanup script is missing.');
  }
  return scriptPath;
}

export async function runElevatedWindowsDeviceCleanup(scriptPath: string, logPath: string): Promise<void> {
  const runnerPath = createWindowsDeviceCleanupRunnerPath();
  writeFileSync(runnerPath, buildWindowsDeviceCleanupRunnerScript(scriptPath, logPath), 'utf8');
  const cleanupArguments = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    runnerPath
  ].map(quoteWindowsCommandArgument).join(' ');
  const command = [
    "$ErrorActionPreference = 'Stop';",
    `$process = Start-Process -FilePath ${quotePowerShellString('powershell.exe')} -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList ${quotePowerShellString(cleanupArguments)};`,
    'exit $process.ExitCode'
  ].join(' ');

  await new Promise<void>((resolve, reject) => {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      command
    ], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    const appendOutput = (chunk: Buffer) => {
      output += chunk.toString('utf8');
      if (output.length > POWERSHELL_ERROR_OUTPUT_MAX_CHARS) {
        output = output.slice(-POWERSHELL_ERROR_OUTPUT_MAX_CHARS);
      }
    };
    child.stdout.on('data', appendOutput);
    child.stderr.on('data', appendOutput);
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      const logExcerpt = readCleanupLogExcerpt(logPath);
      const details = logExcerpt || output.trim();
      const suffix = details ? `\n\n${details}` : ` See log: ${logPath}. Runner: ${runnerPath}`;
      reject(new Error(`Windows device cleanup failed.${suffix}`));
    });
  });
}
