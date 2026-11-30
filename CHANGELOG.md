[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# Changelog

All notable changes to **DS5 Bridge** are documented in this file.  
Toutes les modifications notables apportées à **DS5 Bridge** sont documentées dans ce fichier.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).  
Ce fichier suit le format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et ce projet respecte la gestion sémantique de version ([SemVer](https://semver.org/lang/fr/)).

---

## English

### [Unreleased]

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
