[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# Changelog

All notable changes to **DS5 Bridge** are documented in this file.  
Toutes les modifications notables apportées à **DS5 Bridge** sont documentées dans ce fichier.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).  
Ce fichier suit le format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et ce projet respecte la gestion sémantique de version ([SemVer](https://semver.org/lang/fr/)).

---

## English

### [Unreleased]

#### Added
- **Controller Profile Switch Shortcut (`PS + Touchpad`, 2.5 s)**: Toggle between Hardware Profile 1 (PC Windows) and Hardware Profile 2 (Steam Deck Dock) directly from the controller with a 3-blink profile LED confirmation and brief classic rumble pulse, while keeping `BOOTSEL` double-click.
- **On-the-Fly Gain Adjustment (`Mute + D-Pad Up / Down`)**: Step speaker gain (`±10%`) when speaker audio is active (Profile 1 outside quiet mode) or haptics gain (`±20%`) when quiet mode or Profile 2 is active, deferring the plain `Mute` action to release so volume adjustments do not toggle mic mute or quiet mode.
- **Game Profiles Quick Filters, Catalog Reset & Live Feedback Tester**: Filter profiles by status (`All`, `Installed`, `DualSense Native`, `Genre Calibrated`, `Customized`), reset `userCustomized` preset profiles back to catalog defaults while preserving linked executable/app ID/banner, and test adaptive triggers & haptics directly from the profile editor.
- **Enriched System Tray**: Display current host persona and active game profile in the tray tooltip, with quick toggles for Quiet Mode (`Audio Off`) and Hardware Profile (`PC Windows` / `Steam Deck Dock`) in the context menu (`CommandSetQuietMode` / `CommandSetHardwareProfile`).

#### Changed
- **Audio-Aware Bluetooth Inactivity Sleep**: Keep the Bluetooth inactivity timer reset while an active audio/haptics stream (`audio_recent()`) is running so idle disconnect only triggers when both controller inputs and audio are idle.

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

#### Ajouté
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

[Unreleased]: https://github.com/Katkat95/DS5_Bridge/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Katkat95/DS5_Bridge/releases/tag/v1.0.0
