[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# Changelog

All notable changes to **DS5 Bridge** are documented in this file.  
Toutes les modifications notables apportées à **DS5 Bridge** sont documentées dans ce fichier.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).  
Ce fichier suit le format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et ce projet respecte la gestion sémantique de version ([SemVer](https://semver.org/lang/fr/)).

---

## English

### [1.3.2] - 2026-12-26

#### Added
- **Radio Disconnect & Reconnect Telemetry**: Exposed `bt_last_disconnect_reason()`, `bt_range_loss_events()`, and `bt_fast_reconnect_completions()` in `src/bt.h` / `src/bt.cpp`, encoded them in unused bytes `47..55` of `REPORT_ID.RADIO_TELEMETRY` (`0x14`) without breaking protocol `1.25`, polled them every `2 s` in `BridgeService`, and displayed a localized **Radio Telemetry** row in `SystemPage` → **Diagnostics**.
- **Game Profiles & Calibration**: Added `Auto ROM` / `Auto Recomp` / `Manual` / `Customized` source badges, exposed the **Competitive Fast-Path** override toggle and badge, added an optional `targetControllerType` (`Any` / `DualSense` / `DualSense Edge`) auto-detection filter, and added live radial stick drift readout with one-click **Apply Suggested** deadzone calibration in `StickDeadzonesPage`.
- **Companion UX & Quick Controls**: Added a localized **Desktop Mode / Game Mode** quick toggle in the system tray (`quiet` ↔ `balanced`), a **Hardware Profile** quick toggle (**PC Windows** / **Steam Deck Dock**) in `SystemPage` (`bridge:setHardwareProfile`), indicative battery runtime estimation and dynamic status tones in `OverviewPage`, and a guided **Companion Lite** setup banner (`libusb` / Linux `udev`) with one-click **Copy** on `DevicesPage`.

#### Changed
- **Code Modularization & Cleanup**: Extracted 11 pure, unit-tested helper modules out of `bridge-service.ts` (`-932` net lines: transport errors, protocol encoders, config normalizers, virtual keys, debug/trace formatters, persona helpers, presets, firmware version helpers, diagnostics factory, shortcut events, and Windows cleanup helpers).
- **Bundle, Fonts & Dependencies**: Replaced the sole `lucide-react` icon (`Radar`) with `IconRadar` (`@tabler/icons-react`) and uninstalled `lucide-react` (`-2,218` Vite modules), moved `@fontsource/montserrat` to `devDependencies`, trimmed unused `Inter` subsets and redundant Montserrat `.woff` files (`fonts.css`, `-195.8 KB`), split the preset catalog into a dedicated `game-presets-catalog` chunk (`GameProfilesPage`: `896.45 KB → 24.06 KB`), and removed unused Kitsune SVG assets and dead `.kitsune-promotion-*` CSS rules/tokens (`-279` lines).
- **Companion Lite CI & Packaging**: Added explicit `node node_modules/electron/install.js` and `electronLanguages` trimming to `companion-lite-release.yml` / `electron-builder.lite.json`, isolated Windows-only `extraResources` under `build.win`, and added dedicated `mac`/`linux` `artifactName` templates in `companion/package.json`.

#### Fixed
- **Firmware Range-Loss Reconnect**: Reset `bt_reconnect_backoff` on `ImmediateBridgeOnlyAndFastReconnect` in `src/bt.cpp` so a stale rejection backoff (up to `8 s`) cannot delay immediate DualSense reconnection after a radio range loss (`0x08` / `0x22`).
- **Companion Lite Hardening**: Extended `isBridgeTransportError()` for `libusb` errors, added explicit `process.platform === 'win32'` guards in `audio-helper.ts`, improved the missing-`libusb` error message, exposed `hostPlatform` in `BridgeSnapshot` to hide Windows Emergency Repair and disable WASAPI audio-haptics polling off Windows, and added explicit `sandbox: true` on `sessionEndReceiverWindow`.
- **System Tab Visual Layout (FR)**: Widened `.system-heading` right column (preventing `Personnalisé` truncation), increased `.system-profile-summary` column gap (`10px → 24px`), widened Diagnostics label column (`74px → 112px`), aligned all `.device-control-row` controls to `320px` with a 2-column `dual-selector`, fixed `.device-list` row count (`repeat(5, ...)`), and localized **Radio Telemetry**.
- **Changelog & Tests**: Fixed `CHANGELOG.md` comparison links (`v1.2.1`–`v1.3.1`) and FR UI button/filter labels, pointed `ipc-contract.test.ts` to `bridge-virtual-keys.ts`, and wrapped async state updates in `act()` in `SettingsPage.rendered.test.tsx` / `WakeOnLanSettings.rendered.test.tsx`.

### [1.3.1] - 2026-12-26

#### Added
- **RP2350 Audio DSP**: Added zero-allocation 100 Hz Butterworth high-pass filter (`src/mic_dsp.h`) for the DualSense microphone (cuts handling bumps and trigger vibrations without gating speech) and a gentle `+2.5 dB @ 2.5 kHz` (`Q = 1.8`) presence peaking EQ in `SpeakerDsp` (`src/speaker_dsp.h`).
- **Windows Charging & Full-Charge Notifications**: Added `rawPowerState` transition toasts (`charging`, `fully charged`, `charging stopped`) in `bridge-service.ts`, enabled `notifyControllerConnection` by default, and centralized 9-language localization for Windows toasts, tray menu labels, and tray tooltips (`main-locale.ts`).
- **New DS5 Bridge Brand Icon**: Replaced generic purple logo with a minimalist geometric DualSense silhouette + wireless signal arcs (`assets/controllers/ds5-bridge_*.{png,ico}`, 16–256 multi-size ICO).

#### Changed
- **Companion Size & Dependency Updates**: Merged `npm-minor-and-patch` (Electron 42.11.16, electron-builder 26.18.1), `Concentus 2.2.3` (migrated to `OpusCodecFactory` + `Span<>`), `NAudio 2.4.0` (adapted `BufferedWaveProvider` constructor), `HidSharp 2.6.4`, trimmed Chromium `locales/` (`47.2 MB → 5.8 MB`), and switched `AudioHelper` to compressed single-file publish (`140.3 MB → 54.9 MB`).
- **Build Configuration**: Switched `electron-builder` from `signAndEditExecutable: false` to `signExecutable: false` so icons and metadata stay embedded in `DS5 Bridge.exe`, and aligned `allowScripts` with `electron@42.11.16`.

#### Fixed
- **Firmware Hardening**: Added lock-free predicate `push_overwrite_if()` in `ExactAudioQueue` to close the `mic_stream_generation` TOCTOU window, checked `opus_encoder_ctl()` returns and `encoded_bytes` upper bound, marked `sanitizedHostOutput` `[[maybe_unused]]`, and added compiled unit tests in `exact_audio_queue_test.cpp`.
- **Disconnect Toast on Sleep**: Called `noteControllerUnavailableForToasts()` in `publishError()` for bridge transport errors so the disconnect notification fires immediately when the controller sleeps.
- **Speaker Test MP3 in Single-File Publish**: Added `<ExcludeFromSingleFile>true</ExcludeFromSingleFile>` for `test-speaker-tone-silence-tail.mp3` in `AudioHelper.csproj`.
- **Bootloader Combo Responsiveness**: Lowered `CONFIRMATION_POLL_MS` from `200 ms` (5 Hz) to `50 ms` (20 Hz).
- **Audio Test Error Badge**: Stripped raw Electron IPC prefixes, fixed badge tone to `bad` when an error occurs, and ensured long messages truncate cleanly.
- **Test Isolation**: Cleared `services` and `tempDirs` arrays in `bridge-service.test.ts` `afterEach`.
- **Release CI Packaging**: Upgraded `ds5-bridge_app-icon-tile.png` to `512×512` for macOS `.dmg` builds and explicitly installed the Electron runtime (`node node_modules/electron/install.js`) in `.github/workflows/release.yml`.

### [1.3.0] - 2026-12-25

#### Added
- **Companion Lite Foundation (macOS / Linux / SteamOS)**
  - Extracted the shared `CompanionTransport` interface (`companion/src/main/companion-transport.ts`) decoupling `BridgeService` from `WinUsbCompanionTransport`.
  - Added cross-platform UF2 BOOTSEL drive discovery (`defaultDriveRoots()` in `pico-firmware-updater.ts`) for **macOS** (`/Volumes/{RPI-RP2,RP2350}`) and **Linux / SteamOS** (`/run/media/$USER/...`, `/media/$USER/...`, `/media/...`, `/mnt/...`) with unit tests.
  - Added the `libusb` backend (`LibUsbBridgeCensus` and `LibUsbCompanionTransport` in `libusb-companion-transport.ts`) matching `WinUsbBridgeTransport.cs` control/bulk transfers (`0xC1`/`0x31`, `0x41`/`0x32`, 64 B Bulk OUT) with lazy `require('usb')` loading and unit tests.
  - Added unprivileged Linux/SteamOS udev rules (`tools/linux/99-ds5-bridge.rules`), `build:lite` script and `mac` (`dmg`) / `linux` (`AppImage`) `electron-builder` targets in `companion/package.json`, and architecture documentation (`docs/companion-lite-macos-linux.md`).
- **Emulators, RecompLauncher & Opt-In Auto-Profiles / Artwork**
  - Filtered `RecompLauncher` (`recomplauncher.exe`) as a launcher in `launcher-game-resolver.ts`.
  - Added emulator ROM title detection for `RPCS3`, `Cemu`, `Xenia`, `shadPS4`, `Ryujinx`, `Azahar`, `Lime3DS`, `Citra`, `Flycast`, `Vita3K`, `melonDS`, `mGBA`, `ares`, and `xemu` in `game-detection-rules.ts`.
  - Added opt-in `autoCreateEmulatorProfiles` (default `false`), `sourceKind` (`catalog` / `auto-rom` / `auto-recomp` / `manual`), `sourceFilePath`, `reconcileAutoDetectedProfiles()` catalog-update protection, `auto-profile-factory.ts` (including `pruneMissingAutoCreatedProfiles()`), and offline-first `game-artwork-resolver.ts` (local cache, opt-in `Libretro Thumbnails`, opt-in `SteamGridDB` Bearer API key).
  - Wired `bridge:setAutoCreateEmulatorProfiles` and `bridge:resolveGameArtwork` IPC handlers in `main.ts`, `preload.ts`, and `bridge-service.ts`, and documented the design in `docs/auto-profiles-and-artwork.md`.
- **Multi-Platform Documentation**: Updated `README.md` (EN/FR) and `FAQ.md` (EN/FR) with **Platforms** badge, standalone note, platform-specific **Quick Start** instructions, feature comparison table (**Windows Companion** vs **Companion Lite** vs **Android**), and full step-by-step setup guides for **Windows**, **Linux / SteamOS**, **macOS**, and **Android (USB-C OTG)**.

#### Changed
- **RP2350 Firmware Hot-Path Optimizations**
  - Made `ExactAudioQueue::count_` a lock-free `std::atomic<uint16_t>` (`is_always_lock_free` asserted) to eliminate idle spinlock polling on Core 1, and added atomic `push_overwrite()` across all 5 audio/mic FIFO call sites in `src/audio.cpp` (with mic `generation` check moved before insertion).
  - Encoded Opus speaker frames directly into `static speaker_opus_element opus_element.data` (removing the intermediate `encoded[200]` buffer and copy).
  - Deduplicated host lightbar, speaker-amp, and mic ownership sanitization in `controller_output_submit_usb_payload()` (`src/main.cpp`), removing the `companionOutput` copy and 6 redundant calls (`-176 B` flash, `-172 B` static RAM, `+188 B` post-startup heap headroom).
  - Documented why `arm_core0_sram_data_xn()` remains intentionally disabled (pairing regression).
  - Updated `usb_descriptor_migration_test.cpp` capacity assertion for the atomic `ExactAudioQueue` implementation.

#### Fixed
- **French Windows Toast Localization**: Added `localizeToastBody()` in `companion/src/main/main.ts` (matching `trayLocaleLabels()`) so Windows notifications follow the selected `fr` / `system` locale without altering English unit tests.

### [1.2.4] - 2026-12-07

#### Fixed
- **Release Checker & Post-Flash Reconnect**: Parsed UF2 firmware versions independently from Companion release tags in `github-release-checker.ts` / `pico-one-click-update.ts` (stopping false update/rollback errors on companion-only releases), serialized `waitForPostFlashReconnect` with `pollInFlight` / `ensureTransportOpened`, forced immediate WinUSB census refresh, bypassed `pollPausedUntil`, and extended reconnect timeout to `40 s`.
- **Electron Main & Native `AudioHelper` Reliability**: Attached missing `'error'` listeners on helper `stdin`/`stdout`/`stderr` and discovery worker, validated IPC arguments in `main.ts`, replaced blocking startup `spawnSync('powershell.exe')` registry calls with async `spawn`, eliminated producer-side `TryTake` calls on `LockFreeSpscQueue` in `AudioHelper`, fixed sleep/wake (`micCapture.RecordingStopped`, `SuspendWasapiSessions` task/COM cleanup), corrected `AudioHelper.Dispose()` handle teardown order, synchronized DSP control updates, and guarded `WinUsbPcmTransport` constructor cleanup.
- **RP2350 Firmware & CI**: Made Core 1 → Core 0 microphone telemetry counters `std::atomic`, deduplicated Core 0 static speaker block memory, removed redundant `bt_write` in `bt_set_player_led_enabled`, applied battery LED current limits in `send_lightbar_color_report`, and added `-DENABLE_COMPANION=OFF` verification to `.github/workflows/build.yml`.
- **UI/UX, Accessibility & French Layout**: Styled `.devices-guided-repairing` cleanly inside `DevicesPage`, fixed French slider label overlap (`overview-slider-row`) and status pill overflow ellipsis, removed `nowrap` clipping on Audio descriptions, added global `:focus-visible` and `prefers-reduced-motion` support, added explicit ARIA labels on switches/sliders and `Escape`/outside-click dialog dismissal, added a `Close` action to `StartupTutorial`, clarified disconnected dongle state (`No bridge detected` + disabled `Mount`), and parallelized banner loading on `GameProfilesPage`.

### [1.2.3] - 2026-12-07

#### Fixed
- **Status Pills, Quiet Mode & Localization**: Wired `bridge:setQuietMode` and `diagnostics.wasapiExclusivePaused` into `StatusPillsBanner`, fixed the banner Quiet Mode toggle when firmware quiet mode is active, and localized all status pills across all 9 supported languages.
- **Foreground Game Detection & Manual Profile Preservation**: Replaced periodic `tasklist.exe` process spawning with passive `PROCESS_QUERY_LIMITED_INFORMATION` foreground/process polling in `AudioHelper` (`BridgeCensus` + `ForegroundGameDetector`), wired `ForegroundGameArbitrator` (Alt-Tab hysteresis) and `resolveForegroundGameTarget`, preserved manually applied game profiles during auto-detection, and reset `competitiveFastPathActive` when a competitive game profile exits.
- **Game Profiles Performance & Scanner**: Keyed `GameProfilesPage` banner loading by `bannerPath` cache to stop redundant IPC reads on every telemetry snapshot, and improved non-catalog drive scanning (`compareNonCatalogExeCandidate`) to pick the primary game executable per folder.
- **AudioHelper, Portable Isolation & AGPL-3.0 Packaging**: Handled `reason=exclusive-mode-not-allowed` in `audio-helper.ts`, exited `CompanionTransportServer` cleanly on `close`, fixed `Compile Cache` portable path isolation in `bootstrap.ts`, and updated `package-win.mjs` / `electron-builder-after-pack.cjs` to point `SOURCE.txt` to `Katkat95/DS5_Bridge` and include the AGPL-3.0 `LICENSE` in portable builds.

### [1.2.2] - 2026-12-07

#### Fixed
- **RP2350 TBYB Boot Confirmation**: Called `try_explicit_buy_if_tbyb()` in `ab_auto_rollback_confirm_if_ready()` even when `AbBootJournal` is not in `TrialPending`, preventing the RP2350 Bootrom watchdog from automatically rolling back BOOTSEL UF2 / one-click firmware updates to Slot A.

### [1.2.1] - 2026-12-07

#### Added
- **One-Click Firmware Update & Explicit Board Target**
  - Firmware companion protocol `1.25` exposes the compiled hardware target (`boardTarget`: `pico2w-4mb` vs `waveshare-16mb`) in `build_status`, alongside `activeSlot` (`A` / `B`) and A/B `rollbackState` parsing in `parseStatusReport` and `BridgeDiagnostics.activeSlot`.
  - Release asset selection in `github-release-checker.ts` now requires an explicit `boardTarget` (`DS5-Bridge-Firmware-v*.uf2` vs `DS5-Bridge-Firmware-Waveshare-v*.uf2`) and verifies `SHA256SUMS.txt` checksums.
  - `flashVerifiedFirmwareUf2Bytes` enforces anti-guessing (`boardTarget !== null`), strict `SHA-256` verification, and per-board flash slot budgets (`2031616` B / `8323072` B) before entering `BOOTSEL`.
  - Opt-in one-click update flow (`bridge:checkFirmwareRelease`, `bridge:updatePicoFirmwareOneClick` in `pico-one-click-update.ts`), post-flash HID reconnect & A/B rollback verification (`waitForPostFlashReconnect`), and `Check & Update` UI with manual `Flash` fallback in `SystemSettings.tsx`.
- **Game Profiles & Preset Catalog**
  - Added a one-click switch to native DualSense mode in game profiles.
  - Promoted calibrated DualSense presets via PCGamingWiki, signed exported preset manifests with Ed25519, and synced new calibrated game profiles.
  - Clarified and localized preset catalog update error messages.
  - Documented off-repo management, backup, and rotation continuity for the Ed25519 preset catalog signing key (`PRESETS_SIGNING_PRIVATE_KEY_PEM`) in `docs/development.md`.

#### Changed
- Updated GitHub Actions workflows (`.github/workflows/update-game-presets.yml`, `.github/workflows/release.yml`) to Node.js 24-compatible action versions (`actions/checkout@v5`, `actions/setup-node@v5`, `carlosperate/arm-none-eabi-gcc-action@v1`).

#### Fixed
- **Bootloader Mount Compatibility**: Allowed `parseDeviceIdentityReport` (`allowOlderMinor`) during bootloader authorization so `Mount` works on `1.24` and earlier firmware protocols when updating to `1.25`.
- **Build & CI Portability**: Used `path.win32` for Windows paths on POSIX CI runners and supported relative TypeScript imports in `export-presets-release.mjs`.

### [1.2.0] - 2026-12-06

#### Added
- **RP2350 Silicon, A/B Flash & Anti-Brick (`FW-Silicon-AntiBrick`)**
  - Symmetric 4 MB (and 16 MB profile) QSPI Flash A/B partitioning with 64 KB aligned boundaries, RP2350 QMI ATRAN XIP address remapping (`flash_slot_remap`), and stage-2/partition-table write-lock (`001`–`003`).
  - Dual-sector (2 × 4 KB) CRC-32 atomic A/B boot journal (`ab_boot_journal`), hardware watchdog auto-rollback (`ab_auto_rollback`) keyed on local `CYW43439` + USB/HID init, and `FirmwareIdentityAbi` status reporting (`active_slot`, `rollback_flags`, `boot_attempts`) (`004`–`006`).
  - Pre-flash Family ID / UF2 / size / `SHA-256` validation (`preflash_image_validator`, `slot_image_verifier`), clean Core 1 / DMA / radio quiesce sequence (`reboot_quiesce`), and post-build Flash slot budget gate (`verify_flash_slot_budget.cmake`, 256 KiB minimum headroom) (`007`–`010`).
  - Linker barrier to isolated end-of-Flash NVS partition with centralized bounds guard (`flash_bounds_guard`) and CRC-32 wear-leveling (`nvs_wear_ring`), Cortex-M33 `MPU` / `MSPLIM` stack guards (`stack_guard_m33`), `MPU XN` on data-only SRAM (`mpu_xn_policy`), CRC-32 `no-init` fault crumb (`fault_crumb_noinit`), post-init heap lock (`runtime_heap_lock`), and volatile key purge on sleep/reset (`volatile_purge`) (`011`–`018`, `039`).
  - `alignas(4)` DMA/PIO bounds (`dma_pio_bounds`), `SCRATCH_X` inter-core descriptors (`intercore_scratch_descriptors`), lock-free `SPSC` rings (`spsc_lockfree_ring`), `USB SOF` software cadence discipline (`usb_sof_discipline`), `hardware_adc` thermal throttling (`thermal_guard`), `POWMAN BOD` brownout load-shedding (`brownout_guard`), and automated ELF/map static memory drift gate (`verify_static_memory_drift.cmake`) (`019`–`023`, `025`–`026`, `040`).
  - Competitive `Zero-DSP / Direct-Register Fast-Path` (`096`–`100`, `102`, `104`–`105`) bypassing secondary input math and cosmetic LEDs with deterministic `time_us_32` HID frame budget telemetry (`hid_frame_budget`).
- **Radio, HID/L2CAP & Controller Output (`Radio-HID-Transport`)**
  - Strict HID `Report ID` / length validation (`hid_report_validator`), USB endpoint `STALL`/`Babble` recovery (`usb_endpoint_recovery`), disconnect/re-enumeration purge (`usb_disconnect_purge`), `USB Resume` ring reset, polling-stall output aging, control-transfer isolation (`usb_control_report_isolation`), and `S3` / `Modern Standby` descriptor consistency (`043`–`045`, `047`–`050`).
  - Assisted Bluetooth re-pairing on stale `Link Key` purge (`bt_link_key_purge`), Sony `OUI` + EIR/HID inquiry filtering (`bt_inquiry_filter`), pairing `RSSI` threshold, low-frequency `AFH` monitoring (`bt_afh_monitor`), dynamic output cadence adaptation (`bt_output_cadence`), `L2CAP` stall watchdog (`bt_l2cap_watchdog`), `78 B` + `CRC-32` `0x31` validation, `ACL` credit tracking (`bt_acl_credits`), range-loss reconnect & backoff (`bt_range_reconnect`, `bt_reconnect_backoff`), `BtInputSequenceFilter` duplicate/out-of-order filtering, and `bt_radio_telemetry` (`052`–`058`, `060`, `062`–`065`).
  - Wired PC direct-handoff arbitration (`wired-handoff-arbiter`, `067`), DualSense battery hysteresis (`dualsense_battery_status`), multi-profile session isolation (`profile_session_isolation`), `RX→USB` jitter timestamping (`rx_usb_jitter_tracker`), quadrant/deadzone stick calibration (`077`), toggleable `micro_drift_guard` (`078`), sub-ms asymmetric `button_debounce` (`079`), `IMU` filtering & rest-bias calibration (`082`–`083`), hair-trigger bounds (`084`), and NVS-backed CRC-32 calibration tables (`calibration_nvs_store`, `085`).
  - Adaptive trigger parameter/bounds validation (`adaptive_trigger_validator`), smooth `0x31` mode transitions (`trigger_mode_transition`), battery/power-aware LED current limiter (`battery_led_indicator`), redundant output suppression (`output_redundancy_filter`), congestion-aware trigger priority (`output_scheduler`), `CommandResetAdaptiveTriggers` on game exit (`093`), setpoint hysteresis (`094`), and non-blocking mechanical trigger telemetry (`trigger_mechanical_telemetry`, `095`).
- **Real-Time Audio, WASAPI & VCM DSP (`Audio-DSP-VCM`)**
  - Zero-allocation `AudioHelper.exe` hot path (`ArrayPool` / `Span` / lock-free `SPSC` queue, `GC Gen0/1/2 == 0` verified), `SILENT` buffer short-circuit, deterministic in-process `COM` auto-rebind, `Audiosrv` restart recovery, dynamic sample-rate switching (`44.1`/`48`/`96 kHz`), `CurrentPadding` windowing, `> 8 ch` spatial audio mapping, `SetDuckingPreference` loopback protection, bounded master-volume normalization (`<= +24 dB`), `NaN`/`Infinity` sanitization, zero-alloc resampling, `PowerModeChanged` handling, secondary game-audio device selection, `DATA_DISCONTINUITY` filter reset, and `100`-cycle handle/COM leak verification (`106`–`107`, `112`–`113`, `115`–`118`, `120`–`121`, `123`, `125`–`130`, `132`–`135`).
  - Dual-band IIR crossover, `RMS²` VCM thermal protection, pre-computed biquad chassis EQ, `0–150 ms` static acoustic delay line (`BoundedLatencyRingBuffer`), clickless `5–10 ms` fade-in/out ramps, live slider coefficient interpolation, `HapticsLinkStateGuard` & `TransportDynamicsAdapter`, `10–20 Hz` RMS/Peak/Limiter metering, and strict preset DSP bounds clamping (`137`, `140`, `144`, `146`–`151`, `154`–`157`, `159`–`160`).
- **Companion, Catalog Security & Release (`Companion-Catalog-Guard`)**
  - `IPC` schema/header/size framing (`ipc-frame-guard`), silent bounded malformed-frame rejection, broken-pipe cleanup (`ipc-channel-lifecycle`), exponential reconnect, calibrated heartbeat, per-role/target `Mutex` (`HelperSingleInstanceGuard`), atomic writes + `.lkg` backup/fallback, and `BridgeSnapshot.diagnostics.ipcHealth` (`027`–`035`, `038`).
  - Multi-launcher game resolution (`Steam`, `Epic`, `Battle.net`, `EA App`, `Riot`, `HoYoverse`, `GOG`), foreground Alt-Tab hysteresis (`foreground-game-arbitrator`), process-exit reset (`tracked-game-exit-guard`), `powerMonitor` adaptive polling, and match-rule logging (`162`, `164`–`165`, `167`, `170`).
  - `Ed25519` + `SHA-256` catalog manifest verification, atomic `.lkg` catalog rollback, active-profile session pinning during catalog updates, `< 30 ms` `Map` catalog indexing, `watchdog_rollback` protocol negotiation, and guided Bluetooth re-pairing UI (`171`–`173`, `175`, `179`–`180`).
  - Configurable global shortcuts with fullscreen/conflict handling (`global-shortcuts`), non-intrusive OSD/tray feedback (`osd-feedback`), RP2350 hardware health panel (`hardware-health-model`), anonymized `.zip` diagnostic bundle (`diagnostic-bundle`, `diagnostic-anonymizer`), `session-end` clean shutdown without `mainWindow` (`session-end-coordinator`), startup `.tmp` cleanup (`startup-temp-cleanup`), CI binary budget gate (`193`), and automated `SHA256SUMS.txt` release verification (`194`).

### [1.1.0] - 2026-12-01

#### Added
- **Architecture & Single Sources of Truth**
  - `AppPathsProvider`: Portable Mode (`./data` / `portable.flag`) vs `%AppData%`, `.zip` temp-launch detection, and path redaction.
  - `AppStateStore`, `ProfileSelectionCoordinator`, `ConnectionStateService`, `LedPolicyController` (`Reset > Low Battery > Active Mode > Profile` bounded by OLED ceiling & `30–50 ms` HID smoothing), and dual battery threshold policy (`< 5%` hardware safety vs opt-in ergonomic reduction).
- **RP2350 Firmware & Controller Shortcuts**
  - `175 ms` hardware haptics safety watchdog (`HapticsWatchdog`), USB audio ring-buffer clock-drift servo (`ClockDriftServo`), `2.5 s` Flash write debouncer (`FlashWriteDebouncer`), and full mechanical reset payload (`controller_output_policy_render_full_reset_payload`).
  - **Hardware profile shortcut (`PS + Touchpad`, `2.5 s`)**: Switch between Profile 1 (Windows PC) and Profile 2 (Steam Deck Dock) with 3-flash LED confirmation and brief rumble, alongside `BOOTSEL` double-click.
  - **On-the-fly volume / haptics (`Mute + D-Pad Up / Down`)**: Stepwise speaker gain (`±10%`) or haptic gain (`±20%` in Quiet Mode / Profile 2), deferring single `Mute` click to release.
  - **Opt-in hardware backup mouse**: Pure HID pointer (`PS + R3` or `Mute + R3` `2 s` hold, `OFF` by default, zero macros).
- **`AudioHelper` (.NET 9.0) & Diagnostics**
  - `5.1/7.1 + LFE` downmix, `44.1–384 kHz` sample rate support, `27.5 Hz` subsonic HPF, soft-knee limiter, and bounded `25 ms` drop-oldest ring buffer.
  - `WasapiResilienceGuard` (`Exclusive Mode` recovery & display audio protection), passive `PROCESS_QUERY_LIMITED_INFORMATION` foreground detector, and `512 KB / 500-line` anonymized rotating logger.
- **Companion UX, Profiles & Integrity**
  - Redesigned `StatusPillsBanner` with 3 clickable status pills & temporary Quiet Mode toggle, plus enhanced System Tray tooltip and quick toggles (`CommandSetQuietMode` / `CommandSetHardwareProfile`).
  - Quick game profile filters (`All`, `Installed`, `DualSense Native`, `Genre Calibrated`, `Customized`), catalog restore preserving linked executable/App ID/banner, and live trigger/haptics tester.
  - `75% ↔ 80%` UI battery hysteresis, sanitized JSON import/export with schema clamping & anonymized clipboard summary, `BackupManager` (`>= 5 MB` free space, pre-restore rollback, 3-backup rotation), `AsyncMutex`, atomic writes, and `.corrupt` quarantine.
  - Opt-in GitHub Release checker (`5 s` timeout, `SHA-256`, strictly offline-safe), `3`-attempt UF2 write retries on `RPI-RP2`, emulator ROM title priority (`RetroArch`, `PCSX2`, `Dolphin`, `DuckStation`, `PPSSPP`), streaming prefix cleanup (`Moonlight`, `Parsec`, `Steam Link`), `ApplicationFrameHost.exe` handling, GPU overlay filtering, `FocusRetentionTracker`, Unicode/Roman numeral search normalization, and off-screen window bounds clamping.

#### Changed
- **Audio-Aware Bluetooth Idle Sleep**: Resets the idle timer while an active audio/haptics stream (`audio_recent()`) is running so the DualSense only disconnects when both controls and audio are idle.

### [1.0.0] - 2026-11-30

#### Added
- **RP2350 Hardware Bridge (Pico 2 W & Waveshare RP2350B-Plus-W)**: Wireless Bluetooth L2CAP pairing for Sony DualSense and DualSense Edge controllers, enumerating over USB as a native wired DualSense with 48 kHz 4-channel USB audio, controller speaker, audio-driven HD haptics, and native adaptive triggers without third-party virtual kernel drivers.
- **Standalone Dual On-Flash Profiles**: Store two hardware profiles directly in RP2350 flash memory with instant switching via `BOOTSEL` double-click for driverless Plug & Play on Steam Deck (SteamOS) and Linux.
- **2,064-Title Calibrated Preset Catalog**: Built-in catalog combining **125 native DualSense** profiles and **1,939 genre-calibrated** profiles for the Windows Companion (`DS5 Bridge.exe` + `AudioHelper` WASAPI).
- **Offline-First Remote Updater & Profile Protection**: Remote catalog and firmware updates with **SHA-256** integrity verification, `userCustomized` tracking to preserve user-edited profiles, automatic profile upgrades during catalog sync, and silent generic fallback on uncatalogued games.
- **Bilingual Documentation & CI Automation**: Added bilingual EN/FR [FAQ.md](./FAQ.md) and weekly Steam & PCGamingWiki preset synchronization workflow (`.github/workflows/update-game-presets.yml`).

#### Changed
- **Documentation & Versioning**: Overhauled [README.md](./README.md) with architecture diagram, feature guide, and upstream comparison table; aligned firmware and Companion versions to `1.0.0` (`firmware-version.txt`) along with release and CI workflows.

#### Security & Privacy
- **Privacy & Pre-Commit Hardening**: Hardened `.gitignore` and added pre-commit validation and privacy checks (no personal data, secrets, or local paths) in [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## Français

### [1.3.2] - 2026-12-26

#### Ajouté
- **Télémétrie radio de déconnexion & reconnexion** : exposition de `bt_last_disconnect_reason()`, `bt_range_loss_events()` et `bt_fast_reconnect_completions()` dans `src/bt.h` / `src/bt.cpp`, encodage rétrocompatible dans les octets libres `47..55` de `REPORT_ID.RADIO_TELEMETRY` (`0x14`) sans casser le protocole `1.25`, polling toutes les `2 s` dans `BridgeService`, et affichage localisé **Télémétrie radio** dans **Système** → **Diagnostic**.
- **Profils de jeux & calibration** : ajout des badges de source (`ROM auto`, `Recomp auto`, `Manuel`, `Personnalisés`), exposition du switch et du badge **Mode compétitif Fast-Path**, ajout du filtre optionnel `targetControllerType` (`Toutes` / `DualSense` / `DualSense Edge`), et affichage de la dérive radiale en direct avec bouton **Appliquer la suggestion** dans `StickDeadzonesPage`.
- **Ergonomie Companion & raccourcis rapides** : ajout du raccourci localisé **Mode Bureau / Mode Jeu** dans le menu tray (`quiet` ↔ `balanced`), ajout du sélecteur **Profil matériel** (**PC Windows** / **Dock Steam Deck**) dans `SystemPage` (`bridge:setHardwareProfile`), estimation indicative de l’autonomie batterie et ton dynamique dans `OverviewPage`, et bannière d’onboarding **Companion Lite** (`libusb` / règles `udev` Linux) avec bouton **Copy** sur `DevicesPage`.

#### Modifié
- **Modularisation & nettoyage du code** : extraction de 11 modules purs et testés hors de `bridge-service.ts` (`-932` lignes nettes : erreurs de transport, encodeurs protocole, normaliseurs de config, touches virtuelles, formateurs debug/trace, helpers persona, presets, versions firmware, factory diagnostics, événements raccourcis et nettoyage Windows).
- **Bundle, polices & dépendances** : remplacement de l’unique icône `lucide-react` (`Radar`) par `IconRadar` (`@tabler/icons-react`) et désinstallation de `lucide-react` (`-2 218` modules Vite), déplacement de `@fontsource/montserrat` dans `devDependencies`, suppression des subsets `Inter` inutilisés et des `.woff` redondants (`fonts.css`, `-195,8 Ko`), découpage du catalogue en chunk dédié `game-presets-catalog` (`GameProfilesPage` : `896,45 Ko → 24,06 Ko`), et suppression des SVG Kitsune orphelins ainsi que des règles/tokens CSS morts `.kitsune-promotion-*` (`-279` lignes).
- **CI & packaging Companion Lite** : ajout de `node node_modules/electron/install.js` et de `electronLanguages` dans `companion-lite-release.yml` / `electron-builder.lite.json`, isolation des `extraResources` Windows sous `build.win`, et `artifactName` dédié `mac`/`linux` dans `companion/package.json`.

#### Corrigé
- **Reconnexion rapide firmware après perte de portée** : réinitialisation de `bt_reconnect_backoff` sur `ImmediateBridgeOnlyAndFastReconnect` dans `src/bt.cpp` pour éviter qu’un backoff résiduel (jusqu’à `8 s`) ne retarde la reconnexion immédiate de la DualSense (`0x08` / `0x22`).
- **Durcissement Companion Lite** : reconnaissance des erreurs `libusb` dans `isBridgeTransportError()`, garde `process.platform === 'win32'` dans `audio-helper.ts`, message d’erreur `libusb` explicite, exposition de `hostPlatform` dans `BridgeSnapshot` pour masquer la réparation d’urgence Windows et couper le polling audio-haptique WASAPI hors Windows, et `sandbox: true` explicite sur `sessionEndReceiverWindow`.
- **Mise en page onglet Système (FR)** : élargissement de la colonne droite de `.system-heading` (évite la troncature `Personn...`), espacement `.system-profile-summary` (`10px → 24px`), élargissement des labels *Diagnostic* (`74px → 112px`), alignement à `320px` des contrôles `.device-control-row` avec grille 2 colonnes sur `.dual-selector`, correction de `.device-list` (`repeat(5, ...)`), et localisation de **Télémétrie radio**.
- **Changelog & tests** : liens de comparaison `CHANGELOG.md` corrigés (`v1.2.1`–`v1.3.1`) et libellés FR alignés, `ipc-contract.test.ts` pointé vers `bridge-virtual-keys.ts`, et mises à jour asynchrones enveloppées dans `act()` dans `SettingsPage.rendered.test.tsx` / `WakeOnLanSettings.rendered.test.tsx`.

### [1.3.1] - 2026-12-26

#### Ajouté
- **DSP audio RP2350** : ajout d'un filtre passe-haut Butterworth 100 Hz sans allocation (`src/mic_dsp.h`) pour le micro DualSense (coupe les bruits de manipulation et vibrations de gâchettes sans muter la voix) et d'un léger boost de présence `+2,5 dB @ 2,5 kHz` (`Q = 1,8`) dans `SpeakerDsp` (`src/speaker_dsp.h`).
- **Notifications Windows de charge & multilingues** : ajout des notifications sur transition de `rawPowerState` (en charge, charge terminée, débranchée) dans `bridge-service.ts`, activation par défaut de `notifyControllerConnection`, et centralisation des traductions dans les 9 langues pour les toasts Windows, le menu tray et les infobulles (`main-locale.ts`).
- **Nouvelle identité visuelle** : remplacement du logo violet générique par une silhouette DualSense minimaliste avec arcs sans fil (`assets/controllers/ds5-bridge_*.{png,ico}`, `.ico` multi-tailles `16→256`).

#### Modifié
- **Allègement & mises à jour des dépendances** : fusion de `npm-minor-and-patch` (Electron 42.11.16, electron-builder 26.18.1), `Concentus 2.2.3` (migré vers `OpusCodecFactory` + `Span<>`), `NAudio 2.4.0` (constructeur `BufferedWaveProvider` adapté), `HidSharp 2.6.4`, réduction de `locales/` Chromium (`47,2 Mo → 5,8 Mo`), et publication mono-fichier compressée d'`AudioHelper` (`140,3 Mo → 54,9 Mo`).
- **Configuration de build** : passage de `signAndEditExecutable: false` à `signExecutable: false` pour conserver l'icône et les métadonnées dans `DS5 Bridge.exe`, et alignement de `allowScripts` sur `electron@42.11.16`.

#### Corrigé
- **Durcissement firmware** : ajout de `push_overwrite_if()` dans `ExactAudioQueue` pour fermer la fenêtre TOCTOU sur `mic_stream_generation`, vérification des retours `opus_encoder_ctl()` et de la borne haute `encoded_bytes`, ajout de `[[maybe_unused]]` sur `sanitizedHostOutput`, et ajout du test unitaire compilé `exact_audio_queue_test.cpp`.
- **Notification de déconnexion en veille** : appel de `noteControllerUnavailableForToasts()` dans `publishError()` sur erreur de transport afin d'émettre immédiatement la notification lors de la mise en repos.
- **MP3 de test en mono-fichier** : ajout de `<ExcludeFromSingleFile>true</ExcludeFromSingleFile>` pour `test-speaker-tone-silence-tail.mp3` dans `AudioHelper.csproj`.
- **Réactivité du combo bootloader** : passage de `CONFIRMATION_POLL_MS` de `200 ms` (5 Hz) à `50 ms` (20 Hz).
- **Badge d'erreur du test audio** : suppression du préfixe IPC brut Electron, correction du ton en `bad` en cas d'erreur, et troncature propre des messages longs.
- **Isolation des tests** : nettoyage de `services` et `tempDirs` dans le `afterEach` de `bridge-service.test.ts`.
- **CI de release** : passage de `ds5-bridge_app-icon-tile.png` en `512×512` pour le `.dmg` macOS et installation explicite du runtime Electron (`node node_modules/electron/install.js`) dans `.github/workflows/release.yml`.

### [1.3.0] - 2026-12-25

#### Ajouté
- **Socle Companion Lite (macOS / Linux / SteamOS)**
  - Extraction de l'interface commune `CompanionTransport` (`companion/src/main/companion-transport.ts`) afin de découpler `BridgeService` de `WinUsbCompanionTransport`.
  - Détection multiplateforme des lecteurs BOOTSEL UF2 (`defaultDriveRoots()` dans `pico-firmware-updater.ts`) pour **macOS** (`/Volumes/{RPI-RP2,RP2350}`) et **Linux / SteamOS** (`/run/media/$USER/...`, `/media/$USER/...`, `/media/...`, `/mnt/...`), avec tests unitaires.
  - Ajout du backend `libusb` (`LibUsbBridgeCensus` et `LibUsbCompanionTransport` dans `libusb-companion-transport.ts`) reproduisant à l'identique les transferts contrôle/bulk de `WinUsbBridgeTransport.cs` (`0xC1`/`0x31`, `0x41`/`0x32`, Bulk OUT 64 o) avec chargement différé (`require('usb')`) et tests unitaires.
  - Ajout des règles udev Linux/SteamOS sans `sudo` (`tools/linux/99-ds5-bridge.rules`), du script `build:lite`, des cibles `electron-builder` `mac` (`dmg`) / `linux` (`AppImage`) dans `companion/package.json` et de la documentation d'architecture (`docs/companion-lite-macos-linux.md`).
- **Émulateurs, RecompLauncher & Auto-profils / Bannières opt-in**
  - Filtrage de `RecompLauncher` (`recomplauncher.exe`) comme launcher dans `launcher-game-resolver.ts`.
  - Ajout de la détection du titre de ROM pour `RPCS3`, `Cemu`, `Xenia`, `shadPS4`, `Ryujinx`, `Azahar`, `Lime3DS`, `Citra`, `Flycast`, `Vita3K`, `melonDS`, `mGBA`, `ares` et `xemu` dans `game-detection-rules.ts`.
  - Ajout de `autoCreateEmulatorProfiles` (opt-in, `false` par défaut), `sourceKind` (`catalog` / `auto-rom` / `auto-recomp` / `manual`), `sourceFilePath`, la protection de `reconcileAutoDetectedProfiles()` lors d'`Update Game Presets Catalog`, `auto-profile-factory.ts` (avec `pruneMissingAutoCreatedProfiles()`), et `game-artwork-resolver.ts` strictement offline-first (cache local, `Libretro Thumbnails` opt-in, `SteamGridDB` opt-in avec clé API Bearer).
  - Câblage IPC `bridge:setAutoCreateEmulatorProfiles` et `bridge:resolveGameArtwork` dans `main.ts`, `preload.ts` et `bridge-service.ts`, et documentation dans `docs/auto-profiles-and-artwork.md`.
- **Documentation multiplateforme** : mise à jour de `README.md` (EN/FR) et `FAQ.md` (EN/FR) avec le badge **Platforms**, la note autonome, le **Démarrage rapide** par plateforme, le tableau comparatif (**Companion Windows** vs **Companion Lite** vs **Android**) et les guides complets pas à pas pour **Windows**, **Linux / SteamOS**, **macOS** et **Android (USB-C OTG)**.

#### Modifié
- **Optimisations des chemins chauds du firmware RP2350**
  - Passage de `ExactAudioQueue::count_` en `std::atomic<uint16_t>` lock-free (`is_always_lock_free` vérifié à la compilation) pour supprimer la contention de spinlock au repos sur Core 1, et ajout de `push_overwrite()` atomique sur les 5 points d'insertion audio/micro de `src/audio.cpp` (avec vérification de `generation` déplacée avant l'écriture sur `mic_decode_fifo`).
  - Encodage Opus haut-parleur directement dans `static speaker_opus_element opus_element.data` (suppression du buffer intermédiaire `encoded[200]` et de sa copie).
  - Déduplication des sanitisations `lightbar`, `speaker_amp` et `mic` dans `controller_output_submit_usb_payload()` (`src/main.cpp`), supprimant la copie `companionOutput` et 6 appels redondants (`-176 o` flash, `-172 o` RAM statique, `+188 o` de marge heap après démarrage).
  - Commentaire explicite documentant pourquoi `arm_core0_sram_data_xn()` reste volontairement désactivé (souci d'appairage manette).
  - Mise à jour de l'assertion de capacité dans `usb_descriptor_migration_test.cpp` pour refléter le `count_` atomique d'`ExactAudioQueue`.

#### Corrigé
- **Localisation française des notifications Windows** : ajout de `localizeToastBody()` dans `companion/src/main/main.ts` (selon le même modèle que `trayLocaleLabels()`) afin que les toasts Windows suivent la langue `fr` / `system` sans casser les tests unitaires anglais.

### [1.2.4] - 2026-12-07

#### Corrigé
- **Vérificateur de release & Reconnexion post-flash** : analyse indépendante de la version firmware depuis le nom du fichier `.uf2` dans `github-release-checker.ts` / `pico-one-click-update.ts` (évitant les faux échecs/rollbacks lors d'une release Compagnon), sérialisation de `waitForPostFlashReconnect` avec `pollInFlight` / `ensureTransportOpened`, rafraîchissement census immédiat, contournement de `pollPausedUntil` et délai étendu à `40 s`.
- **Fiabilité Electron Main & `AudioHelper` (.NET)** : ajout des listeners `'error'` sur `stdin`/`stdout`/`stderr` et le worker HID, validation stricte des entrées IPC dans `main.ts`, lancement asynchrone de l'enregistrement registre au démarrage, suppression des `TryTake` côté producteur sur `LockFreeSpscQueue`, correction mise en veille/reprise (`SuspendWasapiSessions`, `micCapture.RecordingStopped`), correction de l'ordre de destruction `Dispose()`, synchronisation atomique DSP et nettoyage `try/catch` dans `WinUsbPcmTransport`.
- **Firmware RP2350 & CI** : passage en `std::atomic` des compteurs micro Core 1 → Core 0, mutualisation du buffer statique haut-parleur Core 0, suppression du double envoi dans `bt_set_player_led_enabled`, application de la limite de courant LED sur `send_lightbar_color_report`, et vérification CI `-DENABLE_COMPANION=OFF` dans `.github/workflows/build.yml`.
- **UI/UX, Accessibilité & Mise en page FR** : style complet pour `.devices-guided-repairing`, correction du chevauchement des libellés sliders sur `Vue d’ensemble` et de l'ellipsis des pastilles d'état, suppression du `nowrap` sur les descriptions Audio, ajout global `:focus-visible` et `prefers-reduced-motion`, labels ARIA complets et fermeture `Échap`/clic extérieur des menus et modales, bouton `Fermer` sur le tutoriel initial, état débranché clair (`Aucun adaptateur détecté` + `Monter` désactivé) et chargement parallèle des bannières de jeux.

### [1.2.3] - 2026-12-07

#### Corrigé
- **Pastilles d’état, Mode Silencieux & Traductions** : câblage de `bridge:setQuietMode` et `diagnostics.wasapiExclusivePaused` dans `StatusPillsBanner`, correction du bouton Mode Silencieux lorsque le mode silencieux firmware est actif, et traduction complète des pastilles dans les 9 langues supportées.
- **Détection avant-plan & préservation des profils manuels** : remplacement du lancement répété de `tasklist.exe` par l’inspection passive `PROCESS_QUERY_LIMITED_INFORMATION` dans `AudioHelper` (`BridgeCensus` + `ForegroundGameDetector`), câblage de `ForegroundGameArbitrator` (hystérésis Alt-Tab) et `resolveForegroundGameTarget`, préservation des profils appliqués manuellement face à l’auto-détection, et réinitialisation de `competitiveFastPathActive` à la fermeture d’un jeu compétitif.
- **Performance des profils de jeux & scanner** : mise en cache des bannières par `bannerPath` dans `GameProfilesPage` pour éviter les rechargements IPC à chaque snapshot, et sélection du meilleur exécutable principal par dossier lors du scan multi-disques hors catalogue (`compareNonCatalogExeCandidate`).
- **AudioHelper, mode portable & conformité AGPL-3.0** : prise en charge de `reason=exclusive-mode-not-allowed` dans `audio-helper.ts`, fermeture propre de `CompanionTransportServer` sur `close`, respect du mode portable pour `Compile Cache` dans `bootstrap.ts`, et mise à jour de `package-win.mjs` / `electron-builder-after-pack.cjs` pour pointer `SOURCE.txt` vers `Katkat95/DS5_Bridge` et inclure la licence `LICENSE` AGPL-3.0 dans le package portable.

### [1.2.2] - 2026-12-07

#### Corrigé
- **Confirmation de démarrage TBYB sur RP2350** : appel de `try_explicit_buy_if_tbyb()` dans `ab_auto_rollback_confirm_if_ready()` même lorsque `AbBootJournal` n'est pas en `TrialPending`, évitant que le watchdog du Bootrom RP2350 n'annule automatiquement les mises à jour UF2 BOOTSEL / 1-clic vers l'Emplacement A.

### [1.2.1] - 2026-12-07

#### Ajouté
- **Mise à jour firmware 1-clic et cible matérielle explicite**
  - Le protocole Companion `1.25` expose la cible matérielle compilée (`boardTarget` : `pico2w-4mb` vs `waveshare-16mb`) dans `build_status`, ainsi que le décodage de `activeSlot` (`A` / `B`) et de l'état A/B `rollbackState` dans `parseStatusReport` et `BridgeDiagnostics.activeSlot`.
  - La sélection d'asset dans `github-release-checker.ts` exige désormais un `boardTarget` explicite (`DS5-Bridge-Firmware-v*.uf2` vs `DS5-Bridge-Firmware-Waveshare-v*.uf2`) et vérifie les empreintes via `SHA256SUMS.txt`.
  - `flashVerifiedFirmwareUf2Bytes` impose le garde-fou anti-devinette (`boardTarget !== null`), la vérification stricte `SHA-256` et le contrôle du budget slot par carte (`2031616` o / `8323072` o) avant le passage en `BOOTSEL`.
  - Flux de mise à jour 1-clic opt-in (`bridge:checkFirmwareRelease`, `bridge:updatePicoFirmwareOneClick` dans `pico-one-click-update.ts`), suivi de reconnexion HID et détection de rollback post-flash (`waitForPostFlashReconnect`), et bouton `Vérifier et mettre à jour` avec repli manuel `Flasher` dans `SystemSettings.tsx`.
- **Profils de jeu et catalogue de préréglages**
  - Ajout d'un bouton de passage en 1 clic vers le mode DualSense natif dans les profils de jeu.
  - Promotion des préréglages DualSense calibrés via PCGamingWiki, signature Ed25519 du manifeste exporté et synchronisation de nouveaux profils de jeux.
  - Clarification et traduction des messages d'erreur lors de la mise à jour du catalogue de préréglages.
  - Documentation de la gestion hors dépôt, sauvegarde et rotation de la clé de signature Ed25519 du catalogue de préréglages (`PRESETS_SIGNING_PRIVATE_KEY_PEM`) dans `docs/development.md`.

#### Modifié
- Mise à jour des workflows GitHub Actions (`.github/workflows/update-game-presets.yml`, `.github/workflows/release.yml`) vers des versions compatibles Node.js 24 (`actions/checkout@v5`, `actions/setup-node@v5`, `carlosperate/arm-none-eabi-gcc-action@v1`).

#### Corrigé
- **Compatibilité de montage du chargeur d'amorçage** : autorisation des versions de protocole `1.24` et antérieures dans `parseDeviceIdentityReport` (`allowOlderMinor`) afin de permettre `Monter` et la mise à jour vers `1.25`.
- **Portabilité build et CI** : utilisation de `path.win32` pour les chemins Windows sur runners POSIX et prise en charge des imports TypeScript relatifs dans `export-presets-release.mjs`.

### [1.2.0] - 2026-12-06

#### Ajouté
- **Silicium RP2350, Flash A/B & Anti-Brick (`FW-Silicon-AntiBrick`)**
  - Partitionnement Flash QSPI symétrique 4 Mo (et profil 16 Mo) aligné sur 64 Ko, remappage matériel XIP QMI ATRAN (`flash_slot_remap`) et verrouillage en écriture du stage-2 / table de partitions (`001`–`003`).
  - Journal dual-secteur (2 × 4 Ko) CRC-32 atomique (`ab_boot_journal`), *watchdog auto-rollback* matériel (`ab_auto_rollback`) sur initialisation locale `CYW43439` + USB/HID et exposition `FirmwareIdentityAbi` (`active_slot`, `rollback_flags`, `boot_attempts`) (`004`–`006`).
  - Validation pré-flash *Family ID* / UF2 / taille / `SHA-256` (`preflash_image_validator`, `slot_image_verifier`), séquence de *quiesce* Core 1 / DMA / radio (`reboot_quiesce`) et gate budgétaire Flash post-build (`verify_flash_slot_budget.cmake`, marge minimale 256 Kio) (`007`–`010`).
  - Barrière linker vers partition NVS isolée en fin de Flash avec garde de bornes (`flash_bounds_guard`) et *wear-leveling* CRC-32 (`nvs_wear_ring`), gardes de pile Cortex-M33 `MPU` / `MSPLIM` (`stack_guard_m33`), `MPU XN` sur SRAM purement données (`mpu_xn_policy`), bloc `no-init` CRC-32 des fautes (`fault_crumb_noinit`), verrouillage tas post-init (`runtime_heap_lock`) et purge volatile des clés au sommeil/reset (`volatile_purge`) (`011`–`018`, `039`).
  - Alignement `alignas(4)` DMA/PIO (`dma_pio_bounds`), descripteurs `SCRATCH_X` (`intercore_scratch_descriptors`), files `SPSC` *lock-free* (`spsc_lockfree_ring`), asservissement logiciel `USB SOF` (`usb_sof_discipline`), réduction thermique `hardware_adc` (`thermal_guard`), délestage sous-tension `POWMAN BOD` (`brownout_guard`) et contrôle automatisé de dérive mémoire statique (`verify_static_memory_drift.cmake`) (`019`–`023`, `025`–`026`, `040`).
  - Mode compétitif `Zero-DSP / Direct-Register Fast-Path` (`096`–`100`, `102`, `104`–`105`) court-circuitant les traitements secondaires et animations LED avec télémétrie de budget trame `time_us_32` (`hid_frame_budget`).
- **Radio, HID/L2CAP & Sorties Manette (`Radio-HID-Transport`)**
  - Validation stricte `Report ID` / longueur HID (`hid_report_validator`), récupération `STALL`/`Babble` USB (`usb_endpoint_recovery`), purge sur déconnexion/ré-énumération (`usb_disconnect_purge`), réveil `USB Resume`, vieillissement sur *polling stall*, isolation des transferts de contrôle (`usb_control_report_isolation`) et cohérence descripteurs `S3` / `Modern Standby` (`043`–`045`, `047`–`050`).
  - Ré-appairage assisté sur purge de clé obsolète (`bt_link_key_purge`), filtrage `OUI` Sony + EIR/HID (`bt_inquiry_filter`), seuil `RSSI` d'appairage, surveillance `AFH` basse fréquence (`bt_afh_monitor`), adaptation dynamique de cadence (`bt_output_cadence`), surveillance `L2CAP` bloqué (`bt_l2cap_watchdog`), validation `78 o` + `CRC-32` `0x31`, suivi des crédits `ACL` (`bt_acl_credits`), reconnexion après perte de portée & *backoff* (`bt_range_reconnect`, `bt_reconnect_backoff`), filtrage `BtInputSequenceFilter` et `bt_radio_telemetry` (`052`–`058`, `060`, `062`–`065`).
  - Arbitrage de bascule filaire directe PC (`wired-handoff-arbiter`, `067`), hystérésis batterie DualSense (`dualsense_battery_status`), isolation de session multi-profils (`profile_session_isolation`), horodatage gigue `RX→USB` (`rx_usb_jitter_tracker`), calibration par quadrant/zones mortes (`077`), `micro_drift_guard` désactivable (`078`), anti-rebond asymétrique sub-ms (`079`), filtrage `IMU` & calibration biais au repos (`082`–`083`), bornes *hair-trigger* (`084`) et tables NVS CRC-32 (`calibration_nvs_store`, `085`).
  - Validation stricte gâchettes adaptatives (`adaptive_trigger_validator`), transitions douces `0x31` (`trigger_mode_transition`), limiteur courant LED selon batterie (`battery_led_indicator`), suppression d'envois redondants (`output_redundancy_filter`), priorité gâchettes sur congestion (`output_scheduler`), `CommandResetAdaptiveTriggers` en fin de jeu (`093`), hystérésis de consigne (`094`) et lecture non bloquante d'état mécanique gâchettes (`trigger_mechanical_telemetry`, `095`).
- **Audio Temps Réel, WASAPI & DSP VCM (`Audio-DSP-VCM`)**
  - Chemin chaud `AudioHelper.exe` zéro-allocation (`ArrayPool` / `Span` / file `SPSC` *lock-free*, zéro collecte `GC Gen0/1/2` vérifiée), court-circuit `SILENT`, *auto-rebind* `COM` déterministe in-process, reprise `Audiosrv`, bascule dynamique `44,1`/`48`/`96 kHz`, fenêtre `CurrentPadding`, support spatialisation `> 8` canaux, protection `SetDuckingPreference`, normalisation volume maître bornée (`<= +24 dB`), assainissement `NaN`/`Infinity`, rééchantillonnage zéro-alloc, gestion `PowerModeChanged`, périphérique jeu secondaire, reset filtres sur `DATA_DISCONTINUITY` et vérification `100` cycles sans fuite handle/COM (`106`–`107`, `112`–`113`, `115`–`118`, `120`–`121`, `123`, `125`–`130`, `132`–`135`).
  - *Crossover* dual-band IIR, protection thermique `RMS²` des bobines VCM, égalisation biquad châssis pré-calculée, ligne à retard acoustique statique `0–150 ms` (`BoundedLatencyRingBuffer`), rampes sans clic `5–10 ms`, interpolation douce des curseurs, `HapticsLinkStateGuard` & `TransportDynamicsAdapter`, métriques RMS/Peak/Limiter `10–20 Hz` et bornage strict des paramètres DSP issus de presets (`137`, `140`, `144`, `146`–`151`, `154`–`157`, `159`–`160`).
- **Companion, Sécurité Catalogue & Release (`Companion-Catalog-Guard`)**
  - Cadrage `IPC` schéma/en-tête/taille (`ipc-frame-guard`), rejet borné des trames invalides, purge sur rupture de tube (`ipc-channel-lifecycle`), reconnexion exponentielle, *heartbeat* calibré, `Mutex` scopé par rôle/cible (`HelperSingleInstanceGuard`), écritures atomiques + sauvegarde `.lkg` et compteurs `BridgeSnapshot.diagnostics.ipcHealth` (`027`–`035`, `038`).
  - Résolution multi-launchers (`Steam`, `Epic`, `Battle.net`, `EA App`, `Riot`, `HoYoverse`, `GOG`), hystérésis Alt-Tab (`foreground-game-arbitrator`), reset à la fermeture du jeu (`tracked-game-exit-guard`), scrutation adaptative `powerMonitor` et journalisation de la règle de correspondance (`162`, `164`–`165`, `167`, `170`).
  - Vérification cryptographique `Ed25519` + `SHA-256` du manifeste catalogue, *rollback* atomique `.lkg`, *pinning* du profil actif en session lors des mises à jour à chaud, indexation `Map` `< 30 ms`, négociation de compatibilité post-`watchdog_rollback` et assistant de ré-appairage Bluetooth (`171`–`173`, `175`, `179`–`180`).
  - Raccourcis globaux configurables avec gestion plein écran/conflits (`global-shortcuts`), retour visuel OSD/tray non intrusif (`osd-feedback`), panneau santé matérielle RP2350 (`hardware-health-model`), export diagnostic `.zip` anonymisé (`diagnostic-bundle`, `diagnostic-anonymizer`), arrêt propre Windows `session-end` sans `mainWindow` (`session-end-coordinator`), nettoyage `.tmp` au démarrage (`startup-temp-cleanup`), gate CI budgets binaires (`193`) et vérification `SHA256SUMS.txt` (`194`).

### [1.1.0] - 2026-12-01

#### Ajouté
- **Architecture & Sources de vérité uniques**
  - `AppPathsProvider` : Mode Portable (`./data` / `portable.flag`) vs `%AppData%`, détection de lancement depuis un `.zip` non extrait et assainissement des chemins.
  - `AppStateStore`, `ProfileSelectionCoordinator`, `ConnectionStateService`, `LedPolicyController` (priorité `Reset > Batterie faible > Mode actif > Profil` bornée par plafond OLED & lissage HID `30–50 ms`) et double seuil batterie (`< 5 %` sécurité matérielle vs réduction ergonomique opt-in).
- **Firmware RP2350 & Raccourcis manette**
  - Watchdog haptique matériel `175 ms` (`HapticsWatchdog`), asservissement doux *ring-buffer* audio USB (`ClockDriftServo`), debounce écritures Flash `2,5 s` (`FlashWriteDebouncer`) et trame complète de remise à zéro mécanique (`controller_output_policy_render_full_reset_payload`).
  - **Bascule de profil matériel (`PS + Pavé tactile`, `2,5 s`)** : passe du Profil 1 (PC Windows) au Profil 2 (Steam Deck Dock) depuis la manette avec 3 flashs LED et brève impulsion rumble, en complément du double-clic `BOOTSEL`.
  - **Réglage volume / haptique à la volée (`Mute + D-Pad Haut / Bas`)** : ajuste par paliers le gain haut-parleur (`±10 %`) ou haptique (`±20 %` en Mode Silencieux / Profil 2), avec report du clic simple `Mute` au relâchement.
  - **Souris de secours matérielle opt-in** : contrôleur HID matériel pur (`PS + R3` ou `Mute + R3` `2 s`, `OFF` par défaut, zéro macro).
- **`AudioHelper` (.NET 9.0) & Diagnostic**
  - Downmix `5.1/7.1 + LFE`, support `44,1–384 kHz`, filtre subsonique `27,5 Hz`, limiteur *Soft-Knee* et tampon borné `25 ms` (*drop-oldest*).
  - `WasapiResilienceGuard` (reprise `Exclusive Mode` & protection sorties HDMI/DP), détecteur passif `PROCESS_QUERY_LIMITED_INFORMATION` et journal rotatif anonymisé `512 Ko / 500 lignes`.
- **Interface Companion, Profils & Intégrité**
  - Refonte de `StatusPillsBanner` avec 3 pastilles cliquables et bascule Mode Silencieux temporaire ; menu System Tray enrichi (`CommandSetQuietMode` / `CommandSetHardwareProfile`).
  - Filtres rapides (`Tous`, `Installés`, `DualSense natif`, `Calibré par genre`, `Personnalisés`), restauration catalogue conservant exécutable/App ID/bannière, et testeur gâchettes/haptique en direct.
  - Lissage batterie UI (`75 % ↔ 80 %`), import/export JSON assaini avec bornage de schéma & résumé anonymisé presse-papiers, `BackupManager` (espace libre `>= 5 Mo`, point de repli pré-restauration, rotation `3` backups max), `AsyncMutex`, écritures atomiques et quarantaine `.corrupt`.
  - Vérificateur GitHub Releases opt-in (`5 s`, `SHA-256`, hors-ligne strict), `3` tentatives d'écriture UF2 sur `RPI-RP2`, priorité titre ROM émulateurs (`RetroArch`, `PCSX2`, `Dolphin`, `DuckStation`, `PPSSPP`), nettoyage streaming (`Moonlight`, `Parsec`, `Steam Link`), gestion `ApplicationFrameHost.exe`, filtrage overlays GPU, `FocusRetentionTracker`, recherche tolérante Unicode/chiffres romains et correction coordonnées fenêtre hors-écran.

#### Modifié
- **Mise en veille Bluetooth sensible à l'audio actif** : réinitialisation du compteur d'inactivité tant qu'un flux audio/haptique actif (`audio_recent()`) est en cours afin de ne déconnecter la DualSense que lorsque contrôles et audio sont inactifs.

### [1.0.0] - 2026-11-30

#### Ajouté
- **Pont matériel RP2350 (Pico 2 W & Waveshare RP2350B-Plus-W)** : appairage Bluetooth L2CAP sans fil pour manettes Sony DualSense et DualSense Edge, énumérées en USB comme une DualSense filaire native avec audio USB 48 kHz 4 canaux, haut-parleur manette, haptique HD pilotée par l'audio et gâchettes adaptatives natives sans aucun pilote noyau virtuel tiers.
- **Double profil matériel en flash (autonome)** : stockage de deux profils directement dans la mémoire flash du RP2350 avec bascule instantanée par double-clic sur `BOOTSEL` pour un fonctionnement Plug & Play sans logiciel hôte sur Steam Deck (SteamOS) et Linux.
- **Catalogue de 2 064 presets calibrés** : catalogue intégré réunissant **125 profils DualSense natifs** et **1 939 profils calibrés par genre** pour l'application Companion Windows (`DS5 Bridge.exe` + `AudioHelper` WASAPI).
- **Mise à jour distante offline-first & protection des profils** : mises à jour distantes du catalogue et du firmware avec vérification d'intégrité **SHA-256**, suivi `userCustomized` pour préserver les profils modifiés par l'utilisateur, mise à niveau automatique lors de la synchronisation du catalogue et mode silencieux générique par défaut sur les jeux non catalogués.
- **Documentation bilingue & automatisation CI** : ajout de la [FAQ.md](./FAQ.md) bilingue EN/FR et du workflow hebdomadaire de synchronisation Steam & PCGamingWiki (`.github/workflows/update-game-presets.yml`).

#### Modifié
- **Documentation & alignement de version** : refonte complète du [README.md](./README.md) avec schéma d'architecture, guide des fonctionnalités et tableau comparatif ; alignement des versions firmware et Companion sur `1.0.0` (`firmware-version.txt`) ainsi que des workflows de release et CI.

#### Sécurité & Confidentialité
- **Durcissement confidentialité & pré-commit** : renforcement du `.gitignore` et ajout des contrôles pré-commit de validation et de confidentialité (aucune donnée personnelle, secret ou chemin local) dans [CONTRIBUTING.md](./CONTRIBUTING.md).

---

[Unreleased]: https://github.com/Katkat95/DS5_Bridge/compare/v1.3.2...HEAD
[1.3.2]: https://github.com/Katkat95/DS5_Bridge/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/Katkat95/DS5_Bridge/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Katkat95/DS5_Bridge/compare/v1.2.4...v1.3.0
[1.2.4]: https://github.com/Katkat95/DS5_Bridge/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/Katkat95/DS5_Bridge/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/Katkat95/DS5_Bridge/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Katkat95/DS5_Bridge/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Katkat95/DS5_Bridge/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Katkat95/DS5_Bridge/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.0.0
