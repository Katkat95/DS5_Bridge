# DS5 Bridge

<p align="center">
  <img src="assets/controllers/ds5-bridge_mark.png" width="160" alt="DS5 Bridge">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg" alt="License: AGPL-3.0-only"></a>
  <img src="https://img.shields.io/badge/hardware-RP2350%20%7C%20Pico%202%20W%20%26%20Waveshare-287cff" alt="Hardware: RP2350 Pico 2 W and Waveshare">
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0ea5e9" alt="Platform: Windows 10/11 x64">
  <img src="https://img.shields.io/badge/game%20presets-2%2C050%2B%20calibrated-7c3aed" alt="2,050+ Calibrated Game Presets">
</p>

<p align="center">
  <strong>Wireless DualSense &amp; DualSense Edge USB Bridge for Windows PCs on RP2350</strong><br>
  Full adaptive triggers, USB audio &amp; HD haptics passthrough, multi-persona emulation, automatic per-game profiles (2,050+ titles), and offline-first remote preset updates — 100% free and open source.
</p>

---

**DS5 Bridge** lets you use a Sony **DualSense** or **DualSense Edge** controller wirelessly on Windows via a **Raspberry Pi Pico 2 W** or **Waveshare RP2350B-Plus-W**. The controller pairs to the RP2350 board over Bluetooth, and the board enumerates on your PC over USB as a native DualSense, DualSense Edge, DualShock 4, or Xbox 360 controller — complete with USB speaker/headset audio, microphone, HD haptics, and adaptive triggers.

## Comparison with Upstream (`SundayMoments/DS5_Bridge`)

| Feature | Upstream `DS5_Bridge` | **This Fork (`Katkat95/DS5_Bridge`)** |
| :--- | :---: | :---: |
| **Per-Game Auto-Switching Profiles** | Not included *(paid separate app)* | **Included &amp; Free** (process monitor + instant apply/restore) |
| **Built-in Game Preset Catalog** | — | **2,050+ unique PC games** (`O(1)` indexed) + **6 genre templates** |
| **DualSense Native vs. Genre Calibration** | Manual global settings | **Category A** (124 native DualSense games) &amp; **Category B** (1,926 genre-calibrated games) |
| **Steam &amp; Multi-Drive Game Scanner** | — | **Automatic Steam (`libraryfolders.vdf`) &amp; multi-drive `.exe` scanner** with banner cache |
| **Remote Preset Catalog Updates** | — | **Offline-first updater** (`presets-manifest.json` + SHA-256 + atomic cache + hot-reload) |
| **User Override Protection** | — | **3-level merge** (user profiles never overwritten by remote updates) |
| **Host Persona Modes** | DualSense / Edge / DS4 / Xbox 360 | DualSense / Edge / DS4 / Xbox 360 *(auto-selected per game)* |
| **Audio Haptics &amp; Speaker DSP** | Included | Included + `speaker_dsp.h` &amp; per-game `quietMode` |
| **UI Theme &amp; Clean Experience** | Multiple themes + promotional banners | **Unified Dark Theme**, zero promotional banners/ads |
| **Localization** | 9 languages | **9 languages** (`master.en.json` + `es-419`, `es-ES`, `fr`, `it`, `ko`, `pl`, `pt-BR`, `zh-Hans`) |
| **License** | `AGPL-3.0-only` | `AGPL-3.0-only` |

---

## Key Additions &amp; Capabilities

### 1. 2,050+ Calibrated Game Profiles
- **Category A — Native DualSense PC (`supportTier: 'native'`, 124 titles):** PlayStation Studios PC ports (*Ghost of Tsushima*, *God of War Ragnarök*, *Spider-Man Remastered / Miles Morales / 2*, *Horizon Zero Dawn Remastered / Forbidden West*, *The Last of Us Part I / II*, *Returnal*, *Ratchet &amp; Clank: Rift Apart*, *Death Stranding*, *Helldivers 2*, *Days Gone*, *Uncharted*, etc.) and native third-party titles (*Cyberpunk 2077*, *Alan Wake 2*, *FFVII Remake / Rebirth*, *FFXVI*, *Silent Hill 2*, *Monster Hunter Wilds*, *Stellar Blade*, *Indiana Jones and the Great Circle*, *Subnautica*, *Stray*, etc.). Configured with `dualsense` persona, full adaptive triggers (`90–100%`), USB speaker/haptics (`80–90%`), and `1000 Hz` polling.
- **Category B — Genre-Calibrated (`supportTier: 'calibrated'`, 1,926 titles):** Automatically tuned for XInput/DS4/standard PC games with `quietMode: true` (prevents idle speaker hiss), `triggerEffectIntensityPercent: 0` (no parasitic trigger resistance), `1000 Hz` polling, `xbox` persona on Microsoft/Xbox Game Studios/Bethesda titles, and genre-specific radial deadzones:
  - **Competitive FPS / Tactical:** `2% / 2%` deadzones
  - **Simracing / Arcade Racing / Sports:** `2% / 3%` deadzones
  - **Metroidvania / Platformer / Roguelike:** `3% / 4%` deadzones
  - **VS Fighting / Beat 'em up:** `3% / 5%` deadzones
  - **Souls-like / Action-RPG / Action-Adventure:** `4% / 4%` deadzones
  - **JRPG / Tactical / Turn-Based:** `6% / 6%` deadzones
- **6 Generic Templates:** *Native DualSense (Triggers + Audio)*, *Action / Souls-like (1000 Hz)*, *JRPG / Adventure (Comfort)*, *Competitive FPS (Zero Latency)*, *Racing / Simulation*, and *Retro / Emulation*.

### 2. Offline-First Remote Preset Updates
Receive new calibrated games without recompiling or reinstalling `DS5 Bridge.exe`:
- Checks [`presets-manifest.json`](https://raw.githubusercontent.com/Katkat95/DS5_Bridge/main/companion/release-assets/presets/presets-manifest.json) with an `8 s` timeout, `ETag` / `If-None-Match` support, `5 MiB` max payload guard, mandatory **SHA-256** verification, and atomic cache writes (`.tmp` → `rename`).
- Strict **3-level hierarchical merge**:
  1. **User Overrides** (custom or user-modified profiles — highest priority, never overwritten)
  2. **Validated Remote Cache** (`userData/presets-cache.json`)
  3. **Embedded Catalog** (guaranteed offline fallback)
- Hot-reloads `O(1)` `Map` indexes in `game-library-scanner.ts` and the UI immediately without restarting the app.

### 3. Hardware &amp; Companion Features
- **Wireless DualSense / Edge on RP2350:** Pico 2 W and Waveshare RP2350B-Plus-W support (`src/hardware_profile.*`, `src/battery_led_indicator.h`).
- **Full Audio &amp; Haptics:** USB Audio Class 2.0 4-channel (48 kHz) speaker + haptics, Opus encoding, microphone duplex, and WASAPI **Audio Haptics** via `AudioHelper` (`companion/native/AudioHelper/`).
- **Input Tuning:** Independent radial stick deadzones, button remapping profiles, and chord shortcuts (`PS` / `LFN` / `RFN`).
- **Wake-on-LAN &amp; Secure Bootloader:** Wake your PC from the controller over USB or 2.4 GHz WPA2 Wi-Fi magic packet, and HMAC-authorized, controller-confirmed firmware flashing (`Mount` / `Flash` / `Nuke`).

---

## Quick Start

1. **Flash Firmware:**
   - Unplug your Pico 2 W (or Waveshare RP2350B-Plus-W), hold `BOOTSEL`, and plug it into your PC.
   - Copy the `.uf2` firmware onto the USB drive that appears.
2. **Pair Your Controller:**
   - Briefly press `BOOTSEL` once (wait ~1 s for the pairing window).
   - Hold `Create` + `PS` on your DualSense until the lightbar rapidly blinks blue.
   - Wait for the controller to pair to the RP2350 bridge (not directly to Windows).
3. **Launch Companion App:**
   - Open `DS5 Bridge.exe`, verify the bridge status on **Overview**, and open **Game Profiles** to scan your Steam library or drives.

---

## Requirements

- **Board:** Raspberry Pi Pico 2 W or Waveshare RP2350B-Plus-W
- **Controller:** Sony DualSense or DualSense Edge
- **Cable:** Data-capable USB cable
- **OS:** Windows 10 / 11 (x64) for the Companion App

---

## For Developers

See [docs/development.md](docs/development.md) for full firmware and companion build instructions.

### Common Companion Commands (`companion/`)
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
| `src/persona/` | Host personas (`dualsense`, `dualsense-edge`, `ds4`, `xusb360`). |
| `src/companion.cpp` | Vendor HID companion protocol, status reports, and runtime setting dispatch. |
| `src/wake_on_lan*.{h,cpp}` | Wake-on-LAN engine, flash store, and CYW43 Wi-Fi magic packet sender. |
| `src/bootloader_*.{h,cpp}` | Controller-confirmed, HMAC-authorized entry into USB flashing mode. |
| `companion/src/shared/game-presets.ts` | 2,050+ calibrated game presets, 6 templates, and `O(1)` `Map` indexes. |
| `companion/src/main/preset-catalog-updater.ts` | Offline-first remote preset catalog updater with SHA-256 &amp; atomic cache. |
| `companion/src/main/game-library-scanner.ts` | Steam (`libraryfolders.vdf`) &amp; multi-drive `.exe` scanner and banner cache. |
| `companion/release-assets/presets/` | Exported `presets-manifest.json` &amp; `presets-catalog.json` for remote updates. |
| `companion/native/AudioHelper/` | Windows .NET WASAPI audio session &amp; haptics mirroring helper. |

---

## License &amp; Credits / Upstream

This repository is distributed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [LICENSE](LICENSE).

- **Upstream Projects:**
  - [SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge) (`AGPL-3.0-only`) — core RP2350 bridge firmware and companion architecture.
  - [awalol/DS5Dongle](https://github.com/awalol/DS5Dongle) — original foundation project, credited in [NOTICE](NOTICE).
- **Modifications, Game Preset Catalog (2,050+ titles), Remote Preset Updater &amp; Companion Extensions:** Copyright (c) 2026 **Katkat95**.
- **Third-Party Assets:** DualSense overlay artwork adapted from [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack); Inter Variable font under SIL OFL 1.1 (see [NOTICE](NOTICE)).
