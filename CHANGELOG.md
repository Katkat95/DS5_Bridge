[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# Changelog

All notable changes to **DS5 Bridge** are documented in this file.  
Toutes les modifications notables apportées à **DS5 Bridge** sont documentées dans ce fichier.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).  
Ce fichier suit le format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et ce projet respecte la gestion sémantique de version ([SemVer](https://semver.org/lang/fr/)).

---

## English

### [Unreleased]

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

### [Unreleased]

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
  - Filtres rapides (`All`, `Installed`, `DualSense Native`, `Genre Calibrated`, `Customized`), restauration catalogue conservant exécutable/App ID/bannière, et testeur gâchettes/haptique en direct.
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

[Unreleased]: https://github.com/Katkat95/DS5_Bridge/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/Katkat95/DS5_Bridge/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.0.0
