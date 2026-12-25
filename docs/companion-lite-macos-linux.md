# Companion Lite (macOS / Linux / SteamOS) — Architecture & Plan

This document specifies how to add a lightweight **Companion Lite** build for **macOS** and **Linux / SteamOS** covering dongle management, profiles, LED control, and UF2 firmware flashing — **without modifying the RP2350 firmware** and without porting the Windows-only WASAPI audio-haptics engine (`AudioHelper.exe`).

## Scope

### Included in Companion Lite
- Dongle discovery & connection management (status, board target, active A/B slot, diagnostics)
- Hardware profiles, game profile settings, LED / lightbar policy, shortcuts, and calibration UI
- Local and one-click UF2 firmware flashing (`SHA-256` verification, slot budget check, BOOTSEL detection)
- Preset catalog updates (Ed25519 + `SHA-256` verification)

### Explicitly Windows-only (disabled gracefully outside `win32`)
- `AudioHelper.exe` (.NET 9 + WASAPI loopback audio-driven HD haptics)
- Windows foreground game auto-detection (`PROCESS_QUERY_LIMITED_INFORMATION`)
- Windows Wake-on-LAN adapter inspection
- `tools/windows/clean-ds5bridge-devices.ps1`

## Critical Hardware Finding: Vendor-Class USB (`0xFF`), Not HID

The RP2350 firmware exposes the Companion control bridge as a **USB Vendor-class (`0xFF`) Bulk OUT + Control** interface, not a HID interface (`src/usb_descriptors.c`):

- `VENDOR_BRIDGE_CONTROL_GET_REPORT = 0x31` (control IN, `wIndex = bridge_interface_number`, max 64 bytes)
- `VENDOR_BRIDGE_CONTROL_SET_REPORT = 0x32` (control OUT, `wIndex = bridge_interface_number`, max 64 bytes)
- Buffer size: `vendor_bridge_control_buffer[64]`
- Vendor IDs: `0x054C` (DualSense / DualSense Edge / DS4 personas) and `0x1209` (bridge-only / XUSB360 persona)

Because this interface is vendor-class, **`node-hid` alone cannot talk to the Companion control channel**. Non-Windows builds must use **`libusb`** (e.g., via the npm `usb` package or a small native helper).

## Existing Clean Seams in `companion/`

| Area | Current file | Existing seam |
| --- | --- | --- |
| UI / React / i18n | `companion/src/renderer/**` | Already 100% cross-platform |
| Protocol / crypto / catalog | `companion/src/shared/**` | Pure TypeScript, already cross-platform |
| Dongle census | `companion/src/main/bridge-census-client.ts` | Already abstracted behind `BridgeCensusPort` (`list()`, `isResident()`, `stop()`) |
| Bridge transport | `companion/src/main/winusb-companion-transport.ts` | Minimal contract: `path`, `getFeatureReport()`, `sendFeatureReport()`, `write()`, `close()`, `'close'` event |
| UF2 BOOTSEL drive scan | `companion/src/main/pico-firmware-updater.ts` | Isolated in `defaultDriveRoots()` |
| OS feature guards | `main.ts`, `bridge-service.ts`, `game-library-scanner.ts`, `wake-on-lan-targets.ts` | Already guarded by `process.platform !== 'win32'` |

## Implementation Phases

### Phase 1 — Cross-platform UF2 bootloader mount detection ✅
- `defaultDriveRoots(platform, env)` in `companion/src/main/pico-firmware-updater.ts` now returns:
  - **Windows (`win32`)**: `D:\` through `Z:\`
  - **macOS (`darwin`)**: `/Volumes/RPI-RP2`, `/Volumes/RP2350`
  - **Linux / SteamOS (`linux`)**: `/run/media/$USER/{RPI-RP2,RP2350}`, `/media/$USER/{RPI-RP2,RP2350}`, `/mnt/{RPI-RP2,RP2350}` (plus `/media/{RPI-RP2,RP2350}`)
- Verified with unit tests in `companion/src/main/pico-firmware-updater.test.ts`.

### Phase 2 — Extract `CompanionTransport` interface ✅
- Added `companion/src/main/companion-transport.ts` defining `CompanionTransport` and `CompanionTransportOpenOptions` matching `WinUsbCompanionTransport`'s public surface (`path`, `getFeatureReport`, `sendFeatureReport`, `write`, `close`, event emitter `'close'` / `'error'` / `'status'`).
- Updated `WinUsbCompanionTransport` (`implements CompanionTransport`) and `BridgeService` internal references to depend on `CompanionTransport`.
- Zero behavioral change on `win32`; all Windows transport tests stay identical.

### Phase 3 — `libusb` Backend (`LibUsbBridgeCensus` + `LibUsbCompanionTransport`) ✅
- Added `companion/src/main/libusb-companion-transport.ts` implementing:
  - `LibUsbBridgeCensus` (`BridgeCensusPort`) scanning vendor-class (`0xFF`) bridge interfaces with a Bulk OUT endpoint on VIDs `0x054C` / `0x1209`.
  - `LibUsbCompanionTransport` (`CompanionTransport`) mirroring `WinUsbBridgeTransport.cs` byte-for-byte (`GET_REPORT`: `0xC1`/`0x31`/`wValue=reportId`, `SET_REPORT`: `0x41`/`0x32`/`wValue=report[0]`, Bulk OUT 64 B `write()`).
  - Lazy `require('usb')` loading so Windows builds and CI tests never require `node-usb`.
- Wired platform selection in `bridge-service.ts` (`win32` → `WinUsb*`; `darwin`/`linux` → `LibUsb*`).
- Verified with unit tests in `companion/src/main/libusb-companion-transport.test.ts`.

### Phase 4 — Platform Permissions & Packaging ✅
- **Linux / SteamOS**: added `tools/linux/99-ds5-bridge.rules` (udev rules granting unprivileged access to VIDs `054c`, `1209`, and RP2040/RP2350 BOOTSEL `2e8a`).
  ```bash
  sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/
  sudo udevadm control --reload-rules && sudo udevadm trigger
  ```
- **macOS**: until builds are signed and notarized with an Apple Developer ID, users must right-click → **Open** on first launch to clear Gatekeeper.
- **`companion/package.json`**: added `build:lite` (runs `build:app` without `.NET` or `PowerShell`) and `electron-builder` targets for `mac` (`dmg`) and `linux` (`AppImage`).
- **Runtime dependency note**: install the optional `usb` (`libusb`) package on macOS/Linux before launching Companion Lite (`npm install --no-save usb`).
