import os from 'node:os';
import { redactLocalPaths } from './app-paths-provider';

export interface DiagnosticAnonymizeOptions {
  hostname?: string;
  username?: string;
  extraIdentifiers?: readonly string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function maskMacAddress(mac: string): string {
  const separator = mac.includes('-') ? '-' : ':';
  const parts = mac.split(/[:-]/);
  if (parts.length !== 6) {
    return '<MAC_REDACTED>';
  }
  return `${parts[0].toUpperCase()}${separator}${parts[1].toUpperCase()}${separator}${parts[2].toUpperCase()}${separator}**${separator}**${separator}**`;
}

function replaceLiteralCaseInsensitive(text: string, needle: string | undefined, replacement: string): string {
  if (!needle || needle.trim().length < 2) {
    return text;
  }
  const regex = new RegExp(escapeRegExp(needle.trim()), 'gi');
  return text.replace(regex, replacement);
}

/**
 * Purges personal/machine identifiers from diagnostic text:
 * - Windows/POSIX local paths (`redactLocalPaths`)
 * - Machine hostname (`os.hostname()`)
 * - Current OS username
 * - Full MAC addresses (preserving OUI prefix only)
 * - Email addresses and caller-supplied identifiers (e.g. chip/bridge serials)
 */
export function anonymizeDiagnosticText(
  input: string,
  options: DiagnosticAnonymizeOptions = {}
): string {
  if (!input) {
    return input;
  }

  let output = redactLocalPaths(input);

  const hostname = options.hostname ?? os.hostname();
  output = replaceLiteralCaseInsensitive(output, hostname, '<HOSTNAME>');

  let username = options.username;
  if (!username) {
    try {
      username = os.userInfo().username;
    } catch {
      username = process.env.USERNAME ?? process.env.USER;
    }
  }
  output = replaceLiteralCaseInsensitive(output, username, '<USER>');

  // Full 6-octet MAC addresses (colon or dash separated) -> keep OUI prefix only.
  output = output.replace(
    /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g,
    (match) => maskMacAddress(match)
  );

  // Email addresses.
  output = output.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    '<EMAIL>'
  );

  if (options.extraIdentifiers) {
    for (const id of options.extraIdentifiers) {
      output = replaceLiteralCaseInsensitive(output, id, '<REDACTED_ID>');
    }
  }

  return output;
}

/**
 * Recursively anonymizes all string values inside a JSON-serializable structure.
 */
export function anonymizeDiagnosticValue<T>(
  value: T,
  options: DiagnosticAnonymizeOptions = {}
): T {
  if (typeof value === 'string') {
    return anonymizeDiagnosticText(value, options) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => anonymizeDiagnosticValue(item, options)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = anonymizeDiagnosticValue(v, options);
    }
    return out as T;
  }
  return value;
}
