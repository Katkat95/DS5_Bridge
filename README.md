# DS5 Bridge

<p align="center">
  <img src="assets/controllers/ds5-bridge_mark.png" width="160" alt="DS5 Bridge">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg" alt="License: AGPL-3.0-only"></a>
  <img src="https://img.shields.io/badge/hardware-RP2350%20%7C%20Pico%202%20W%20%26%20Waveshare-287cff" alt="Hardware: RP2350 Pico 2 W and Waveshare">
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0ea5e9" alt="Platform: Windows 10/11 x64">
  <img src="https://img.shields.io/badge/game%20presets-2%2C050%20calibrated-7c3aed" alt="2,050 Calibrated Game Presets">
  <img src="https://img.shields.io/badge/polling-1000%20Hz%20wireless-10b981" alt="1000 Hz Wireless Polling">
</p>

<p align="center">
  <strong>Wireless DualSense &amp; DualSense Edge USB Bridge for Windows PCs on RP2350</strong><br>
  Full adaptive triggers, USB audio &amp; HD haptics passthrough, multi-persona emulation, automatic per-game profiles (2,050 titles), and offline-first remote preset updates — 100% free and open source.
</p>

---

**DS5 Bridge** lets you use a Sony **DualSense** or **DualSense Edge** controller wirelessly on Windows via a **Raspberry Pi Pico 2 W** or **Waveshare RP2350B-Plus-W**. The controller pairs to the RP2350 board over Bluetooth, and the board enumerates on your PC over USB as a native DualSense, DualSense Edge, DualShock 4, or Xbox 360 controller — complete with USB speaker/headset audio, microphone, HD haptics, and adaptive triggers.

## Why This Edition

| Feature | Upstream `SundayMoments/DS5_Bridge` | **`Katkat95/DS5_Bridge`** |
| :--- | :---: | :---: |
| **Per-Game Auto-Switching Profiles** | Optional external companion | **Built-in &amp; Free** (real-time process monitor + instant apply/restore) |
| **Calibrated Game Preset Catalog** | — | **2,050 unique PC games** (`O(1)` indexed) + **6 genre templates** |
| **DualSense Native vs. Genre Calibration** | Global controller settings | **Category A** (124 native DualSense) &amp; **Category B** (1,926 genre-calibrated) |
| **Steam &amp; Multi-Drive Library Scanner** | — | **Automatic `libraryfolders.vdf` &amp; multi-drive `.exe` scanner** with banner cache |
| **Remote Preset Catalog Updates** | — | **Offline-first updater** (`presets-manifest.json` + SHA-256 + atomic cache + hot-reload) |
| **User Override Protection** | — | **3-level hierarchical merge** (user profiles never overwritten) |
| **Host Persona Modes** | DualSense / Edge / DS4 / Xbox 360 | DualSense / Edge / DS4 / Xbox 360 *(auto-selected per game)* |
| **Audio Haptics &amp; Speaker DSP** | Included | Included + `speaker_dsp.h`, `FPSCR.FZ`, &amp; per-game `quietMode` |
| **Desktop Interface** | Multi-theme UI | **Unified Dark Theme** — clean, streamlined, distraction-free desktop utility |
| **Localization** | 9 languages | **9 languages** (`master.en.json` + `es-419`, `es-ES`, `fr`, `it`, `ko`, `pl`, `pt-BR`, `zh-Hans`) |
| **License** | `AGPL-3.0-only` | `AGPL-3.0-only` |

---

## Core Features &amp; Enhancements

### 1. Automatic Per-Game Profiles &amp; Calibrated Catalog (2,050 Titles)
The Companion app monitors running game processes in real time, switches controller settings automatically on launch, and restores your base configuration on exit. Every preset is classified into one of two tiers:

- **Category A — Native DualSense PC (`supportTier: 'native'`, 124 titles):**
  - *Configuration:* `hostPersonaMode: 'dualsense'`, `quietMode: false`, adaptive triggers `90–100%`, USB speaker/haptics `80–90%`, `1000 Hz` polling.
  - *Coverage:* PlayStation Studios PC ports (*Ghost of Tsushima DIRECTOR'S CUT*, *God of War Ragnarök*, *Marvel's Spider-Man Remastered / Miles Morales / 2*, *Horizon Zero Dawn Remastered / Forbidden West*, *The Last of Us Part I / II*, *Returnal*, *Ratchet &amp; Clank: Rift Apart*, *Death Stranding Director's Cut*, *Helldivers 2*, *Days Gone*, *Uncharted: Legacy of Thieves Collection*) and native third-party releases (*Cyberpunk 2077*, *Alan Wake 2*, *Final Fantasy VII Remake / Rebirth*, *Final Fantasy XVI*, *Silent Hill 2*, *Monster Hunter Wilds*, *Stellar Blade*, *Indiana Jones and the Great Circle*, *Subnautica*, *Stray*, *Genshin Impact*, *Zenless Zone Zero*).

- **Category B — Genre-Calibrated (`supportTier: 'calibrated'`, 1,926 titles):**
  - *Configuration:* `quietMode: true` (prevents idle speaker hiss on games without controller audio streams), `triggerEffectIntensityPercent: 0` (eliminates parasitic trigger resistance), `1000 Hz` polling, automatic `xbox` persona on Microsoft / Xbox Game Studios / Bethesda titles, and genre-tuned radial stick deadzones:

| Genre | Left Stick Deadzone | Right Stick Deadzone |
| :--- | :---: | :---: |
| **Competitive FPS / Tactical / Immersive Sims** | `2%` | `2%` |
| **Simracing / Arcade Racing / Sports** | `2%` | `3%` |
| **Metroidvania / Platformer / Action Roguelike** | `3%` | `4%` |
| **VS Fighting / Beat 'em up** | `3%` | `5%` |
| **Souls-like / Action-RPG / Action-Adventure / TPS** | `4%` | `4%` |
| **JRPG / Tactical RPG / Turn-Based** | `6%` | `6%` |

- **6 Generic Genre Templates (`GAME_PROFILE_TEMPLATES`):** *Native DualSense (Triggers + Audio)*, *Action / Souls-like (1000 Hz)*, *JRPG / Adventure (Comfort)*, *Competitive FPS (Zero Latency)*, *Racing / Simulation*, and *Retro / Emulation*.

### 2. Steam &amp; Multi-Drive Game Library Scanner
- Reads Steam's `libraryfolders.vdf` and `appmanifest_*.acf` manifests automatically.
- Scans mounted drives for game executables while filtering out engines, launchers, redistributables, and system tools.
- Resolves AppIDs and executables in `O(1)` time via pre-indexed `Map` lookups (`PRESET_BY_ID_MAP`, `PRESET_BY_APP_ID_MAP`, `PRESET_BY_EXECUTABLE_MAP`) and caches Steam header banners locally.

### 3. Offline-First Remote Preset Catalog Updater
Receive newly calibrated games without recompiling or reinstalling `DS5 Bridge.exe`:
- Fetches [`companion/release-assets/presets/presets-manifest.json`](companion/release-assets/presets/presets-manifest.json) with an `8 s` timeout, `ETag` / `If-None-Match` (`304 Not Modified`) support, and a `5 MiB` payload size limit.
- Verifies mandatory **SHA-256** integrity and validates every entry's hardware bounds (`0–100%` speaker/triggers, `0–50%` deadzones, `250/500/1000 Hz` polling, valid `supportTier` &amp; `hostPersonaMode`) before atomic `.tmp` → `rename` caching in `userData`.
- Applies a strict **3-level hierarchical merge** with instant `O(1)` index hot-reload:
  1. **User Overrides** (custom or user-modified profiles — highest priority, never overwritten)
  2. **Validated Remote Cache** (`presets-cache.json`)
  3. **Embedded Catalog** (compiled-in fallback, guaranteed offline availability)

### 4. RP2350 Firmware &amp; Companion Hardware Features
- **Dual Board Support:** Raspberry Pi Pico 2 W and Waveshare RP2350B-Plus-W (`src/hardware_profile.*`), plus battery level indicator on the lightbar (`src/battery_led_indicator.h`).
- **USB Audio &amp; Haptics Pipeline:** USB Audio Class 2.0 4-channel (48 kHz) speaker + haptics, Opus encoding, `src/speaker_dsp.h`, Cortex-M33 `FPSCR.FZ` flush-to-zero optimization, microphone duplex, and WASAPI **Audio Haptics** via `AudioHelper` (`companion/native/AudioHelper/`).
- **Input, Shortcuts &amp; Power:** Independent radial stick deadzones with live preview, button remapping profiles, chord shortcuts (`PS` / `LFN` / `RFN`), Wake-on-LAN over USB or 2.4 GHz WPA2 Wi-Fi (CYW43), and HMAC-authorized, controller-confirmed bootloader entry (`Mount` / `Flash` / `Nuke`).

---

## Quick Start

1. **Flash Firmware:**
   - Unplug your Pico 2 W (or Waveshare RP2350B-Plus-W), hold `BOOTSEL`, and plug it into your PC.
   - Copy the `.uf2` firmware onto the USB drive that appears.
2. **Pair Your Controller:**
   - Briefly press `BOOTSEL` once and wait ~1 s for the pairing window to open.
   - Hold `Create` + `PS` on your DualSense until the lightbar rapidly blinks blue.
   - Wait for the controller to pair to the RP2350 bridge (not directly to Windows).
3. **Launch Companion App:**
   - Open `DS5 Bridge.exe`, check bridge health on **Overview**, and open **Game Profiles** to scan your Steam library or drives.
   - If Windows ever retains stale controller or audio endpoints during testing, see [docs/windows-device-cleanup.md](docs/windows-device-cleanup.md).

---

## Requirements

- **Board:** Raspberry Pi Pico 2 W or Waveshare RP2350B-Plus-W
- **Controller:** Sony DualSense or DualSense Edge
- **Cable:** Data-capable USB cable
- **OS:** Windows 10 / 11 (x64) for the Companion App

---

## Developer Reference

See [docs/development.md](docs/development.md) for firmware toolchain setup, CMake presets, and packaging details.

### Companion Commands (`companion/`)
```bash
npm install
npm run presets:export   # Export presets-manifest.json & presets-catalog.json with SHA-256
npm run typecheck        # Type-check main + renderer TypeScript
npm run localize:check   # Verify master.en.json and all 8 language catalogs
npm run test:companion   # Run Vitest unit & rendered test suite
npm run build:app        # Build production main + renderer bundles
```

### Project Layout

| Path | Purpose |
| :--- | :--- |
| `src/main.cpp` | Pico startup, watchdog, USB task loop, and HID report bridge. |
| `src/bt.cpp` | Bluetooth inquiry, pairing, L2CAP HID channels, and report queueing. |
| `src/audio.cpp` | USB audio ingestion, haptic resampling, Opus speaker encoding, and packet assembly. |
| `src/speaker_dsp.h` | Speaker DSP processing and gain conditioning. |
| `src/hardware_profile.{h,cpp}` | Board detection and pinout abstraction for Pico 2 W &amp; Waveshare RP2350B-Plus-W. |
| `src/battery_led_indicator.h` | Controller battery status visualization on the lightbar. |
| `src/persona/` | Host personas (`dualsense`, `dualsense-edge`, `ds4`, `xusb360`). |
| `src/companion.cpp` | Vendor HID companion protocol, status reports, and runtime setting dispatch. |
| `src/wake_on_lan*.{h,cpp}` | Wake-on-LAN engine, flash store, and CYW43 Wi-Fi magic packet sender. |
| `src/bootloader_*.{h,cpp}` | Controller-confirmed, HMAC-authorized entry into USB flashing mode. |
| `companion/src/shared/game-presets.ts` | 2,050 calibrated game presets, 6 templates, and `O(1)` `Map` indexes. |
| `companion/src/main/preset-catalog-updater.ts` | Offline-first remote preset catalog updater with SHA-256 &amp; atomic cache. |
| `companion/src/main/game-library-scanner.ts` | Steam (`libraryfolders.vdf`) &amp; multi-drive `.exe` scanner and banner cache. |
| `companion/release-assets/presets/` | Exported `presets-manifest.json` &amp; `presets-catalog.json` for remote updates. |
| `companion/native/AudioHelper/` | Windows .NET WASAPI audio session &amp; haptics mirroring helper. |

---

## License &amp; Acknowledgments

This repository is distributed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [LICENSE](LICENSE).

We gratefully acknowledge the upstream authors and open-source projects that made this work possible:
- **[SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge)** (`AGPL-3.0-only`) — for the core RP2350 hardware bridge architecture, USB audio/haptics stack, Wake-on-LAN, and Companion App foundation.
- **[awalol/DS5Dongle](https://github.com/awalol/DS5Dongle)** — for the foundational open-source DualSense wireless bridge project, credited in [NOTICE](NOTICE).
- **Third-Party Assets:** DualSense overlay artwork adapted from [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack); Inter Variable font under SIL OFL 1.1 (see [NOTICE](NOTICE)).

**Modifications, Game Preset Catalog (2,050 titles), Remote Preset Updater &amp; Companion Extensions:** Copyright (c) 2026 **Katkat95**.
