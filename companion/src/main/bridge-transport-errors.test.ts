import { describe, expect, it } from 'vitest';
import { ProtocolError } from '../shared/protocol';
import { isBridgeTransportError, isProtocolMismatch } from './bridge-transport-errors';

describe('bridge-transport-errors', () => {
  it('recognizes WinUSB, libusb, and disconnected transport errors', () => {
    expect(isBridgeTransportError(new Error('WinUSB bridge GET_REPORT failed'))).toBe(true);
    expect(isBridgeTransportError(new Error('WinUSB bridge helper request timed out'))).toBe(true);
    expect(isBridgeTransportError(new Error('libusb bridge transport is closed.'))).toBe(true);
    expect(isBridgeTransportError(new Error('libusb bridge GET_REPORT did not return a buffer.'))).toBe(true);
    expect(isBridgeTransportError(new Error('LIBUSB_ERROR_NO_DEVICE'))).toBe(true);
    expect(isBridgeTransportError(new Error('LIBUSB_TRANSFER_STALL'))).toBe(true);
    expect(isBridgeTransportError(new Error('A device attached to the system is not functioning.'))).toBe(true);
    expect(isBridgeTransportError(new Error('No companion bridge is connected.'))).toBe(true);
  });

  it('ignores non-transport errors', () => {
    expect(isBridgeTransportError(new Error('Invalid preset JSON'))).toBe(false);
    expect(isBridgeTransportError(new ProtocolError('Mismatch', 'bad-version'))).toBe(false);
  });

  it('detects protocol version mismatch errors', () => {
    expect(isProtocolMismatch(new ProtocolError('Mismatch', 'bad-version'))).toBe(true);
    expect(isProtocolMismatch(new ProtocolError('Short report', 'bad-length'))).toBe(false);
    expect(isProtocolMismatch(new Error('bad-version'))).toBe(false);
  });
});
