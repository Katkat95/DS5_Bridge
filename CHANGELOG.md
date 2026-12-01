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
- **6 Single Sources of Truth**: Added `AppPathsProvider` (Portable `./data` / `portable.flag` vs `%AppData%`, `.zip` temp-launch detection & path redaction), `AppStateStore` (3 clickable status pills & System Tray sync), `ProfileSelectionCoordinator` (active vs inspected profile, auto-switch pause & local Undo), `ConnectionStateService` (USB vs BT, third-party HID lock, charge-only cable, USB+BT duplicate), `LedPolicyController` (strict priority `Reset > Low Battery > Active Mode > Profile` bounded by OLED ceiling & `30–50 ms` HID smoothing), and dual battery threshold policy (mandatory `< 5%` hardware safety vs opt-in ergonomic reduction).
- **Battery, Profile Integrity & Concurrent I/O**: Added `75% ↔ 80%` UI battery hysteresis, sanitized JSON profile import/export with schema clamping & anonymized clipboard summary, `BackupManager` (`>= 5 MB` free space check, pre-restore rollback point, 3-backup rotation), `AsyncMutex` (`SemaphoreSlim(1, 1)` equivalent), atomic writes, and `.corrupt` quarantine.
- **Updates, Auto-Detection & Lifecycle**: Added opt-in GitHub Release checker (`5 s` timeout, `SHA-256` verification, `>= 5 MB` free space, strictly offline mode), `3`-attempt UF2 write retries on `RPI-RP2`, emulator ROM title priority (`RetroArch`, `PCSX2`, `Dolphin`, `DuckStation`, `PPSSPP`), streaming prefix cleanup (`Moonlight`, `Parsec`, `Steam Link`), `ApplicationFrameHost.exe` handling, GPU overlay/utility filtering, anti-Focus-Flicker retention (`FocusRetentionTracker`), Unicode/Roman numeral search normalization, and off-screen window bounds clamping.
- **RP2350 Firmware, `AudioHelper` `.NET 9.0` & Diagnostics**: Added `175 ms` hardware haptics safety watchdog (`HapticsWatchdog`), USB audio ring-buffer clock-drift servo (`ClockDriftServo`), `2.5 s` Flash write debouncer (`FlashWriteDebouncer`), full mechanical reset payload (`controller_output_policy_render_full_reset_payload`), `5.1/7.1 + LFE` downmix, `44.1–384 kHz` sample rate support, `27.5 Hz` subsonic HPF, soft-knee limiter, bounded `25 ms` drop-oldest ring buffer, passive `PROCESS_QUERY_LIMITED_INFORMATION` foreground detector, `WasapiResilienceGuard` (`Exclusive Mode` recovery & display audio protection), and `512 KB / 500-line` anonymized rotating logger.
- **Ergonomics & Opt-In Hardware Backup Mouse**: Redesigned `StatusPillsBanner` with 3 clickable status pills & temporary Quiet Mode toggle, and pure hardware HID backup mouse controller (`PS + R3` or `Mute + R3` 2 s hold, `OFF` by default, zero macros).
- **Controller Hardware Profile Shortcut (`PS + Touchpad`, 2.5 s)**: Switch between Hardware Profile 1 (Windows PC) and Hardware Profile 2 (Steam Deck Dock) directly from the controller with 3-flash LED confirmation and brief rumble pulse, alongside the physical `BOOTSEL` double-click.
- **On-the-Fly Volume / Haptics Shortcut (`Mute + D-Pad Up / Down`)**: Stepwise adjustment of speaker gain (`±10%`) when speaker audio is active (Profile 1 outside Quiet Mode) or haptic gain (`±20%`) in Quiet Mode / Profile 2, deferring single `Mute` click to release to avoid accidental toggles.
- **Profile Quick Filters, Catalog Restore & Live Tester**: Filter games by status (`All`, `Installed`, `DualSense Native`, `Genre Calibrated`, `Customized`), restore a `userCustomized` profile back to catalog defaults while preserving linked executable, App ID, and banner, and test adaptive triggers and haptics live from the editor.
- **Enhanced System Tray Menu**: Displays the active persona and game in the tray tooltip, with quick toggles for `Quiet Mode` and hardware profile (`PC Windows` / `Steam Deck Dock`) via `CommandSetQuietMode` / `CommandSetHardwareProfile`.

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
- **6 sources de vérité uniques** : ajout de `AppPathsProvider` (Mode Portable `./data` / `portable.flag` vs `%AppData%`, détection lancement depuis `.zip` non extrait & assainissement des chemins), `AppStateStore` (3 pastilles d'état cliquables & synchro System Tray), `ProfileSelectionCoordinator` (profil actif vs inspecté, pause bascule auto & Undo local), `ConnectionStateService` (USB vs BT, verrouillage HID tiers, câble charge uniquement, doublon USB+BT), `LedPolicyController` (priorité stricte `Reset > Batterie faible > Mode actif > Profil` bornée par plafond OLED & lissage HID `30–50 ms`) et double seuil batterie (`< 5 %` sécurité matérielle vs réduction ergonomique opt-in).
- **Batterie, Intégrité des profils & Concurrence E/S** : lissage batterie UI (`75 % ↔ 80 %`), import/export JSON assaini avec bornage de schéma & résumé anonymisé presse-papiers, `BackupManager` (espace libre `>= 5 Mo`, point de repli pré-restauration, rotation `3` backups max), `AsyncMutex` (`SemaphoreSlim(1, 1)`), écritures atomiques et quarantaine `.corrupt`.
- **Mises à jour, Auto-détection & Cycle de vie** : vérificateur GitHub Releases opt-in (timeout `5 s`, vérification `SHA-256`, espace libre `>= 5 Mo`, mode strictement hors-ligne), réessai écriture UF2 (`3` tentatives sur `RPI-RP2`), priorité titre ROM émulateurs (`RetroArch`, `PCSX2`, `Dolphin`, `DuckStation`, `PPSSPP`), nettoyage préfixes streaming (`Moonlight`, `Parsec`, `Steam Link`), gestion `ApplicationFrameHost.exe`, filtrage overlays GPU/utilitaires, rétention anti-Focus-Flicker (`FocusRetentionTracker`), recherche tolérante Unicode/chiffres romains et correction coordonnées fenêtre hors-écran.
- **Firmware RP2350, `AudioHelper` .NET 9.0 & Diagnostic** : watchdog haptique matériel `175 ms` (`HapticsWatchdog`), asservissement doux *ring-buffer* audio USB (`ClockDriftServo`), debounce écritures Flash `2,5 s` (`FlashWriteDebouncer`), trame complète de remise à zéro mécanique (`controller_output_policy_render_full_reset_payload`), downmix `5.1/7.1 + LFE`, support `44,1–384 kHz`, filtre subsonique `27,5 Hz`, limiteur *Soft-Knee*, tampon borné `25 ms` (*drop-oldest*), détecteur passif `PROCESS_QUERY_LIMITED_INFORMATION`, `WasapiResilienceGuard` (reprise `Exclusive Mode` & protection sorties HDMI/DP) et journal rotatif anonymisé `512 Ko / 500 lignes`.
- **Ergonomie & Souris de secours matérielle opt-in** : refonte du bandeau `StatusPillsBanner` avec 3 pastilles cliquables & bascule Mode Silencieux temporaire, et contrôleur souris HID matériel pur (`PS + R3` ou `Mute + R3` 2 s, `OFF` par défaut, zéro macro).
- **Raccourci manette de bascule de profil matériel (`PS + Pavé tactile`, 2,5 s)** : bascule entre le Profil matériel 1 (PC Windows) et le Profil matériel 2 (Steam Deck Dock) directement depuis la manette avec confirmation LED à 3 flashs et brève impulsion rumble, tout en conservant le double-clic physique `BOOTSEL`.
- **Réglage rapide du volume / haptique à la volée (`Mute + D-Pad Haut / Bas`)** : ajuste par paliers le gain haut-parleur (`±10 %`) lorsque l'audio haut-parleur est actif (Profil 1 hors mode silencieux) ou le gain haptique (`±20 %`) en mode silencieux / Profil 2, avec report du clic simple `Mute` au relâchement pour éviter toute bascule involontaire.
- **Filtres rapides, restauration catalogue & testeur en direct dans les profils de jeux** : filtrage par statut (`All`, `Installed`, `DualSense Native`, `Genre Calibrated`, `Customized`), réinitialisation d'un profil `userCustomized` vers le catalogue en conservant l'exécutable, l'App ID et la bannière liés, et test en direct des gâchettes adaptatives et du retour haptique depuis l'éditeur.
- **Menu System Tray enrichi** : affichage du persona courant et du jeu actif dans l'infobulle du tray, avec bascules rapides du mode silencieux (`Quiet Mode`) et du profil matériel (`PC Windows` / `Steam Deck Dock`) via les nouvelles commandes HID `CommandSetQuietMode` / `CommandSetHardwareProfile`.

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
