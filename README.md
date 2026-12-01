<div align="center">

<img src="assets/controllers/ds5-bridge_mark.png" width="140" alt="DS5 Bridge" />

# DS5 Bridge

**Wireless DualSense & DualSense Edge Hardware Bridge on Raspberry Pi Pico 2 W (RP2350)**

*Native USB adaptive triggers, cable-free 48 kHz audio & haptics, dual on-flash hardware profiles, and a 2,064-title calibrated catalog — 100% open source and offline-first.*

<p>
  <a href="https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.1.0"><img src="https://img.shields.io/badge/Release-v1.1.0-f59e0b?style=flat-square" alt="Release: v1.1.0" /></a>
  <img src="https://img.shields.io/badge/Hardware-RP2350%20%2F%20Pico%202%20W-2563eb?style=flat-square" alt="Hardware: RP2350 / Pico 2 W" />
  <img src="https://img.shields.io/badge/Platforms-Windows%20%C2%B7%20SteamOS%20%C2%B7%20Linux-0ea5e9?style=flat-square" alt="Platforms: Windows, SteamOS, Linux" />
  <img src="https://img.shields.io/badge/Profiles-2%2C064%20Calibrated-7c3aed?style=flat-square" alt="Profiles: 2,064 Calibrated" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-10b981?style=flat-square" alt="License: AGPL-3.0" /></a>
</p>

[Overview](#overview) · [Comparison](#why-ds5-bridge) · [Quick Start](#quick-start) · [Features](#key-features) · [Compatibility](#portable-mode--hardware-compatibility) · [FAQ (EN / FR)](./FAQ.md) · [Changelog](./CHANGELOG.md)

</div>

---

## Overview

**DS5 Bridge** turns a **Raspberry Pi Pico 2 W** (or **Waveshare RP2350B-Plus-W**) into a **dedicated USB hardware receiver** for your Sony **DualSense** or **DualSense Edge** controller.

Your controller pairs over Bluetooth directly to the RP2350 microcontroller rather than to your PC or console. To the host system, the board enumerates as a genuine **wired USB DualSense** controller — complete with 48 kHz USB audio, built-in speaker, audio-driven HD haptics, and native adaptive triggers — without requiring any third-party virtual kernel driver.

```text
┌──────────────────────────┐        Bluetooth        ┌───────────────────────────────┐        USB HID + 48 kHz Audio        ┌────────────────────────────────────┐
│  DualSense / Edge        │ ◄─────────────────────► │  Raspberry Pi Pico 2 W        │ ◄──────────────────────────────────► │  Windows PC · Steam Deck Dock ·    │
│  (Wireless, 1000 Hz)     │   L2CAP HID + Haptics   │  (RP2350 · 2 flash profiles)  │   Native USB enumeration (0 drivers) │  ROG Ally Dock · Linux             │
└──────────────────────────┘                         └───────────────────────────────┘                                      └────────────────────────────────────┘
                                                                    ▲
                                                                    │ USB Vendor HID (optional, Windows)
                                                     ┌──────────────┴──────────────┐
                                                     │  DS5 Bridge.exe +           │
                                                     │  AudioHelper (WASAPI)       │
                                                     │  2,064 auto game profiles   │
                                                     └─────────────────────────────┘
```

> [!NOTE]
> On **Steam Deck (SteamOS)** and **Linux**, the bridge runs **100% standalone** over USB using the profiles stored in the RP2350's flash memory — no companion software is required.

---

## Why DS5 Bridge?

| Feature | DS5 Bridge (RP2350 Bridge + Companion) | Native Windows Bluetooth | Direct USB-C Cable | Third-Party PC Software (e.g., DSX) |
| :--- | :---: | :---: | :---: | :---: |
| **Wireless play with native USB adaptive triggers** | **Yes (native USB)** | Partial / game-dependent | No (wired) | Emulated (often limited) |
| **Cable-free 48 kHz USB audio + controller speaker + audio haptics** | **Yes (4-ch 48 kHz)** | No | Yes (wired) | No |
| **Zero virtual kernel drivers (no ViGEmBus / HidHide)** | **Yes (0 kernel drivers)** | Yes | Yes | No (virtual drivers, anti-cheat / double-input risk) |
| **Hardware autonomy (2 on-flash profiles + `BOOTSEL` double-click toggle)** | **Yes** | No | No | No |
| **Cross-platform (Windows + docked Steam Deck + Linux without host software)** | **Yes (Plug & Play)** | Limited | Yes (wired) | Windows only |
| **Built-in catalog (2,064 presets: 125 native + 1,939 calibrated) + smart quiet mode** | **Yes** | No | No | Manual setup |
| **Open-source model (`AGPL-3.0`), offline-first, no telemetry or DRM** | **Yes (100% free)** | OS proprietary | — | Proprietary / paid |

### This Edition vs. Upstream (`SundayMoments/DS5_Bridge`)

| Feature | Upstream `SundayMoments/DS5_Bridge` | **`Katkat95/DS5_Bridge`** |
| :--- | :---: | :---: |
| **Automatic Per-Game Profile Switching** | Manual / global settings | **Built-in & Automatic** (real-time process monitor + instant apply/restore) |
| **Calibrated Game Preset Catalog** | — | **2,064 calibrated presets** (125 native DualSense + 1,939 genre-calibrated) + **6 genre templates** |
| **Smart Quiet Mode (`quietMode`)** | — | **Per-game `quietMode`** (eliminates idle speaker hiss on non-native titles) |
| **Steam & Multi-Drive Library Scanner** | — | **Automatic `libraryfolders.vdf` & multi-drive `.exe` scanner** with banner cache |
| **Remote Preset Catalog Updates** | — | **Offline-first updater** (`presets-manifest.json` + SHA-256 + user-override protection) |
| **Audio Haptics & Speaker DSP** | Included | Included + `speaker_dsp.h` & Cortex-M33 `FPSCR.FZ` optimization |
| **Desktop Interface & Localization** | Multi-theme UI (9 languages) | **Unified Dark Theme** — streamlined utility (9 languages) |
| **License** | `AGPL-3.0-only` | `AGPL-3.0-only` |

---

## Quick Start

### Hardware Requirements

- **Microcontroller Board:** Raspberry Pi **Pico 2 W** (or **Waveshare RP2350B-Plus-W**)
- **Controller:** Sony **DualSense** or **DualSense Edge**
- **Cable / Adapter:** Data-capable **USB-A / USB-C to Micro-B** cable (or OTG/dock adapter) to connect the Pico 2 W to your PC, **Steam Deck Dock**, or **ASUS ROG Ally** dock
- **Host OS:** Windows 10 / 11 (x64, including **ASUS ROG Ally** on Windows) for the Companion App, or **SteamOS / Bazzite / Linux** in standalone mode

### Setup in 4 Steps

1. **Flash the Firmware (`DS5-Bridge-Firmware-v<version>.uf2`)**
   - Download `DS5-Bridge-Firmware-v<version>.uf2` (Pico 2 W) or `DS5-Bridge-Firmware-Waveshare-v<version>.uf2` (Waveshare RP2350B-Plus-W) from the **GitHub Releases** page.
   - Hold the **`BOOTSEL`** button on your Pico 2 W while plugging it into your PC via USB.
   - Release **`BOOTSEL`** once a removable drive named **`RP2350`** appears, then copy the `.uf2` file onto it. The board reboots automatically.

2. **Pair Your DualSense to the Bridge**
   - Briefly press **`BOOTSEL`** once and wait ~1 second for the Bluetooth pairing window to open.
   - On your powered-off controller, hold **`PS + Create`** for **3 seconds** until the lightbar rapidly blinks blue.
   - Wait a few seconds for the controller to pair directly to the Pico 2 W (do not pair it in Windows Bluetooth settings).

3. **Install & Launch `DS5 Bridge.exe` (Windows)**
   - Download and run the Windows installer or archive from **GitHub Releases**, then open `DS5 Bridge.exe`.
   - Check bridge status in **Overview**, then run a library scan in **Game Profiles** to automatically match your games.

4. **Disable Steam Input in Steam**

> [!IMPORTANT]
> **Disable Steam Input** on DualSense-compatible games:
> In Steam → Right-click the game → **Properties** → **Controller** → select **Disable Steam Input**.
> If Steam Input remains enabled, Steam intercepts the controller and hides native adaptive triggers, USB audio haptics, and game-specific feedback.

---

## Key Features

### 2,064 Calibrated Game Profiles & Automatic Per-Game Switching
The Companion app monitors running game processes in real time, applies the matching profile on launch, and restores your base configuration on exit:
- **125 Native DualSense PC Games:** `dualsense` persona, active adaptive triggers, 48 kHz USB audio + haptics enabled, and `quietMode` disabled. The game drives its own real-time effects while DS5 Bridge enforces your intensity caps and radial deadzones.
- **1,939 Genre-Calibrated Games:** automatic persona selection (`DualSense`, `DS4`, or `Xbox 360`), adaptive triggers set to `0%` to prevent parasitic resistance, genre-tuned radial stick deadzones (FPS, Racing, Action/Souls-like, Fighting, JRPG, etc.), and smart **quiet mode** (`quietMode`) to eliminate idle speaker hiss on games without controller audio streams.
- **Offline-First Updates:** optional catalog sync via `presets-manifest.json` with **SHA-256** verification and a hierarchical merge that never overwrites your custom profiles.

### 48 kHz USB Audio, Haptics & Dual On-Flash Hardware Profiles
- **Cable-Free Audio & Haptics:** USB Audio Class 2.0 (4-channel 48 kHz) speaker + haptics, `5.1/7.1 + LFE` WASAPI downmix (`44.1–384 kHz`), soft-knee limiter, `175 ms` haptics safety watchdog, and dedicated speaker DSP (`speaker_dsp.h`).
- **2 On-Flash Profiles & Controller Shortcuts:** Switch instantly between **Profile 1 (Windows PC)** and **Profile 2 (Steam Deck Dock)** via **`BOOTSEL` double-click** or **`PS + Touchpad` (2.5 s)**, and adjust speaker/haptics gain on the fly with **`Mute + D-Pad Up / Down`**.
- **Full Control:** `StatusPillsBanner` with clickable status & temporary Quiet Mode, independent radial stick deadzones, button remapping, chord shortcuts (`PS` / `LFN` / `RFN`), Wake-on-LAN, and opt-in hardware backup mouse (`OFF` by default).

---

## Full FAQ & Detailed Guides

Looking for step-by-step instructions for **docked Steam Deck**, **ASUS ROG Ally** (Windows / Armoury Crate & SteamOS/Bazzite), **Linux Desktop**, **HDMI/TV audio routing**, or **`AGPL-3.0` customization rules**?

👉 **[Read the Full FAQ — English & Français (FAQ.md)](./FAQ.md)**

---

## Portable Mode & Hardware Compatibility

- **Portable Mode:** Create a `portable.flag` file or a `data/` folder next to `DS5 Bridge.exe` to store profiles, backups (`3` auto-backups max), rotating logs (`512 KB` / `500` lines), and preset cache locally instead of `%AppData%`. Always extract `.zip` archives completely before launching.
- **Hardware Compatibility:**
  - **Sony DualSense & DualSense Edge:** Full support (native adaptive triggers, HD haptics, speaker, 3.5 mm jack over Bluetooth, Edge rear paddles `LB/RB` & `Fn1/Fn2`).
  - **Third-Party PS5 Controllers:** Basic HID input may work depending on the vendor, but proprietary Sony L2CAP audio, HD haptics, and adaptive triggers are not guaranteed.
  - **USB-C Cable & Topology:** Use a **data-capable** cable (charge-only cables will power the RP2350 without enumerating HID/Audio), and keep the dongle away from USB 3.0 ports and `2.4 GHz` receivers when possible.

### Windows Defender SmartScreen & SHA-256 Verification

Unsigned open-source desktop binaries and `.NET 9.0` self-contained helpers may trigger **Windows Defender SmartScreen** (*Windows protected your PC*).
- **SmartScreen:** Verify the SHA-256 hash below against the official GitHub Release notes, then click **More info** → **Run anyway**.
- **Verify SHA-256 Integrity (PowerShell):**
```powershell
Get-FileHash .\DS5-Bridge-Companion-Setup-1.1.0.exe -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Firmware-v1.1.0.uf2 -Algorithm SHA256
```

---

<details>
<summary>Developer Reference & Repository Layout</summary>

See [docs/development.md](docs/development.md) for RP2350 firmware toolchain setup and CMake presets.

```bash
cd companion
npm install
npm run presets:export   # Export presets-manifest.json & presets-catalog.json with SHA-256
npm run typecheck        # Type-check main + renderer TypeScript
npm run localize:check   # Validate translation catalogs (9 languages)
npm run test:companion   # Run Vitest unit & rendered test suite
npm run build:app        # Build production main + renderer bundles
```

| Path | Purpose |
| :--- | :--- |
| `src/main.cpp`, `src/bt.cpp` | RP2350 main loop, Bluetooth L2CAP HID stack, and USB bridge. |
| `src/audio.cpp`, `src/speaker_dsp.h` | 48 kHz USB audio ingestion, haptic resampling, Opus encoding, and DSP. |
| `src/persona/` | Hardware host personas (`dualsense`, `dualsense-edge`, `ds4`, `xusb360`). |
| `src/companion.cpp` | Vendor HID protocol and real-time settings synchronization. |
| `companion/` | Electron Desktop Companion (`DS5 Bridge.exe`), game scanner, and `AudioHelper`. |

</details>

---

## License & Acknowledgments

This repository is distributed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

- **[SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge)** (`AGPL-3.0-only`) — core RP2350 hardware bridge architecture, USB audio/haptics stack, Wake-on-LAN, and Companion foundation.
- **[awalol/DS5Dongle](https://github.com/awalol/DS5Dongle)** — foundational open-source DualSense wireless bridge project.
- **Third-Party Assets:** DualSense overlay artwork adapted from [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack); Inter Variable font under SIL OFL 1.1.
- **Modifications, Calibrated Catalog, Remote Preset Updater & Companion Extensions:** Copyright (c) 2026 **Katkat95**.
