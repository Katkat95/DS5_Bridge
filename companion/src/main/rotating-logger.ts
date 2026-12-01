import fs from 'node:fs';
import path from 'node:path';
import { redactLocalPaths } from './app-paths-provider';

export const MAX_LOG_BYTES = 512 * 1024; // 512 KB
export const MAX_LOG_LINES = 500;

export class RotatingLocalLogger {
  private readonly logFilePath: string;
  private lines: string[] = [];

  constructor(logsDir: string, fileName = 'ds5-bridge.log') {
    this.logFilePath = path.join(logsDir, fileName);
  }

  append(level: 'INFO' | 'WARN' | 'ERROR', message: string): void {
    const safeMessage = redactLocalPaths(message).replace(/[\r\n]+/g, ' ').trim();
    const entry = `${new Date().toISOString()} [${level}] ${safeMessage}`;
    this.lines.push(entry);
    if (this.lines.length > MAX_LOG_LINES) {
      this.lines = this.lines.slice(this.lines.length - MAX_LOG_LINES);
    }
    this.flushBounded();
  }

  getLines(): readonly string[] {
    return this.lines;
  }

  private flushBounded(): void {
    try {
      fs.mkdirSync(path.dirname(this.logFilePath), { recursive: true });
      let text = `${this.lines.join('\n')}\n`;
      while (Buffer.byteLength(text, 'utf8') > MAX_LOG_BYTES && this.lines.length > 1) {
        this.lines.shift();
        text = `${this.lines.join('\n')}\n`;
      }
      fs.writeFileSync(this.logFilePath, text, 'utf8');
    } catch {
      // Never throw from logger on read-only media
    }
  }
}

export interface DiagnosticReportInput {
  appVersion: string;
  firmwareVersion: string | null;
  storageMode: 'portable' | 'standard';
  linkMode: string;
  hidAccessState: string;
  radioQualityPercent: number | null;
  usb3CaptureCardDetected: boolean;
  recentLogs: readonly string[];
}

export function buildAnonymizedDiagnosticReport(input: DiagnosticReportInput): string {
  const safeLogs = input.recentLogs.slice(-50).map((line) => redactLocalPaths(line));
  const tips: string[] = [];
  if (input.radioQualityPercent !== null && input.radioQualityPercent < 55) {
    tips.push('Low radio quality: keep the RP2350 bridge away from USB 3.0 ports and 2.4 GHz receivers.');
  }
  if (input.usb3CaptureCardDetected) {
    tips.push('USB 3.x capture card detected: place the DS5 Bridge on a separate root hub / USB 2.0 port to avoid bandwidth contention.');
  }

  return JSON.stringify({
    appVersion: input.appVersion,
    firmwareVersion: input.firmwareVersion ?? 'unknown',
    storageMode: input.storageMode,
    linkMode: input.linkMode,
    hidAccessState: input.hidAccessState,
    radioQualityPercent: input.radioQualityPercent,
    topologyTips: tips,
    recentLogs: safeLogs
  }, null, 2);
}
