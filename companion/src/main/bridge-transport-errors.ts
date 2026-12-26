import { ProtocolError } from '../shared/protocol';

/**
 * Returns true when an error indicates a dropped, timed-out, or unavailable
 * WinUSB or libusb bridge transport rather than a logical/protocol error.
 */
export function isBridgeTransportError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /WinUSB bridge (?:GET_REPORT|SET_REPORT|sendFeatureReport|getFeatureReport) failed/i.test(message)
    || /WinUSB bridge helper request timed out/i.test(message)
    || /libusb bridge (?:GET_REPORT|SET_REPORT|transport is closed)/i.test(message)
    || /LIBUSB_(?:ERROR_(?:NO_DEVICE|IO|PIPE|TIMEOUT|NOT_FOUND)|TRANSFER_(?:ERROR|NO_DEVICE|STALL|TIMED_OUT))/i.test(message)
    || /A device attached to the system is not functioning/i.test(message)
    || /No companion bridge is connected/i.test(message);
}

/**
 * Returns true when a protocol error specifically reports an incompatible
 * companion protocol version.
 */
export function isProtocolMismatch(error: unknown): error is ProtocolError {
  return error instanceof ProtocolError && error.code === 'bad-version';
}
