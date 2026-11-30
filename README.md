<div align="center">

<img src="assets/controllers/ds5-bridge_mark.png" width="140" alt="DS5 Bridge" />

# DS5 Bridge

**Pont matériel sans fil DualSense & DualSense Edge sur Raspberry Pi Pico 2 W (RP2350)**

*Gâchettes adaptatives USB natives, audio 48 kHz & haptique sans câble, double profil matériel en flash et catalogue de 90 profils calibrés — 100 % open source et hors-ligne.*

<p>
  <img src="https://img.shields.io/badge/Mat%C3%A9riel-RP2350%20%2F%20Pico%202%20W-2563eb?style=flat-square" alt="Matériel : RP2350 / Pico 2 W" />
  <img src="https://img.shields.io/badge/Plateformes-Windows%20%C2%B7%20SteamOS%20%C2%B7%20Linux-0ea5e9?style=flat-square" alt="Plateformes : Windows, SteamOS, Linux" />
  <img src="https://img.shields.io/badge/Profils-90%20Calibr%C3%A9s-7c3aed?style=flat-square" alt="Profils : 90 Calibrés" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licence-AGPL--3.0-10b981?style=flat-square" alt="Licence : AGPL-3.0" /></a>
</p>

[Présentation](#présentation) · [Comparatif](#pourquoi-ds5-bridge-) · [Démarrage rapide](#démarrage-rapide) · [Fonctionnalités](#fonctionnalités-clés) · [FAQ complète](./FAQ.md)

</div>

---

## Présentation

**DS5 Bridge** transforme un **Raspberry Pi Pico 2 W** (ou une carte **Waveshare RP2350B-Plus-W**) en un **récepteur USB matériel dédié** pour votre manette Sony **DualSense** ou **DualSense Edge**.

La manette se connecte en Bluetooth directement au microcontrôleur RP2350, et non à votre PC ou console. Côté hôte, la carte se présente comme une véritable manette **DualSense filaire USB** (avec prise en charge de l'audio USB 48 kHz, du haut-parleur intégré, du retour haptique audio et des gâchettes adaptatives natives), sans nécessiter de pilote noyau virtuel tiers.

```text
┌──────────────────────────┐        Bluetooth        ┌───────────────────────────────┐        USB HID + Audio 48 kHz        ┌────────────────────────────────────┐
│  DualSense / Edge        │ ◄─────────────────────► │  Raspberry Pi Pico 2 W        │ ◄──────────────────────────────────► │  PC Windows · Steam Deck Dock ·    │
│  (Sans fil, 1000 Hz)     │   L2CAP HID + Haptique  │  (RP2350 · 2 profils flash)   │   Énumération USB native (0 pilote)  │  Linux Desktop (Plug & Play)       │
└──────────────────────────┘                         └───────────────────────────────┘                                      └────────────────────────────────────┘
                                                                    ▲
                                                                    │ USB Vendor HID (optionnel, Windows)
                                                     ┌──────────────┴──────────────┐
                                                     │  DS5 Bridge.exe +           │
                                                     │  AudioHelper (WASAPI)       │
                                                     │  90 profils auto par jeu    │
                                                     └─────────────────────────────┘
```

> [!NOTE]
> Sur **Steam Deck (SteamOS)** et **Linux**, le pont fonctionne de manière **100 % autonome** dès le branchement USB grâce aux profils stockés dans la mémoire flash du RP2350 — aucun logiciel compagnon n'est requis.

---

## Pourquoi DS5 Bridge ?

| Critère | DS5 Bridge (Pont RP2350 + Companion) | Bluetooth natif Windows | Câble USB-C direct | Logiciels tiers PC (ex. DSX / DualSenseX) |
| :--- | :---: | :---: | :---: | :---: |
| **Sans fil avec gâchettes adaptatives USB natives** | **Oui (natif USB)** | Partiel / dépendant des jeux | Non (filaire) | Émulé (souvent limité) |
| **Audio USB 48 kHz + haut-parleur + haptique audio sans câble** | **Oui (4 canaux 48 kHz)** | Non | Oui (filaire) | Non |
| **Zéro pilote noyau virtuel (ViGEmBus / HidHide)** | **Oui (0 pilote noyau)** | Oui | Oui | Non (pilotes virtuels, risque anti-triche / double saisie) |
| **Autonomie matérielle (2 profils flash + bascule `BOOTSEL` / `PS + Mute`)** | **Oui** | Non | Non | Non |
| **Multi-plateforme (Windows + Steam Deck docké + Linux sans logiciel)** | **Oui (Plug & Play)** | Limité | Oui (filaire) | Windows uniquement |
| **Catalogue intégré (90 profils : 43 natifs + 47 calibrés) + mode silencieux** | **Oui** | Non | Non | Configuration manuelle |
| **Modèle open source (`AGPL-3.0`), hors-ligne, sans télémétrie ni DRM** | **Oui (100 % libre)** | Propriétaire OS | — | Logiciel propriétaire / payant |

---

## Démarrage rapide

### Matériel requis

- **Carte microcontrôleur :** Raspberry Pi **Pico 2 W** (ou **Waveshare RP2350B-Plus-W**)
- **Manette :** Sony **DualSense** ou **DualSense Edge**
- **Câble / adaptateur :** Câble **USB-A / USB-C vers Micro-B** compatible données (ou adaptateur OTG) pour relier le Pico 2 W au PC ou au dock du Steam Deck
- **Système hôte :** Windows 10 / 11 (x64) pour l'application Companion, ou SteamOS / Linux en mode autonome

### Mise en route en 4 étapes

1. **Flasher le firmware (`ds5-bridge-pico2w.uf2`)**
   - Récupérez `ds5-bridge-pico2w.uf2` depuis la page **GitHub Releases**.
   - Maintenez le bouton **`BOOTSEL`** du Pico 2 W enfoncé tout en le branchant en USB au PC.
   - Relâchez **`BOOTSEL`** lorsqu'un lecteur nommé **`RP2350`** apparaît, puis copiez-y le fichier `.uf2`. La carte redémarre automatiquement.

2. **Appairer la DualSense au pont**
   - Effectuez un appui bref sur **`BOOTSEL`** (environ 1 seconde d'attente pour ouvrir la fenêtre d'appairage).
   - Sur la manette, maintenez **`PS + Create`** pendant **3 secondes** jusqu'au clignotement bleu rapide de la barre lumineuse.
   - La manette s'appaire directement au Pico 2 W (ne l'appairez pas dans les paramètres Bluetooth de Windows).

3. **Installer et lancer `DS5 Bridge.exe` (Windows)**
   - Téléchargez et lancez l'installateur ou l'archive Windows depuis **GitHub Releases**, puis ouvrez `DS5 Bridge.exe`.
   - Vérifiez l'état du pont dans l'onglet **Overview**, puis lancez un scan de bibliothèque dans **Game Profiles** pour associer automatiquement vos jeux.

4. **Désactiver Steam Input dans Steam**

> [!IMPORTANT]
> **Désactivez Steam Input** sur vos jeux compatibles DualSense :
> Dans Steam → Clic droit sur le jeu → **Propriétés** → **Contrôleur** → sélectionnez **Désactiver Steam Input**.
> Si Steam Input reste activé, Steam intercepte la manette et masque les gâchettes adaptatives natives, l'audio haptique USB et les retours spécifiques du jeu.

---

## Fonctionnalités clés

### Catalogue de 90 profils calibrés & bascule automatique par jeu
L'application Companion détecte en temps réel les jeux lancés, applique le profil adapté et restaure votre configuration de base à la fermeture :
- **43 jeux DualSense natifs :** mode `dualsense`, gâchettes adaptatives actives, audio USB 48 kHz + haptique activés, mode silencieux désactivé. Le jeu pilote directement ses effets en temps réel pendant que le pont applique vos bornes d'intensité et zones mortes.
- **47 jeux calibrés par genre :** sélection automatique du persona (`DualSense`, `DS4` ou `Xbox 360`), gâchettes libres à `0 %` pour éviter toute résistance parasite, zones mortes radiales adaptées au genre (FPS, Course, Action/Souls-like, Combat, JRPG…) et **mode silencieux intelligent** (`quietMode`) pour supprimer tout souffle sur les jeux sans flux audio manette.
- **Mises à jour hors-ligne par défaut :** synchronisation optionnelle via `presets-manifest.json` avec vérification **SHA-256** et fusion hiérarchique préservant toujours vos profils personnalisés.

### Audio USB 48 kHz, haptique & double profil matériel
- **Audio & Haptique sans câble :** flux USB Audio Class 2.0 (4 canaux 48 kHz), haut-parleur manette avec DSP dédié (`speaker_dsp.h`), encodage Opus optimisé RP2350, micro duplex et miroir WASAPI via `AudioHelper`.
- **2 profils embarqués en flash :** basculez instantanément entre le **Profil 1 (PC Windows)** et le **Profil 2 (Steam Deck Dock)** par un double-clic sur **`BOOTSEL`** ou via le raccourci manette configuré (**`PS + Mute`**).
- **Contrôle complet :** zones mortes radiales indépendantes, remapping des touches, raccourcis par accords (`PS` / `LFN` / `RFN`), indicateur batterie sur la barre lumineuse, Wake-on-LAN (USB / Wi-Fi 2,4 GHz) et entrée bootloader sécurisée.

---

## FAQ complète & guides détaillés

Vous cherchez des instructions pas-à-pas pour le **Steam Deck docké**, **Linux Desktop**, la **gestion du son TV/HDMI sous SteamOS**, le **dépannage audio/Steam Input** ou les règles de **personnalisation sous licence AGPL-3.0** ?

👉 **[Consulter la FAQ complète (FAQ.md)](./FAQ.md)**

---

<details>
<summary>Référence développeur & structure du dépôt</summary>

Consultez [docs/development.md](docs/development.md) pour la configuration de la chaîne de compilation firmware RP2350 et les presets CMake.

```bash
cd companion
npm install
npm run presets:export   # Exporte presets-manifest.json & presets-catalog.json avec SHA-256
npm run typecheck        # Vérification TypeScript (main + renderer)
npm run localize:check   # Validation des catalogues de traduction (9 langues)
npm run test:companion   # Suite de tests Vitest
npm run build:app        # Build de production main + renderer
```

| Chemin | Rôle |
| :--- | :--- |
| `src/main.cpp`, `src/bt.cpp` | Boucle principale RP2350, pile Bluetooth L2CAP HID et pont USB. |
| `src/audio.cpp`, `src/speaker_dsp.h` | Ingestion audio USB 48 kHz, rééchantillonnage haptique, encodage Opus et DSP. |
| `src/persona/` | Émulation matérielle (`dualsense`, `dualsense-edge`, `ds4`, `xusb360`). |
| `src/companion.cpp` | Protocole HID vendeur et synchronisation des paramètres en temps réel. |
| `companion/` | Application Desktop Electron (`DS5 Bridge.exe`), scanner de bibliothèque et `AudioHelper`. |

</details>

## Licence & Crédits

Ce dépôt est distribué sous licence **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. Voir [LICENSE](LICENSE) et [NOTICE](NOTICE).

- **[SundayMoments/DS5_Bridge](https://github.com/SundayMoments/DS5_Bridge)** (`AGPL-3.0-only`) — architecture matérielle RP2350, pile audio/haptique USB, Wake-on-LAN et base Companion.
- **[awalol/DS5Dongle](https://github.com/awalol/DS5Dongle)** — projet fondateur du pont sans fil DualSense open source.
- **Ressources tierces :** illustrations DualSense adaptées de [AL2009man/Gamepad-Asset-Pack](https://github.com/AL2009man/Gamepad-Asset-Pack) ; police Inter Variable sous licence SIL OFL 1.1.
- **Modifications, catalogue calibré, mise à jour de profils et extensions Companion :** Copyright (c) 2026 **Katkat95**.
