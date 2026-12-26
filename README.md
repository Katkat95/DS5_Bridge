<div align="center">

<img src="assets/controllers/ds5-bridge_mark.png" width="140" alt="DS5 Bridge" />

# DS5 Bridge

**Wireless DualSense & DualSense Edge Hardware Bridge on Raspberry Pi Pico 2 W (RP2350)**  
**Pont matériel sans fil DualSense & DualSense Edge sur Raspberry Pi Pico 2 W (RP2350)**

*Native USB adaptive triggers, cable-free 48 kHz audio & haptics, dual on-flash hardware profiles, and a 2,064-title calibrated catalog — 100% open source and offline-first.*  
*Gâchettes adaptatives USB natives, audio 48 kHz et haptique sans fil, double profil matériel en flash et catalogue de 2 064 profils calibrés — 100 % open source et hors-ligne par défaut.*

<p>
  <a href="https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.1"><img src="https://img.shields.io/badge/Release-v1.3.1-f59e0b?style=flat-square" alt="Release: v1.3.1" /></a>
  <img src="https://img.shields.io/badge/Hardware-RP2350%20%2F%20Pico%202%20W-2563eb?style=flat-square" alt="Hardware: RP2350 / Pico 2 W" />
  <img src="https://img.shields.io/badge/Platforms-Windows%20%C2%B7%20SteamOS%20%C2%B7%20Linux%20%C2%B7%20macOS%20%C2%B7%20Android-0ea5e9?style=flat-square" alt="Platforms: Windows, SteamOS, Linux, macOS, Android" />
  <img src="https://img.shields.io/badge/Profiles-2%2C064%20Calibrated-7c3aed?style=flat-square" alt="Profiles: 2,064 Calibrated" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-10b981?style=flat-square" alt="License: AGPL-3.0" /></a>
</p>

[English](#english) · [Français](#français) · [FAQ (EN / FR)](./FAQ.md) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md)

</div>

---

## English

[Overview](#overview) · [Comparison](#why-ds5-bridge) · [Quick Start](#quick-start) · [Features](#key-features) · [Compatibility](#hardware-compatibility--limits) · [Portable & USB](#portable-mode-usb-topology--exclusive-audio) · [Security & SHA-256](#security-smartscreen-antivirus-false-positives--sha-256)

### Overview

**DS5 Bridge** turns a **Raspberry Pi Pico 2 W** (or **Waveshare RP2350B-Plus-W**) into a **dedicated USB hardware receiver** for your Sony **DualSense** or **DualSense Edge** controller.

Your controller pairs over Bluetooth directly to the RP2350 microcontroller rather than to your PC or console. To the host system, the board enumerates as a genuine **wired USB DualSense** controller — complete with 48 kHz USB audio, built-in speaker, audio-driven HD haptics, and native adaptive triggers — without requiring any third-party virtual kernel driver.

```text
┌──────────────────────────┐        Bluetooth        ┌───────────────────────────────┐        USB HID + 48 kHz Audio        ┌────────────────────────────────────┐
│  DualSense / Edge        │ ◄─────────────────────► │  Raspberry Pi Pico 2 W        │ ◄──────────────────────────────────► │  Windows PC · Steam Deck Dock ·    │
│  (Wireless, 1000 Hz)     │   L2CAP HID + Haptics   │  (RP2350 · 2 flash profiles)  │   Native USB enumeration (0 drivers) │  ROG Ally · Linux · macOS · Android │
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
> On **Steam Deck (SteamOS)**, **Linux**, **macOS**, and **Android (USB-C OTG)**, the bridge runs **100% standalone** over USB using the profiles stored in the RP2350's flash memory — no companion software is required.

### Why DS5 Bridge?

| Feature | DS5 Bridge (RP2350 Bridge + Companion) | Native Windows Bluetooth | Direct USB-C Cable | Third-Party PC Software (e.g., DSX) |
| :--- | :---: | :---: | :---: | :---: |
| **Wireless play with native USB adaptive triggers** | **Yes (native USB)** | Partial / game-dependent | No (wired) | Emulated (often limited) |
| **Cable-free 48 kHz USB audio + controller speaker + audio haptics** | **Yes (4-ch 48 kHz)** | No | Yes (wired) | No |
| **Zero virtual kernel drivers (no ViGEmBus / HidHide)** | **Yes (0 kernel drivers)** | Yes | Yes | No (virtual drivers, anti-cheat / double-input risk) |
| **Hardware autonomy (2 on-flash profiles + `BOOTSEL` double-click toggle)** | **Yes** | No | No | No |
| **Cross-platform (Windows + docked Steam Deck + Linux without host software)** | **Yes (Plug & Play)** | Limited | Yes (wired) | Windows only |
| **Built-in catalog (2,064 presets: 125 native + 1,939 calibrated) + smart quiet mode** | **Yes** | No | No | Manual setup |
| **Open-source model (`AGPL-3.0`), offline-first, no telemetry or DRM** | **Yes (100% free)** | OS proprietary | — | Proprietary / paid |

#### This Edition vs. Upstream (`SundayMoments/DS5_Bridge` / `DS5Bridge`)

| Feature | Upstream `SundayMoments/DS5_Bridge` (`DS5Bridge`) | **`Katkat95/DS5_Bridge`** |
| :--- | :---: | :---: |
| **Automatic Per-Game Profile Switching** | Manual / global settings | **Built-in & Automatic** (passive `PROCESS_QUERY_LIMITED_INFORMATION` monitor + instant apply/restore) |
| **Calibrated Game Preset Catalog** | — | **2,064 calibrated presets** (125 native DualSense + 1,939 genre-calibrated) + **6 genre templates** |
| **Smart Quiet Mode (`quietMode`)** | — | **Per-game `quietMode`** (eliminates idle speaker hiss on non-native titles) |
| **Steam & Multi-Drive Library Scanner** | — | **Automatic `libraryfolders.vdf` & multi-drive `.exe` scanner** with banner cache |
| **Remote Preset Catalog Updates** | — | **Offline-first updater** (`presets-manifest.json` + SHA-256 + user-override protection) |
| **Audio Haptics & Speaker DSP** | Included | Included + `speaker_dsp.h` & Cortex-M33 `FPSCR.FZ` optimization |
| **Desktop Interface & Localization** | Multi-theme UI (9 languages) | **Unified Dark Theme** — streamlined utility (9 languages) |
| **License** | `AGPL-3.0-only` | `AGPL-3.0-only` |

### Quick Start

#### Hardware Requirements

- **Microcontroller Board:** Raspberry Pi **Pico 2 W** (or **Waveshare RP2350B-Plus-W**)
- **Controller:** Sony **DualSense** or **DualSense Edge**
- **Cable / Adapter:** Data-capable **USB-A / USB-C to Micro-B** cable (or OTG/dock adapter) to connect the Pico 2 W to your PC, **Steam Deck Dock**, or **ASUS ROG Ally** dock
- **Host OS:** **Windows 10 / 11 (x64)** for the full Companion App (`AudioHelper` WASAPI), or **SteamOS / Bazzite / Linux**, **macOS**, and **Android (USB-C OTG)** in standalone plug-and-play mode (with the Companion Lite foundation for Linux & macOS)

#### Setup in 4 Steps

1. **Flash the Firmware (`DS5-Bridge-Firmware-v<version>.uf2`)**
   - Download `DS5-Bridge-Firmware-v<version>.uf2` (Pico 2 W) or `DS5-Bridge-Firmware-Waveshare-v<version>.uf2` (Waveshare RP2350B-Plus-W) from the **GitHub Releases** page.
   - **First install (manual):** Hold the **`BOOTSEL`** button on your board (Pico 2 W or Waveshare RP2350B-Plus-W) while plugging it into your computer (Windows, macOS, or Linux) with a **data-capable USB cable**.
   - Release **`BOOTSEL`** once the **`RP2350`** removable drive appears, then simply drag and drop the `.uf2` file onto it. The board flashes and reboots automatically. *(Later updates can also be done directly from the Windows Companion app in one click.)*

2. **Pair Your DualSense to the Bridge**
   - Briefly press **`BOOTSEL`** once and wait ~1 second for the Bluetooth pairing window to open.
   - On your powered-off controller, hold **`PS + Create`** for **3 seconds** until the lightbar rapidly blinks blue.
   - Wait a few seconds for the controller to pair directly to the Pico 2 W (do not pair it in Windows Bluetooth settings).

3. **Use on Your Platform**
   - **Windows 10 / 11 (Full Companion):** Download and run the Windows installer or portable archive from **GitHub Releases**, then open `DS5 Bridge.exe`. Check bridge status in **Overview**, then run a library scan in **Game Profiles** to automatically match your games.
   - **Linux / SteamOS (Plug & Play + Companion Lite):**
     - Plug the paired RP2350 bridge into your PC or **Steam Deck Dock** — it works immediately as a wired DualSense using the 2 on-flash profiles (**`BOOTSEL` double-click** or **`PS + Touchpad` 2.5 s** to switch).
     - Optional **Companion Lite** (dongle management, profiles, LED, UF2 flashing via `libusb`, no WASAPI audio-haptics): download **`DS5-Bridge-Companion-Lite-v1.3.1-linux-x86_64.AppImage`** from **GitHub Releases**, make it executable (`chmod +x`), ensure `libusb` is installed (`sudo apt install libusb-1.0-0` on Debian/Ubuntu), and install the udev rules for unprivileged USB access:
       ```bash
       sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/
       sudo udevadm control --reload-rules && sudo udevadm trigger
       chmod +x DS5-Bridge-Companion-Lite-v1.3.1-linux-x86_64.AppImage
       ```
   - **macOS (Plug & Play + Companion Lite):**
     - Plug the paired RP2350 bridge into your Mac (data cable / USB-C adapter) — macOS detects it natively as a wired DualSense (Steam, native games, Remote Play, emulators).
     - Optional **Companion Lite**: download the **`.dmg`** from **GitHub Releases** (built automatically via CI). Until builds are Apple-notarized, right-click → **Open** on first launch (or `xattr -dr com.apple.quarantine "/Applications/DS5 Bridge.app"`).
   - **Android (USB-C OTG Plug & Play):**
     - Connect the paired RP2350 bridge to your phone or tablet using a **USB-C OTG data adapter**. It enumerates as a standard wired DualSense on supported Android versions, games, and emulators (no Companion app needed or available on Android).

4. **Disable Steam Input in Steam**

> [!IMPORTANT]
> **Disable Steam Input** on DualSense-compatible games:
> In Steam → Right-click the game → **Properties** → **Controller** → select **Disable Steam Input**.
> If Steam Input remains enabled, Steam intercepts the controller and hides native adaptive triggers, USB audio haptics, and game-specific feedback.

### Key Features

#### 2,064 Calibrated Game Profiles & Automatic Per-Game Switching
The Companion app monitors running game processes passively in real time (`PROCESS_QUERY_LIMITED_INFORMATION` only — zero DLL injection, zero kernel drivers), applies the matching profile on launch, and restores your base configuration on exit:
- **125 Native DualSense PC Games:** `dualsense` persona, active adaptive triggers, 48 kHz USB audio + haptics enabled, and `quietMode` disabled. The game drives its own real-time effects while DS5 Bridge enforces your intensity caps and radial deadzones.
- **1,939 Genre-Calibrated Games:** automatic persona selection (`DualSense`, `DS4`, or `Xbox 360`), adaptive triggers set to `0%` to prevent parasitic resistance, genre-tuned radial stick deadzones (FPS, Racing, Action/Souls-like, Fighting, JRPG, etc.), and smart **quiet mode** (`quietMode`) to eliminate idle speaker hiss on games without controller audio streams.
- **Offline-First Updates:** optional catalog sync via `presets-manifest.json` with **SHA-256** verification and a hierarchical merge that never overwrites your custom profiles.

#### 48 kHz USB Audio, Haptics & Dual On-Flash Hardware Profiles
- **Cable-Free Audio & Haptics:** USB Audio Class 2.0 (4-channel 48 kHz) speaker + haptics, `5.1/7.1 + LFE` WASAPI downmix (`44.1–384 kHz`), soft-knee limiter, `175 ms` haptics safety watchdog, and dedicated speaker DSP (`speaker_dsp.h`).
- **2 On-Flash Profiles & Controller Shortcuts:** Switch instantly between **Profile 1 (Windows PC)** and **Profile 2 (Steam Deck Dock)** via **`BOOTSEL` double-click** or **`PS + Touchpad` (2.5 s)**, and adjust speaker/haptics gain on the fly with **`Mute + D-Pad Up / Down`**.
- **Full Control:** `StatusPillsBanner` with clickable status & temporary Quiet Mode, independent radial stick deadzones, button remapping, chord shortcuts (`PS` / `LFN` / `RFN`), Wake-on-LAN, and opt-in hardware backup mouse (`OFF` by default, zero macros).

### Full FAQ & Detailed Guides

Looking for step-by-step setup and troubleshooting for **Windows**, **Linux / SteamOS**, **docked Steam Deck**, **ASUS ROG Ally** (Windows / Armoury Crate & SteamOS/Bazzite), **macOS**, **Android (USB-C OTG)**, **Companion Lite**, **HDMI/TV audio routing**, or **`AGPL-3.0` customization rules**?

- 👉 **[Read the Full FAQ — English & Français (FAQ.md)](./FAQ.md)**
- 🛠️ **[Companion Lite Architecture (macOS / Linux / SteamOS)](./docs/companion-lite-macos-linux.md)**

### Platform Support Overview

| Platform | RP2350 Dongle (Plug & Play) | Companion App | Notes |
| :--- | :---: | :---: | :--- |
| **Windows 10 / 11** | **Full** | **Full** (`DS5 Bridge.exe` + `AudioHelper`) | WASAPI audio-haptics, 2,000+ calibrated presets, auto game detection, one-click UF2 updates. |
| **SteamOS / Linux** | **Full** | **Lite foundation** (`libusb` / `AppImage`) | 2 on-flash profiles out of the box; unprivileged udev rules in [`tools/linux/99-ds5-bridge.rules`](./tools/linux/99-ds5-bridge.rules). |
| **macOS** | **Full** | **Lite foundation** (`libusb` / `dmg`) | Native wired DualSense enumeration; see [`docs/companion-lite-macos-linux.md`](./docs/companion-lite-macos-linux.md). |
| **Android (USB-C OTG)** | **Supported** | — | Works as a wired DualSense depending on Android version, games, and emulators. |

### Hardware Compatibility & Limits

| Hardware / Scenario | Support & Behavior | Notes & Limits |
| :--- | :--- | :--- |
| **Sony DualSense vs. DualSense Edge** | **Full Support (Both)** | **DualSense:** native adaptive triggers, HD haptics, speaker, touchpad, 3.5 mm jack. **DualSense Edge:** adds native `dualsense-edge` USB persona, rear paddles (`LB/RB`), and `Fn1/Fn2` buttons (`LFN`/`RFN` chord shortcuts). |
| **Third-Party PS5 Controllers** | **Partial / Best-Effort** | Basic HID inputs may work depending on the vendor, but proprietary Sony L2CAP audio, HD haptics, and adaptive triggers are **not guaranteed**. |
| **3.5 mm Headset Jack over Bluetooth** | **Supported via Bridge** | Unlike native Windows Bluetooth (where the jack is disabled), DS5 Bridge routes 48 kHz USB audio wirelessly to the controller jack. Subject to Bluetooth L2CAP audio bandwidth and `quietMode` settings. |
| **USB-C Data vs. Charge-Only Cable** | **Data Cable Required** | A **data-capable** USB cable is mandatory to flash/connect the RP2350 (and to pair/wire-link the DualSense). Charge-only cables supply power without enumerating USB HID or Audio. |
| **Switching PS5 ↔ `DS5_Bridge`** | **Manual Re-Pair Required** | DualSense stores one active Bluetooth host at a time. To switch back to **PS5**, plug the controller into the PS5 via USB-C data cable and press **`PS`**. To return to **`DS5_Bridge`**, press **`BOOTSEL`** once on the Pico 2 W and hold **`PS + Create`** (3 s) on the powered-off controller. |

### Portable Mode, USB Topology & Exclusive Audio

- **Portable Mode (`./data` / `portable.flag`):** Create a `portable.flag` file or a `data/` folder next to `DS5 Bridge.exe` to store profiles, backups (`3` auto-backups max, `>= 5 MB` free space check), rotating logs (`512 KB` / `500` lines, anonymized), and preset cache locally instead of `%AppData%`. Always extract `.zip` archives completely before launching.
- **USB-C Docks, USB 3.x Capture Cards & USB 3.0 vs `2.4 GHz` Interference:**
  - Connect the RP2350 bridge to a direct motherboard **USB 2.0** port or a well-shielded **USB-C dock** whenever possible.
  - Keep the Pico 2 W physically separated from unshielded **USB 3.0 ports**, **USB 3.x capture cards**, and **`2.4 GHz` wireless receivers** — USB 3.0 signaling emits broadband RF noise around `2.4 GHz` that can degrade Bluetooth latency/audio stability, and high-bandwidth USB 3.x capture cards can contend for host controller scheduling.
- **`WASAPI Exclusive Mode` & ASIO Recovery (`WasapiResilienceGuard`):**
  - If a game, DAW, or ASIO driver opens the audio device in **WASAPI Exclusive Mode** (`AUDCLNT_E_DEVICE_IN_USE` / `AUDCLNT_E_EXCLUSIVE_MODE_NOT_ALLOWED`), `AudioHelper` safely pauses capture (indicated in `StatusPillsBanner`) without interfering with protected HDMI/DisplayPort display audio outputs, and **automatically resumes** once the exclusive audio session closes.

### Security, SmartScreen, Antivirus False Positives & SHA-256

Unsigned open-source portable binaries and `.NET 9.0` self-contained helpers (`DS5 Bridge.exe`, `AudioHelper.exe`) do not carry a commercial Authenticode certificate and may trigger **Windows Defender SmartScreen** (*Windows protected your PC*) or **antivirus heuristic false positives**.
- **SmartScreen:** Verify the SHA-256 checksum against the official `SHA256SUMS.txt` published with the [GitHub Release `v1.3.1`](https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.1), then click **More info** → **Run anyway**.
- **Antivirus Heuristics:** If your antivirus flags the portable `.zip` or `AudioHelper`, verify the SHA-256 digest first; if it matches the `SHA256SUMS.txt` asset generated by the `v1.3.1` CI release build, you may safely add a folder exclusion.
- **Verify SHA-256 Integrity (PowerShell):**

```powershell
Get-FileHash .\DS5-Bridge-Companion-Setup-v1.3.1.exe -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Companion-Portable-v1.3.1-win32-x64.zip -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Firmware-v1.3.1.uf2 -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Firmware-Waveshare-v1.3.1.uf2 -Algorithm SHA256
```

> [!NOTE]
> The official SHA-256 digests for `v1.3.1` artifacts (`DS5-Bridge-Companion-Setup-v1.3.1.exe`, `DS5-Bridge-Companion-Portable-v1.3.1-win32-x64.zip`, `DS5-Bridge-Firmware-v1.3.1.uf2`, and `DS5-Bridge-Firmware-Waveshare-v1.3.1.uf2`) are generated and verified automatically by the CI release workflow and published in `SHA256SUMS.txt` on the [GitHub Release `v1.3.1`](https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.1) page.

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

### License & Acknowledgments (EN)

This repository is distributed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

- **[SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge)** (`DS5Bridge`, `AGPL-3.0-only`) — core RP2350 hardware bridge architecture, USB audio/haptics stack, Wake-on-LAN, and Companion foundation.
- **[awalol/DS5Dongle](https://github.com/awalol/DS5Dongle)** — foundational open-source DualSense wireless bridge project.
- **Third-Party Assets:** DualSense overlay artwork adapted from [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack); Inter Variable font under SIL OFL 1.1.
- **Modifications, Calibrated Catalog, Remote Preset Updater & Companion Extensions:** Copyright (c) 2026 **Katkat95**.

---

## Français

[Présentation](#présentation) · [Comparatif](#pourquoi-ds5-bridge-) · [Démarrage rapide](#démarrage-rapide) · [Fonctionnalités](#fonctionnalités-clés) · [Compatibilité](#matrice-de-compatibilité-matérielle--limites) · [Portable & USB](#mode-portable-topologie-usb--audio-exclusif) · [Sécurité & SHA-256](#sécurité-smartscreen-faux-positifs-antivirus--sha-256)

### Présentation

**DS5 Bridge** transforme un **Raspberry Pi Pico 2 W** (ou une carte **Waveshare RP2350B-Plus-W**) en **récepteur matériel USB dédié** pour votre manette Sony **DualSense** ou **DualSense Edge**.

Votre manette s'appaire en Bluetooth directement au microcontrôleur RP2350 plutôt qu'à votre PC ou console. Pour le système hôte, la carte s'énumère comme une véritable manette **DualSense USB filaire** — avec audio USB 48 kHz, haut-parleur intégré, haptique HD pilotée par l'audio et gâchettes adaptatives natives — sans aucun pilote noyau virtuel tiers.

```text
┌──────────────────────────┐        Bluetooth        ┌───────────────────────────────┐        USB HID + Audio 48 kHz        ┌────────────────────────────────────┐
│  DualSense / Edge        │ ◄─────────────────────► │  Raspberry Pi Pico 2 W        │ ◄──────────────────────────────────► │  PC Windows · Dock Steam Deck ·    │
│  (Sans fil, 1000 Hz)     │   L2CAP HID + Haptique  │  (RP2350 · 2 profils flash)   │   Énumération USB native (0 pilote)  │  ROG Ally · Linux · macOS · Android │
└──────────────────────────┘                         └───────────────────────────────┘                                      └────────────────────────────────────┘
                                                                    ▲
                                                                    │ USB Vendor HID (optionnel, Windows)
                                                     ┌──────────────┴──────────────┐
                                                     │  DS5 Bridge.exe +           │
                                                     │  AudioHelper (WASAPI)       │
                                                     │  2 064 profils auto de jeux │
                                                     └─────────────────────────────┘
```

> [!NOTE]
> Sur **Steam Deck (SteamOS)**, **Linux**, **macOS** et **Android (USB-C OTG)**, le pont fonctionne **100 % en autonomie** via USB grâce aux profils enregistrés dans la mémoire flash du RP2350 — aucun logiciel compagnon n'est nécessaire.

### Pourquoi DS5 Bridge ?

| Fonctionnalité | DS5 Bridge (Pont RP2350 + Companion) | Bluetooth Windows natif | Câble USB-C direct | Logiciels PC tiers (ex. DSX) |
| :--- | :---: | :---: | :---: | :---: |
| **Jeu sans fil avec gâchettes adaptatives USB natives** | **Oui (USB natif)** | Partiel / selon le jeu | Non (filaire) | Émulé (souvent limité) |
| **Audio USB 48 kHz sans fil + haut-parleur manette + haptique audio** | **Oui (4 canaux 48 kHz)** | Non | Oui (filaire) | Non |
| **Zéro pilote noyau virtuel (pas de ViGEmBus / HidHide)** | **Oui (0 pilote noyau)** | Oui | Oui | Non (pilotes virtuels, risque anti-triche / double saisie) |
| **Autonomie matérielle (2 profils en flash + bascule double-clic `BOOTSEL`)** | **Oui** | Non | Non | Non |
| **Multiplateforme (Windows + Steam Deck docké + Linux sans logiciel hôte)** | **Oui (Plug & Play)** | Limité | Oui (filaire) | Windows uniquement |
| **Catalogue intégré (2 064 presets : 125 natifs + 1 939 calibrés) + mode silencieux** | **Oui** | Non | Non | Configuration manuelle |
| **Modèle open source (`AGPL-3.0`), hors-ligne par défaut, zéro télémétrie ni DRM** | **Oui (100 % gratuit)** | Propriétaire OS | — | Propriétaire / payant |

#### Cette édition vs. projet amont (`SundayMoments/DS5_Bridge` / `DS5Bridge`)

| Fonctionnalité | Projet amont `SundayMoments/DS5_Bridge` (`DS5Bridge`) | **`Katkat95/DS5_Bridge`** |
| :--- | :---: | :---: |
| **Bascule automatique de profil par jeu** | Réglages manuels / globaux | **Intégrée & Automatique** (moniteur passif `PROCESS_QUERY_LIMITED_INFORMATION` + application/restauration instantanée) |
| **Catalogue de presets calibrés** | — | **2 064 presets calibrés** (125 DualSense natifs + 1 939 calibrés par genre) + **6 modèles par genre** |
| **Mode Silencieux intelligent (`quietMode`)** | — | **`quietMode` par jeu** (supprime le souffle du haut-parleur au repos sur les titres non natifs) |
| **Scanner Steam & multi-disques** | — | **Scanner automatique `libraryfolders.vdf` & `.exe` multi-disques** avec cache de bannières |
| **Mises à jour distantes du catalogue** | — | **Mise à jour offline-first** (`presets-manifest.json` + SHA-256 + protection des profils personnalisés) |
| **Haptique audio & DSP haut-parleur** | Inclus | Inclus + `speaker_dsp.h` & optimisation Cortex-M33 `FPSCR.FZ` |
| **Interface & Traductions** | Multi-thèmes (9 langues) | **Thème sombre unifié** — utilitaire épuré (9 langues) |
| **Licence** | `AGPL-3.0-only` | `AGPL-3.0-only` |

### Démarrage rapide

#### Prérequis matériels

- **Carte microcontrôleur :** Raspberry Pi **Pico 2 W** (ou **Waveshare RP2350B-Plus-W**)
- **Manette :** Sony **DualSense** ou **DualSense Edge**
- **Câble / Adaptateur :** Câble **USB-A / USB-C vers Micro-B compatible données** (ou adaptateur OTG/dock) pour relier le Pico 2 W à votre PC, **dock Steam Deck** ou dock **ASUS ROG Ally**
- **Système hôte :** **Windows 10 / 11 (x64)** pour l'application Companion complète (`AudioHelper` WASAPI), ou **SteamOS / Bazzite / Linux**, **macOS** et **Android (USB-C OTG)** en mode plug-and-play autonome (avec le socle Companion Lite pour Linux & macOS)

#### Installation en 4 étapes

1. **Flasher le firmware (`DS5-Bridge-Firmware-v<version>.uf2`)**
   - Téléchargez `DS5-Bridge-Firmware-v<version>.uf2` (Pico 2 W) ou `DS5-Bridge-Firmware-Waveshare-v<version>.uf2` (Waveshare RP2350B-Plus-W) depuis **GitHub Releases**.
   - **Première installation (manuelle) :** maintenez le bouton **`BOOTSEL`** de votre carte (Pico 2 W ou Waveshare RP2350B-Plus-W) tout en la branchant en USB à votre ordinateur (Windows, macOS ou Linux) avec un **câble USB compatible données**.
   - Relâchez **`BOOTSEL`** dès que le lecteur amovible **`RP2350`** apparaît, puis glissez-déposez simplement le fichier `.uf2` dedans. La carte flashe et redémarre automatiquement. *(Les mises à jour suivantes peuvent aussi se faire en un clic depuis l'app Companion Windows.)*

2. **Appairer votre DualSense au pont**
   - Appuyez brièvement une fois sur **`BOOTSEL`** et attendez ~1 seconde l'ouverture de la fenêtre d'appairage Bluetooth.
   - Sur votre manette éteinte, maintenez **`PS + Create`** pendant **3 secondes** jusqu'à ce que la barre lumineuse clignote rapidement en bleu.
   - Patientez quelques secondes : la manette s'appaire directement au Pico 2 W (ne l'appairez pas dans les paramètres Bluetooth de Windows).

3. **Utiliser selon votre plateforme**
   - **Windows 10 / 11 (Companion complète) :** Téléchargez et exécutez l'installateur ou l'archive portable Windows depuis **GitHub Releases**, puis ouvrez `DS5 Bridge.exe`. Vérifiez l'état du pont dans **Vue d'ensemble**, puis lancez un scan de bibliothèque dans **Profils de jeux** pour associer automatiquement vos jeux.
   - **Linux / SteamOS (Plug & Play + Companion Lite) :**
     - Branchez le pont RP2350 appairé sur votre PC ou **dock Steam Deck** : il fonctionne immédiatement comme une DualSense filaire grâce aux 2 profils en flash (**double-clic `BOOTSEL`** ou **`PS + Pavé tactile` 2,5 s** pour basculer).
     - **Companion Lite** optionnelle (gestion du dongle, profils, LED, flash UF2 via `libusb`, sans audio-haptique WASAPI) : téléchargez **`DS5-Bridge-Companion-Lite-v1.3.1-linux-x86_64.AppImage`** depuis **GitHub Releases**, vérifiez que `libusb` est installé (`sudo apt install libusb-1.0-0` sous Debian/Ubuntu), rendez le fichier exécutable et installez les règles udev :
       ```bash
       sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/
       sudo udevadm control --reload-rules && sudo udevadm trigger
       chmod +x DS5-Bridge-Companion-Lite-v1.3.1-linux-x86_64.AppImage
       ```
   - **macOS (Plug & Play + Companion Lite) :**
     - Branchez le pont RP2350 appairé sur votre Mac (câble données / adaptateur USB-C) : macOS le reconnaît nativement comme une DualSense filaire (Steam, jeux natifs, Remote Play, émulateurs).
     - **Companion Lite** optionnelle : téléchargez le **`.dmg`** depuis **GitHub Releases** (compilé automatiquement via CI). Tant que les builds ne sont pas notarisés Apple, faites un clic droit → **Ouvrir** au premier lancement (ou `xattr -dr com.apple.quarantine "/Applications/DS5 Bridge.app"`).
   - **Android (USB-C OTG Plug & Play) :**
     - Reliez le pont RP2350 appairé à votre smartphone ou tablette via un **adaptateur USB-C OTG compatible données**. Il s'énumère en DualSense filaire standard sur les versions d'Android, jeux et émulateurs compatibles (aucune application Companion requise ni disponible sur Android).

4. **Désactiver Steam Input dans Steam**

> [!IMPORTANT]
> **Désactivez Steam Input** sur les jeux compatibles DualSense :
> Dans Steam → Clic droit sur le jeu → **Propriétés** → **Contrôleur** → sélectionnez **Désactiver Steam Input**.
> Si Steam Input reste activé, Steam intercepte la manette et masque les gâchettes adaptatives natives, l'haptique audio USB et les retours spécifiques au jeu.

### Fonctionnalités clés

#### 2 064 profils calibrés & bascule automatique par jeu
L'application Companion surveille passivement les processus de jeu actifs (`PROCESS_QUERY_LIMITED_INFORMATION` uniquement — zéro injection DLL, zéro pilote noyau), applique le profil correspondant au lancement et restaure votre configuration de base à la fermeture :
- **125 jeux PC DualSense natifs :** persona `dualsense`, gâchettes adaptatives actives, audio USB 48 kHz + haptique activés et `quietMode` désactivé. Le jeu pilote ses propres effets en temps réel tandis que DS5 Bridge applique vos plafonds d'intensité et zones mortes radiales.
- **1 939 jeux calibrés par genre :** sélection automatique du persona (`DualSense`, `DS4` ou `Xbox 360`), gâchettes adaptatives à `0 %` pour éviter toute résistance parasite, zones mortes radiales adaptées au genre (FPS, Course, Action/Souls-like, Combat, JRPG, etc.) et **mode silencieux** intelligent (`quietMode`) pour supprimer le souffle du haut-parleur sur les titres sans flux audio manette.
- **Mises à jour hors-ligne par défaut :** synchronisation optionnelle du catalogue via `presets-manifest.json` avec vérification **SHA-256** et fusion hiérarchique préservant vos profils personnalisés.

#### Audio USB 48 kHz, haptique & double profil matériel en flash
- **Audio & haptique sans fil :** USB Audio Class 2.0 (4 canaux 48 kHz) haut-parleur + haptique, downmix WASAPI `5.1/7.1 + LFE` (`44,1–384 kHz`), limiteur *Soft-Knee*, watchdog haptique matériel `175 ms` et DSP haut-parleur dédié (`speaker_dsp.h`).
- **2 profils en flash & raccourcis manette :** Basculez instantanément entre le **Profil 1 (PC Windows)** et le **Profil 2 (Steam Deck Dock)** par **double-clic sur `BOOTSEL`** ou **`PS + Pavé tactile` (2,5 s)**, et ajustez le gain haut-parleur/haptique à la volée avec **`Mute + D-Pad Haut / Bas`**.
- **Contrôle complet :** `StatusPillsBanner` avec pastilles cliquables et Mode Silencieux temporaire, zones mortes radiales indépendantes, remappage des boutons, raccourcis (`PS` / `LFN` / `RFN`), Wake-on-LAN et souris de secours matérielle opt-in (`OFF` par défaut, zéro macro).

### FAQ complète & guides détaillés

Vous cherchez des guides pas à pas et du dépannage pour **Windows**, **Linux / SteamOS**, **Steam Deck docké**, **ASUS ROG Ally** (Windows / Armoury Crate & SteamOS/Bazzite), **macOS**, **Android (USB-C OTG)**, **Companion Lite**, le **routage audio HDMI/TV** ou les **règles `AGPL-3.0`** ?

- 👉 **[Consulter la FAQ complète — English & Français (FAQ.md)](./FAQ.md)**
- 🛠️ **[Architecture Companion Lite (macOS / Linux / SteamOS)](./docs/companion-lite-macos-linux.md)**

### Aperçu du support multiplateforme

| Plateforme | Dongle RP2350 (Plug & Play) | Application Companion | Notes |
| :--- | :---: | :---: | :--- |
| **Windows 10 / 11** | **Complet** | **Complète** (`DS5 Bridge.exe` + `AudioHelper`) | Audio-haptique WASAPI, +2 000 presets calibrés, détection auto des jeux, mises à jour UF2 en un clic. |
| **SteamOS / Linux** | **Complet** | **Socle Lite** (`libusb` / `AppImage`) | 2 profils en flash prêts à l'emploi ; règles udev sans `sudo` dans [`tools/linux/99-ds5-bridge.rules`](./tools/linux/99-ds5-bridge.rules). |
| **macOS** | **Complet** | **Socle Lite** (`libusb` / `dmg`) | Énumération DualSense filaire native ; voir [`docs/companion-lite-macos-linux.md`](./docs/companion-lite-macos-linux.md). |
| **Android (USB-C OTG)** | **Pris en charge** | — | Fonctionne comme une DualSense filaire selon la version d'Android, les jeux et les émulateurs. |

### Matrice de compatibilité matérielle & limites

| Matériel / Scénario | Prise en charge & comportement | Notes & limites |
| :--- | :--- | :--- |
| **Sony DualSense vs DualSense Edge** | **Support complet (les deux)** | **DualSense :** gâchettes adaptatives natives, haptique HD, haut-parleur, pavé tactile, jack 3,5 mm. **DualSense Edge :** ajoute le persona USB natif `dualsense-edge`, les palettes arrière (`LB/RB`) et les boutons `Fn1/Fn2` (raccourcis `LFN`/`RFN`). |
| **Manettes PS5 tierces** | **Partiel / non garanti** | Les entrées HID de base peuvent fonctionner selon le fabricant, mais l'audio L2CAP propriétaire Sony, l'haptique HD et les gâchettes adaptatives ne sont **pas garantis**. |
| **Jack 3,5 mm en Bluetooth** | **Pris en charge via le pont** | Contrairement au Bluetooth natif de Windows (où le jack est désactivé), DS5 Bridge achemine l'audio USB 48 kHz sans fil vers la prise jack de la manette. Soumis à la bande passante audio L2CAP Bluetooth et au `quietMode`. |
| **Câble USB-C données vs charge uniquement** | **Câble données obligatoire** | Un câble USB **compatible données** est indispensable pour flasher/connecter le RP2350 (et pour appairer/relier la DualSense en filaire). Un câble charge uniquement alimente la carte sans énumérer les interfaces HID ou Audio. |
| **Bascule PS5 ↔ `DS5_Bridge`** | **Ré-appairage manuel requis** | La DualSense ne mémorise qu'un seul hôte Bluetooth actif à la fois. Pour revenir sur **PS5**, branchez la manette en USB-C données sur la PS5 et appuyez sur **`PS`**. Pour revenir sur **`DS5_Bridge`**, appuyez une fois sur **`BOOTSEL`** sur le Pico 2 W puis maintenez **`PS + Create`** (3 s) sur la manette éteinte. |

### Mode Portable, Topologie USB & Audio Exclusif

- **Mode Portable (`./data` / `portable.flag`) :** Créez un fichier `portable.flag` ou un dossier `data/` à côté de `DS5 Bridge.exe` pour stocker localement vos profils, sauvegardes (`3` auto-backups max, vérification d'espace libre `>= 5 Mo`), journaux rotatifs anonymisés (`512 Ko` / `500` lignes) et cache de presets au lieu d'`%AppData%`. Extrayez toujours complètement l'archive `.zip` avant le lancement.
- **Docks USB-C, cartes d'acquisition USB 3.x & interférences USB 3.0 vs `2,4 GHz` :**
  - Branchez le pont RP2350 de préférence sur un port **USB 2.0** direct de la carte mère ou un **dock USB-C** correctement blindé.
  - Éloignez physiquement le Pico 2 W des ports **USB 3.0** non blindés, des **cartes de capture USB 3.x** et des récepteurs **`2,4 GHz`** — les signaux USB 3.0 émettent un bruit RF large bande autour de `2,4 GHz` pouvant dégrader la latence/stabilité audio Bluetooth, et les cartes de capture USB 3.x à fort débit peuvent entrer en contention sur le contrôleur hôte.
- **Reprise après `WASAPI Exclusive Mode` / ASIO (`WasapiResilienceGuard`) :**
  - Lorsqu'un jeu, un DAW ou un pilote ASIO verrouille le périphérique audio en **mode exclusif WASAPI** (`AUDCLNT_E_DEVICE_IN_USE` / `AUDCLNT_E_EXCLUSIVE_MODE_NOT_ALLOWED`), `AudioHelper` met proprement la capture en pause (affiché dans `StatusPillsBanner`) sans toucher aux sorties audio HDMI/DisplayPort protégées, et **reprend automatiquement** dès la fin de la session exclusive.

### Sécurité, SmartScreen, Faux Positifs Antivirus & SHA-256

Les binaires portables open source non signés et les utilitaires autonomes `.NET 9.0` (`DS5 Bridge.exe`, `AudioHelper.exe`) ne disposent pas de certificat Authenticode commercial et peuvent déclencher **Windows Defender SmartScreen** (*Windows a protégé votre ordinateur*) ou des **faux positifs heuristiques d'antivirus**.
- **SmartScreen :** Vérifiez l'empreinte SHA-256 par rapport au fichier `SHA256SUMS.txt` publié avec la [release GitHub `v1.3.1`](https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.1), puis cliquez sur **Informations complémentaires** → **Exécuter quand même**.
- **Heuristiques antivirus :** Si votre antivirus signale l'archive `.zip` portable ou `AudioHelper`, contrôlez d'abord le condensat SHA-256 ; s'il correspond au fichier `SHA256SUMS.txt` produit par le build CI de la release `v1.3.1`, vous pouvez ajouter une exclusion de dossier en toute sécurité.
- **Vérifier l'intégrité SHA-256 (PowerShell) :**

```powershell
Get-FileHash .\DS5-Bridge-Companion-Setup-v1.3.1.exe -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Companion-Portable-v1.3.1-win32-x64.zip -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Firmware-v1.3.1.uf2 -Algorithm SHA256
Get-FileHash .\DS5-Bridge-Firmware-Waveshare-v1.3.1.uf2 -Algorithm SHA256
```

> [!NOTE]
> Les empreintes SHA-256 officielles des artefacts `v1.3.1` (`DS5-Bridge-Companion-Setup-v1.3.1.exe`, `DS5-Bridge-Companion-Portable-v1.3.1-win32-x64.zip`, `DS5-Bridge-Firmware-v1.3.1.uf2` et `DS5-Bridge-Firmware-Waveshare-v1.3.1.uf2`) sont générées et vérifiées automatiquement par le workflow CI de release et publiées dans `SHA256SUMS.txt` sur la page de la [release GitHub `v1.3.1`](https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.3.1).

<details>
<summary>Référence développeur & structure du dépôt</summary>

Consultez [docs/development.md](docs/development.md) pour la configuration de la chaîne d'outils RP2350 et les presets CMake.

```bash
cd companion
npm install
npm run presets:export   # Exporte presets-manifest.json & presets-catalog.json avec SHA-256
npm run typecheck        # Vérifie les types TypeScript (main + renderer)
npm run localize:check   # Valide les catalogues de traduction (9 langues)
npm run test:companion   # Exécute la suite de tests Vitest (unitaires & rendu)
npm run build:app        # Compile les bundles de production (main + renderer)
```

| Chemin | Rôle |
| :--- | :--- |
| `src/main.cpp`, `src/bt.cpp` | Boucle principale RP2350, pile Bluetooth L2CAP HID et pont USB. |
| `src/audio.cpp`, `src/speaker_dsp.h` | Acquisition audio USB 48 kHz, rééchantillonnage haptique, encodage Opus et DSP. |
| `src/persona/` | Personas hôtes matériels (`dualsense`, `dualsense-edge`, `ds4`, `xusb360`). |
| `src/companion.cpp` | Protocole Vendor HID et synchronisation des réglages en temps réel. |
| `companion/` | Application Desktop Electron (`DS5 Bridge.exe`), scanner de jeux et `AudioHelper`. |

</details>

### Licence & Remerciements (FR)

Ce dépôt est distribué sous licence **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. Voir [LICENSE](LICENSE) et [NOTICE](NOTICE).

- **[SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge)** (`DS5Bridge`, `AGPL-3.0-only`) — architecture principale du pont matériel RP2350, pile audio/haptique USB, Wake-on-LAN et base de l'application Companion.
- **[awalol/DS5Dongle](https://github.com/awalol/DS5Dongle)** — projet open source fondateur du pont sans fil DualSense.
- **Ressources tierces :** illustrations DualSense adaptées depuis [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack) ; police Inter Variable sous licence SIL OFL 1.1.
- **Modifications, catalogue calibré, mise à jour distante des presets & extensions Companion :** Copyright (c) 2026 **Katkat95**.
