[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# DS5 Bridge — FAQ (English & Français)

---

## English

Detailed guide for **Raspberry Pi Pico 2 W (RP2350)** hardware setup, **Windows PC** usage, **docked Steam Deck & ASUS ROG Ally**, **Linux / SteamOS**, **macOS**, **Android (USB-C OTG)**, **Companion Lite**, and **`AGPL-3.0`** customization rules.

### Contents (EN)

1. [Hardware, Flashing & Pairing (Pico 2 W / RP2350)](#1-hardware-flashing--pairing-pico-2-w--rp2350)
2. [Windows PC & Gaming Usage](#2-windows-pc--gaming-usage)
3. [Handhelds (Steam Deck, ASUS ROG Ally), Linux, macOS & Android](#3-handhelds-steam-deck-asus-rog-ally--linux)
4. [Repository, Releases & Customization](#4-repository-releases--customization)

---

### 1. Hardware, Flashing & Pairing (Pico 2 W / RP2350)

#### How do I flash the firmware onto the Pico 2 W in BOOTSEL mode?

1. Download **`DS5-Bridge-Firmware-v<version>.uf2`** (for Pico 2 W) or **`DS5-Bridge-Firmware-Waveshare-v<version>.uf2`** (for Waveshare RP2350B-Plus-W) from the **GitHub Releases** tab.
2. Unplug the Pico 2 W from all USB ports.
3. Hold down the physical **`BOOTSEL`** button on the board.
4. Plug the Pico 2 W into your computer using a **data-capable** USB cable (charge-only cables will not work).
5. Release **`BOOTSEL`** as soon as a removable drive named **`RP2350`** appears in your file explorer.
6. Copy `DS5-Bridge-Firmware-v<version>.uf2` (or `DS5-Bridge-Firmware-Waveshare-v<version>.uf2`) to the root of the **`RP2350`** drive. The board will reboot automatically within a few seconds.

> [!TIP]
> For future firmware updates, you can either repeat the **`BOOTSEL`** procedure or use the built-in updater in `DS5 Bridge.exe` (**System** tab), which requires physical controller confirmation before switching the board into flash mode.

#### How do I pair my DualSense / DualSense Edge to the bridge?

1. Plug the flashed Pico 2 W into your PC or console.
2. Briefly press **`BOOTSEL`** once on the Pico 2 W (do not hold it) and wait ~**1 second** for the Bluetooth pairing window to open.
3. On your powered-off controller, hold **`PS` + `Create`** together for ~**3 seconds** until the lightbar rapidly blinks blue.
4. Wait a few seconds: the controller pairs automatically to the Pico 2 W and its lightbar becomes steady.

> [!IMPORTANT]
> **Never pair the controller in Windows or Steam Deck Bluetooth settings** when using DS5 Bridge. The Bluetooth link must exist solely between the DualSense and the Pico 2 W.

#### What do the lightbar states mean?

- **Fast-blinking blue lightbar:** The DualSense is in Bluetooth pairing mode (`PS + Create`).
- **Steady blue / profile color:** The controller is connected to the RP2350 bridge and ready to play.
- **Battery indicator:** Depending on firmware settings, the lightbar can display controller battery status or be dynamically controlled by native DualSense games.
- **In `DS5 Bridge.exe` (Overview tab):** Real-time status of the USB bridge, Bluetooth connection, active hardware profile (**Profile 1** or **Profile 2**), and emulated USB persona.

#### How do I switch between Profile 1 (PC) and Profile 2 (Steam Deck Dock)?

The RP2350 firmware stores **2 complete profiles in flash memory**, each holding a USB persona (`DualSense`, `DualSense Edge`, `DS4`, `Xbox 360`), trigger/speaker levels, quiet mode, and deadzones:

| Hardware / Controller Action | Effect |
| :--- | :--- |
| **Short press on `BOOTSEL`** | Opens the Bluetooth pairing window |
| **Quick double-click on `BOOTSEL`** | Toggles between **Profile 1 (PC)** and **Profile 2 (Steam Deck Dock)** |
| **`PS + Touchpad` (2.5 s on controller)** | Toggles **Profile 1 / Profile 2** wirelessly (3 LED flashes + brief rumble) |
| **`Mute + D-Pad Up / Down`** | Adjusts speaker gain (`±10%`) or haptics gain (`±20%` in Quiet Mode / Profile 2) |
| **`PS + Create` (3 s on controller)** | Puts the DualSense into Bluetooth pairing mode |

> [!NOTE]
> Settings saved in Profile 1 and Profile 2 persist in the Pico 2 W's flash memory even after unplugging.

---

### 2. Windows PC & Gaming Usage

#### What do `DS5 Bridge.exe` and `AudioHelper` do?

- **`DS5 Bridge.exe` (Companion App):** Configuration UI (*Overview*, *Game Profiles*, *Triggers*, *Audio*, *Lighting*, *Remapping*, *System*). It monitors running game processes in real time to automatically apply the right profile from the **2,064 calibrated presets** (plus your custom profiles), and restores your base profile when the game exits.
- **`AudioHelper` (bundled .NET WASAPI helper):** Captures Windows audio (or a specific game session) and routes it to the bridge's USB audio device to power the **controller speaker** and **audio-driven haptics** wirelessly.

#### How do I disable Steam Input per game in Steam?

1. Open **Steam** and go to your **Library**.
2. **Right-click** the game → **Properties…**
3. Select the **Controller** tab.
4. Under **Override for [Game Name]**, select **Disable Steam Input**.
5. Close the window and launch the game.

> [!TIP]
> Also check **Steam → Settings → Controller** and set *Enable Steam Input for PlayStation controllers* to **Disabled** or **Enabled in games w/o support** so Steam does not override native DualSense titles by default.

#### Native DualSense Games vs. Genre-Calibrated Games

- **Native DualSense Games (125 calibrated titles):**
  - The bridge exposes a native **`DualSense`** USB device with 48 kHz USB audio enabled (`quietMode: false`).
  - **Real-time cohabitation:** The game directly drives adaptive trigger resistance, 48 kHz haptic audio, and dynamic lightbar colors, while DS5 Bridge enforces your max intensity caps (e.g., 90–100%) and radial deadzones without interfering.
- **Genre-Calibrated Games (1,939 calibrated titles) & Unlisted Games:**
  - DS5 Bridge selects the optimal USB persona (`DualSense`, `DS4`, or `Xbox 360 / XInput`).
  - Adaptive triggers are set to **0% parasitic resistance** (smooth free travel).
  - **Quiet mode (`quietMode`)** mutes the unused audio stage to prevent idle speaker hiss when no native controller audio stream is present.

| USB Output Mode | Primary Use Case | Adaptive Triggers | Native USB Audio / Haptics |
| :--- | :--- | :---: | :---: |
| **`DualSense`** | Native DualSense PC games, Steam Deck, Linux | Native (game-driven) | Yes (48 kHz) |
| **`DualSense Edge`** | Games supporting native Edge paddles/profiles | Native | Yes (48 kHz) |
| **`DS4` (DualShock 4)** | Older PC games with PlayStation support only | Disabled (0%) | No |
| **`Xbox 360` (XInput)** | Windows / Xbox Game Studios / Game Pass titles | Disabled (0%) | No |

#### DS5 Bridge vs. DSX / Native Bluetooth in Practice

- **Compared to Native Windows Bluetooth:** On Windows, Bluetooth DualSense loses 48 kHz USB audio (speaker and audio haptics) and many games only enable adaptive triggers over USB. DS5 Bridge presents a native USB connection while keeping you wireless.
- **Compared to Third-Party Tools (e.g., DSX):** DSX relies on Windows virtual drivers (ViGEmBus / HidHide), which can cause double-input conflicts, trigger anti-cheat warnings, and do not work on SteamOS or Linux. DS5 Bridge uses **zero virtual kernel drivers** and runs its core logic directly on the RP2350.

---

### 3. Handhelds (Steam Deck, ASUS ROG Ally) & Linux

#### How do I use DS5 Bridge on an ASUS ROG Ally (Windows 11 or SteamOS / Bazzite)?

- **On Windows 11 (Stock ROG Ally / ROG Ally X):**
  1. Connect the Pico 2 W to your ROG Ally's USB-C dock or OTG adapter.
  2. Open **Armoury Crate Command Center** (left quick-menu button) and toggle **Embedded Controller → Off** so Windows games assign **Player 1** to your DualSense instead of the built-in gamepad.
  3. Install and run `DS5 Bridge.exe` (and `AudioHelper`) just like on a Windows PC to get automatic per-game switching across all **2,064 calibrated presets** and WASAPI audio/haptics.
- **On SteamOS / Bazzite:** Use **Profile 2** in standalone mode (`BOOTSEL` double-click or `PS + Touchpad` for 2.5 s) exactly like a docked Steam Deck — no companion software needed.

#### How do I use DS5 Bridge on a docked Steam Deck?

You do **not** need to install `DS5 Bridge.exe` or `AudioHelper.exe` on Steam Deck:

1. Pre-configure **Profile 2** in `DS5 Bridge.exe` on Windows (recommended: **`DualSense`** mode, `1000 Hz` polling, preferred trigger intensity).
2. Plug the Pico 2 W into a USB port on your **Steam Deck Dock**.
3. Switch the bridge to **Profile 2 (Steam Deck Dock)** via a quick **double-click on `BOOTSEL`**.
4. Turn on your DualSense: it connects to the Pico 2 W and SteamOS detects it immediately as a wired USB DualSense.
5. On Proton games with native DualSense support, **disable Steam Input** in the game's Controller properties on SteamOS.

#### How do I keep audio on my TV (HDMI) while preserving haptics?

When the bridge connects over USB, SteamOS may automatically switch the default audio output to the controller's USB audio device, muting your TV.

**Quick Method in Gaming Mode:**
1. Press the **`...` (Quick Access)** button on the Steam Deck.
2. Go to **Audio**.
3. Explicitly select **HDMI / DisplayPort** (your TV or AVR) as the primary output device.
4. Do not disable the DualSense hardware device itself: USB haptic channels used by Proton remain available when a game requests them, while main game audio plays on your TV.

<details>
<summary>Alternative Advanced Method in Desktop Mode (KDE Plasma)</summary>

If SteamOS keeps switching audio back to the controller on reconnect:

1. Switch to **Desktop Mode** (`Steam Menu → Power → Switch to Desktop`).
2. Click the **Volume / Speaker** icon in the bottom-right taskbar.
3. Set your **HDMI / DisplayPort** output as **Default**.
4. In *System Settings → Audio*, ensure the `DualSense` audio profile does not override your HDMI default, then test a game under Proton before returning to Gaming Mode.

</details>

#### How does DS5 Bridge work on Linux Desktop?

- **Kernel Support:** The Linux kernel includes the native **`hid-playstation`** driver, which immediately recognizes the USB DualSense exposed by the Pico 2 W (including in Steam / Proton).
- **Companion Scope:** `DS5 Bridge.exe` and `AudioHelper` are **Windows** binaries (Electron + .NET WASAPI). On Linux, you get full hardware bridge functionality (Profile 1 / Profile 2 in flash, `BOOTSEL` double-click switching, native triggers, and vibration).

<details>
<summary>Optional: Linux udev rule if HID access fails for standard users</summary>

Most modern distributions (and SteamOS) already grant PlayStation controller permissions. If a native tool reports permission errors on `/dev/hidraw*`, create `/etc/udev/rules.d/70-ds5-bridge.rules`:

```udev
# Sony DualSense / DualSense Edge (via DS5 Bridge USB)
KERNEL=="hidraw*", SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0ce6", MODE="0660", TAG+="uaccess"
KERNEL=="hidraw*", SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0df2", MODE="0660", TAG+="uaccess"
```

Then reload rules:

```bash
sudo udevadm control --reload-rules && sudo udevadm trigger
```

*(For Companion Lite USB access on Linux / SteamOS, see the ready-to-use rule file [`tools/linux/99-ds5-bridge.rules`](./tools/linux/99-ds5-bridge.rules).)*

</details>

#### What does Companion Lite include vs. Windows Companion?

| Feature | Windows Companion | Companion Lite (Linux / macOS) | Android (Dongle Only) |
| :--- | :---: | :---: | :---: |
| **DualSense wireless bridge (HID + 48 kHz USB audio)** | Yes | Yes | Yes (USB-C OTG) |
| **2 on-flash profiles & controller shortcuts** | Yes | Yes | Yes (pre-configured) |
| **Dongle status, LED & profile settings** | Yes | Yes (`libusb`) | — |
| **UF2 firmware flashing (`BOOTSEL`)** | Yes | Yes (auto-detects mount paths) | — |
| **WASAPI audio-haptics (`AudioHelper.exe`)** | Yes | No (Windows-only) | No |
| **Auto game detection & ROM/recomp auto-profiles** | Yes | No (Windows-only) | No |

#### How do I install and run Companion Lite on Linux / SteamOS?

1. **Download the release binary:** Grab **`DS5-Bridge-Companion-Lite-v1.3.0-linux-x86_64.AppImage`** from **GitHub Releases**, then make it executable:
   ```bash
   chmod +x DS5-Bridge-Companion-Lite-v1.3.0-linux-x86_64.AppImage
   ```
2. **Runtime dependencies:** Ensure `libusb` is present (pre-installed on most desktops; on Debian/Ubuntu: `sudo apt install libusb-1.0-0`, on Fedora: `sudo dnf install libusb1`, on Arch/SteamOS: `libusb`).
3. **Install udev rules** (grants unprivileged access to Sony `054c`, DS5 Bridge `1209`, and RP2040/RP2350 BOOTSEL `2e8a`):
   ```bash
   sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/
   sudo udevadm control --reload-rules && sudo udevadm trigger
   ```
   *(On **SteamOS**, the root filesystem is read-only across updates; the bridge itself already works 100% standalone without these rules. Only install them if you run Companion Lite in Desktop Mode.)*
4. **Or build from source** (no `.NET` or PowerShell required):
   ```bash
   cd companion && npm install && npm install --no-save usb && npm run build:lite && npx electron .
   ```
5. **UF2 BOOTSEL detection:** Automatically scans `/run/media/$USER/{RPI-RP2,RP2350}`, `/media/$USER/{RPI-RP2,RP2350}`, `/media/{RPI-RP2,RP2350}`, and `/mnt/{RPI-RP2,RP2350}`.

#### How do I use DS5 Bridge and Companion Lite on macOS?

1. **Standalone Plug & Play:** Connect the paired RP2350 bridge via a **data-capable** USB cable/adapter (Intel & Apple Silicon supported). macOS recognizes it natively as a wired DualSense (Steam, native Mac games, Remote Play, emulators) with no kernel driver.
2. **Download the release binary:** Grab the **Companion Lite `.dmg`** from **GitHub Releases** (automatically built by CI). No extra dependencies are required (`libusb` is bundled inside the app).
   - *Build from source (optional):* `cd companion && npm install && npm install --no-save usb && npm run build:lite && npx electron .`
3. **Gatekeeper (first launch):** Until builds are signed and notarized with an Apple Developer ID, right-click the app → **Open** (or run `xattr -dr com.apple.quarantine "/Applications/DS5 Bridge.app"`).
4. **UF2 BOOTSEL detection:** Automatically scans `/Volumes/RPI-RP2` and `/Volumes/RP2350`.

#### How do I use DS5 Bridge on Android (USB-C OTG)?

1. Pair your DualSense to the Pico 2 W first (short press `BOOTSEL`, then `PS + Create` for 3 s).
2. Connect the Pico 2 W to your Android phone/tablet using a **data-capable USB-C OTG adapter** (charge-only cables will not work).
3. Switch between your 2 pre-configured flash profiles directly on the dongle (**`BOOTSEL` double-click** or **`PS + Touchpad` 2.5 s**).
4. **Limitations:** There is no native Android Companion app because Android restricts internal game audio capture and background USB Host access. Compatibility varies by Android version, game, and emulator.

See the full technical specification in [`docs/companion-lite-macos-linux.md`](./docs/companion-lite-macos-linux.md).

---

### 4. Repository, Releases & Customization

#### Where can I download compiled binaries (`.uf2` and `DS5 Bridge.exe`)?

The Git repository only tracks source code, open assets, and build scripts (large compiled binaries are not committed to Git).
To get ready-to-use binaries:
- Open the **Releases** tab on **`Katkat95/DS5_Bridge`**.
- Download **`DS5-Bridge-Firmware-v<version>.uf2`** (for Pico 2 W) or **`DS5-Bridge-Firmware-Waveshare-v<version>.uf2`** (for Waveshare RP2350B-Plus-W) and the **Windows installer / archive** containing `DS5 Bridge.exe`.

#### Why are launchers and updaters ignored during the library scan?

When scanning Steam and your drives, `DS5 Bridge.exe` intentionally filters out **launchers**, **updaters**, **redistributable installers** (`vcredist`, `DirectX`, `EasyAntiCheat`, etc.), and **crash reporters** so your **Game Profiles** list stays clean and auto-switching only triggers on the actual game executable.

#### Can I customize the logo or modify the source code?

Yes, under the terms of **`AGPL-3.0-only`** and trademark law:
- **Source Code (`AGPL-3.0`):** You may modify, build, and redistribute the firmware and Companion app, provided you **keep the `AGPL-3.0-only` license**, **preserve original copyright and attribution notices** (see [LICENSE](LICENSE) and [NOTICE](NOTICE)), and publish the full source code of any modified version you distribute or serve over a network.
- **Logos & Trademarks:** You may replace project icons with your own artwork, but **do not use official registered trademarks** (PlayStation, Sony, DualSense, Steam, Xbox, etc.) as your fork's brand identity.

---

## Français

Guide détaillé pour l'installation matérielle sur **Raspberry Pi Pico 2 W (RP2350)**, l'utilisation sur **PC Windows**, les consoles portables (**Steam Deck docké & ASUS ROG Ally**), **Linux / SteamOS**, **macOS**, **Android (USB-C OTG)**, **Companion Lite**, et les règles de personnalisation sous licence **`AGPL-3.0`**.

### Sommaire (FR)

1. [Matériel, Flashage & Appairage (Pico 2 W / RP2350)](#1-matériel-flashage--appairage-pico-2-w--rp2350)
2. [Utilisation sur PC Windows & Jeu](#2-utilisation-sur-pc-windows--jeu)
3. [Consoles portables (Steam Deck, ASUS ROG Ally), Linux, macOS & Android](#3-consoles-portables-steam-deck-asus-rog-ally--linux)
4. [Dépôt, Releases & Personnalisation](#4-dépôt-releases--personnalisation)

---

### 1. Matériel, Flashage & Appairage (Pico 2 W / RP2350)

#### Comment flasher le firmware sur le Pico 2 W en mode BOOTSEL ?

1. Téléchargez **`DS5-Bridge-Firmware-v<version>.uf2`** (pour Pico 2 W) ou **`DS5-Bridge-Firmware-Waveshare-v<version>.uf2`** (pour Waveshare RP2350B-Plus-W) depuis l'onglet **Releases** du dépôt GitHub.
2. Débranchez le Pico 2 W de tout port USB.
3. Maintenez le bouton physique **`BOOTSEL`** enfoncé sur la carte.
4. Branchez le Pico 2 W à votre ordinateur avec un câble **compatible données** (les câbles « charge seule » ne fonctionnent pas).
5. Relâchez **`BOOTSEL`** dès qu'un lecteur amovible nommé **`RP2350`** apparaît dans votre explorateur de fichiers.
6. Copiez-collez `DS5-Bridge-Firmware-v<version>.uf2` (ou `DS5-Bridge-Firmware-Waveshare-v<version>.uf2`) à la racine du lecteur **`RP2350`**. La carte redémarre automatiquement en quelques secondes.

> [!TIP]
> Pour une **mise à jour ultérieure** du firmware, vous pouvez soit répéter la procédure **`BOOTSEL`**, soit utiliser l'outil intégré dans `DS5 Bridge.exe` (onglet **System**), qui demande une confirmation physique sur la manette avant de basculer la carte en mode flash.

#### Comment appairer ma DualSense / DualSense Edge au pont ?

1. Branchez le Pico 2 W déjà flashé à votre PC ou console.
2. Appuyez **brièvement une fois** sur le bouton **`BOOTSEL`** du Pico 2 W (sans le maintenir) et patientez environ **1 seconde** : la fenêtre d'appairage Bluetooth s'ouvre.
3. Sur votre manette éteinte, maintenez simultanément **`PS` + `Create`** pendant environ **3 secondes** jusqu'à ce que la barre lumineuse clignote rapidement en bleu.
4. Posez la manette quelques secondes : elle se connecte automatiquement au Pico 2 W et sa barre lumineuse se stabilise.

> [!IMPORTANT]
> **N'appairez jamais la manette dans les paramètres Bluetooth de Windows ou du Steam Deck** lorsque vous utilisez DS5 Bridge. La liaison Bluetooth doit exister uniquement entre la DualSense et le Pico 2 W.

#### Que signifient les voyants et états de connexion ?

- **Barre lumineuse clignotante bleue (rapide)** : la DualSense est en mode recherche/appairage Bluetooth (`PS + Create`).
- **Barre lumineuse bleue / couleur du profil stable** : la manette est connectée au pont RP2350 et prête à jouer.
- **Indicateur de batterie sur la barre lumineuse** : selon la configuration du firmware, la couleur ou le motif peut refléter le niveau de batterie de la manette, ou être piloté dynamiquement par un jeu DualSense natif.
- **Dans `DS5 Bridge.exe` (onglet Overview)** : vous visualisez en temps réel l'état du pont USB, la connexion Bluetooth, le profil matériel actif (**Profil 1** ou **Profil 2**) et le persona USB émulé.

#### Comment basculer entre le Profil 1 (PC) et le Profil 2 (Steam Deck Dock) ?

Le firmware RP2350 embarque **2 profils complets en mémoire flash**, chacun pouvant mémoriser un mode de sortie USB (`DualSense`, `DualSense Edge`, `DS4`, `Xbox 360`), des niveaux de gâchettes/haut-parleur, le mode silencieux et des zones mortes :

| Action matérielle / manette | Effet |
| :--- | :--- |
| **Appui bref sur `BOOTSEL`** | Ouvre la fenêtre d'appairage Bluetooth |
| **Double-clic rapide sur `BOOTSEL`** | Bascule entre **Profil 1 (PC)** et **Profil 2 (Steam Deck Dock)** |
| **`PS + Pavé tactile` (2,5 s sur manette)** | Bascule **Profil 1 / Profil 2** sans fil (3 flashs LED + brève vibration) |
| **`Mute + D-Pad Haut / Bas`** | Ajuste le gain haut-parleur (`±10 %`) ou haptique (`±20 %` en Mode Silencieux / Profil 2) |
| **`PS + Create` (3 s sur manette)** | Met la DualSense en mode appairage Bluetooth |

> [!NOTE]
> Les réglages enregistrés dans les Profils 1 et 2 restent conservés dans la flash du Pico 2 W même après débranchement.

---

### 2. Utilisation sur PC Windows & Jeu

#### Quel est le rôle de `DS5 Bridge.exe` et d'`AudioHelper` ?

- **`DS5 Bridge.exe` (Application Companion)** : interface de configuration du pont (*Overview*, *Game Profiles*, *Triggers*, *Audio*, *Lighting*, *Remapping*, *System*). Elle surveille les processus de jeu en cours pour appliquer automatiquement le bon profil parmi les **2 064 profils calibrés** (et vos profils personnalisés), puis restaure votre profil de base à la sortie du jeu.
- **`AudioHelper` (utilitaire WASAPI .NET intégré)** : capture le flux audio Windows (ou d'un jeu spécifique) et le redirige vers le périphérique audio USB du pont afin d'alimenter le **haut-parleur de la manette** et l'**haptique audio** sans câble.

#### Comment désactiver Steam Input par jeu dans Steam ?

1. Ouvrez **Steam** et allez dans votre **Bibliothèque**.
2. Faites un **clic droit** sur le jeu souhaité → **Propriétés…**
3. Ouvrez l'onglet **Contrôleur**.
4. Dans le menu déroulant **Remplacement pour [Nom du jeu]**, choisissez **Désactiver Steam Input**.
5. Fermez la fenêtre et lancez le jeu.

> [!TIP]
> Vérifiez également dans **Steam → Paramètres → Contrôleur** que l'option *Activer Steam Input pour les manettes PlayStation* est réglée sur **Désactivé** ou **Activé dans les jeux non pris en charge** afin de ne pas forcer Steam Input par défaut sur les titres natifs.

#### Jeux DualSense natifs vs Jeux calibrés par genre

- **Jeux DualSense natifs (125 titres calibrés)** :
  - Le pont expose la manette en mode **`DualSense`** USB natif avec l'audio USB 48 kHz actif (`quietMode: false`).
  - **Cohabitation en temps réel :** le jeu pilote lui-même la résistance des gâchettes adaptatives, les effets audio haptiques 48 kHz et la couleur dynamique de la barre lumineuse. En parallèle, DS5 Bridge applique votre enveloppe d'intensité maximale (ex. 90–100 %) et vos zones mortes radiales sans altérer la logique du jeu.
- **Jeux calibrés par genre (1 939 titres calibrés) & jeux hors catalogue** :
  - Selon le jeu, DS5 Bridge choisit le mode de sortie optimal (`DualSense`, `DS4` ou `Xbox 360 / XInput`).
  - Les gâchettes adaptatives sont forcées à **0 % de résistance parasite** (course libre fluide).
  - Le **mode silencieux (`quietMode`)** coupe l'étage audio inutilisé pour éviter tout bruit de fond ou souffle sur le haut-parleur de la manette lorsqu'aucun flux haptique natif n'est envoyé.

| Mode de sortie USB | Cas d'usage principal | Gâchettes adaptatives | Audio USB / Haptique natif |
| :--- | :--- | :---: | :---: |
| **`DualSense`** | Jeux PC natifs DualSense, Steam Deck, Linux | Natives (pilotées par le jeu) | Oui (48 kHz) |
| **`DualSense Edge`** | Jeux supportant les palettes / profils Edge natifs | Natives | Oui (48 kHz) |
| **`DS4` (DualShock 4)** | Jeux PC anciens avec support PlayStation sans DualSense | Désactivées (0 %) | Non |
| **`Xbox 360` (XInput)** | Jeux Windows / Xbox Game Studios / Game Pass sans support PlayStation | Désactivées (0 %) | Non |

#### DS5 Bridge vs DSX / Bluetooth natif en pratique

- **Face au Bluetooth natif Windows :** sous Windows, la DualSense en Bluetooth perd l'audio USB 48 kHz (haut-parleur et haptique audio) et de nombreux jeux n'activent leurs gâchettes adaptatives qu'en USB. Avec DS5 Bridge, le PC voit un câble USB natif tout en vous laissant jouer sans fil.
- **Face aux logiciels tiers (ex. DSX) :** DSX repose sur des pilotes virtuels Windows (ViGEmBus / HidHide), ce qui peut provoquer des conflits de double manette, poser problème avec certains anti-triches et ne fonctionne ni sur SteamOS ni sur Linux. DS5 Bridge ne repose sur **aucun pilote noyau virtuel** et embarque sa logique directement dans le RP2350.

---

### 3. Consoles portables (Steam Deck, ASUS ROG Ally) & Linux

#### Comment utiliser DS5 Bridge sur une ASUS ROG Ally (Windows 11 ou SteamOS / Bazzite) ?

- **Sous Windows 11 (ROG Ally / ROG Ally X d'origine) :**
  1. Branchez le Pico 2 W sur le dock USB-C ou l'adaptateur OTG de la ROG Ally.
  2. Ouvrez le **Centre de commande Armoury Crate** (bouton d'accès rapide gauche) et désactivez **Contrôleur intégré → Désactivé** (*Embedded Controller: Off*) afin que les jeux assignent le **Joueur 1** à votre DualSense plutôt qu'aux contrôles de la console.
  3. Installez et lancez `DS5 Bridge.exe` (et `AudioHelper`) comme sur un PC Windows pour profiter des **2 064 profils calibrés**, de la bascule automatique et de l'audio/haptique WASAPI.
- **Sous SteamOS / Bazzite :** utilisez le **Profil 2** en mode autonome (double-clic `BOOTSEL` ou `PS + Pavé tactile` pendant 2,5 s) exactement comme sur un Steam Deck docké, sans logiciel compagnon.

#### Comment utiliser DS5 Bridge sur Steam Deck docké ?

Vous n'avez besoin d'installer **ni `DS5 Bridge.exe` ni `AudioHelper.exe`** sur le Steam Deck :

1. Configurez au préalable votre **Profil 2** dans `DS5 Bridge.exe` sur Windows (recommandé : mode **`DualSense`**, polling `1000 Hz`, intensité des gâchettes adaptée à vos préférences).
2. Branchez le Pico 2 W sur un port USB du **dock du Steam Deck**.
3. Basculez le pont sur le **Profil 2 (Steam Deck Dock)** via un **double-clic rapide sur `BOOTSEL`**.
4. Allumez votre DualSense : elle se connecte au Pico 2 W et SteamOS la détecte immédiatement comme une DualSense filaire USB.
5. Sur les jeux compatibles DualSense natifs sous Proton, pensez à **désactiver Steam Input** dans les propriétés du jeu sur SteamOS.

#### Comment garder le son sur la TV (HDMI) tout en conservant les vibrations haptiques ?

Lorsque le pont se connecte en USB sur Steam Deck, SteamOS peut parfois basculer automatiquement la sortie audio par défaut vers le périphérique audio USB de la manette, coupant le son de la TV.

**Méthode rapide en Mode Jeu (Gaming Mode) :**
1. Appuyez sur le bouton **`...` (Accès rapide)** du Steam Deck.
2. Allez dans **Audio**.
3. Sélectionnez explicitement la sortie **HDMI / DisplayPort** (votre TV ou ampli) comme périphérique de sortie principal.
4. Ne désactivez pas le périphérique DualSense au niveau matériel : les canaux haptiques USB utilisés par Proton restent ainsi disponibles si le jeu les sollicite, tandis que le son principal sort sur la TV.

<details>
<summary>Méthode alternative avancée en Mode Bureau (Desktop Mode / KDE Plasma)</summary>

Si SteamOS continue de rediriger le son vers la manette à chaque reconnexion :

1. Passez en **Mode Bureau** (`Menu Steam → Alimentation → Basculer vers le bureau`).
2. Cliquez sur l'icône **Volume / Haut-parleur** dans la barre des tâches en bas à droite.
3. Définissez votre sortie **HDMI / DisplayPort** comme périphérique par défaut (**Default**).
4. Dans *Paramètres système → Audio*, vérifiez que le profil audio du périphérique `DualSense` ne prend pas le pas sur votre sortie HDMI, puis testez un jeu sous Proton avant de revenir en Mode Jeu.

</details>

#### Comment fonctionne DS5 Bridge sous Linux Desktop ?

- **Prise en charge noyau :** le noyau Linux inclut le pilote natif **`hid-playstation`**, qui reconnaît immédiatement la DualSense USB émulée par le Pico 2 W (y compris sous Steam / Proton).
- **Périmètre du Companion :** `DS5 Bridge.exe` et `AudioHelper` sont des binaires **Windows** (Electron + .NET WASAPI). Sous Linux, vous profitez pleinement du pont matériel (Profil 1 / Profil 2 en flash, bascule par double-clic `BOOTSEL`, gâchettes natives et vibrations).

<details>
<summary>Optionnel : Règle udev Linux si le périphérique HID n'est pas accessible en utilisateur standard</summary>

La plupart des distributions modernes (et SteamOS) configurent déjà les permissions pour les manettes PlayStation. Si un jeu ou un outil natif signale un problème de permission sur `/dev/hidraw*`, créez le fichier `/etc/udev/rules.d/70-ds5-bridge.rules` avec :

```udev
# Sony DualSense / DualSense Edge (via DS5 Bridge USB)
KERNEL=="hidraw*", SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0ce6", MODE="0660", TAG+="uaccess"
KERNEL=="hidraw*", SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0df2", MODE="0660", TAG+="uaccess"
```

Rechargez ensuite les règles :

```bash
sudo udevadm control --reload-rules && sudo udevadm trigger
```

*(Pour l'accès USB de Companion Lite sous Linux / SteamOS, vous pouvez utiliser directement [`tools/linux/99-ds5-bridge.rules`](./tools/linux/99-ds5-bridge.rules).)*

</details>

#### Que comprend Companion Lite par rapport à la Companion Windows ?

| Fonctionnalité | Companion Windows | Companion Lite (Linux / macOS) | Android (Dongle seul) |
| :--- | :---: | :---: | :---: |
| **Pont DualSense sans fil (HID + audio USB 48 kHz)** | Oui | Oui | Oui (USB-C OTG) |
| **2 profils en flash & raccourcis manette** | Oui | Oui | Oui (préconfigurés) |
| **État du dongle, LED & réglages profils** | Oui | Oui (`libusb`) | — |
| **Flash firmware UF2 (`BOOTSEL`)** | Oui | Oui (chemins auto-détectés) | — |
| **Audio-haptique WASAPI (`AudioHelper.exe`)** | Oui | Non (Windows uniquement) | Non |
| **Détection auto des jeux & auto-profils ROM/recomp** | Oui | Non (Windows uniquement) | Non |

#### Comment installer et lancer Companion Lite sous Linux / SteamOS ?

1. **Télécharger le binaire de la release :** Récupérez **`DS5-Bridge-Companion-Lite-v1.3.0-linux-x86_64.AppImage`** depuis **GitHub Releases**, puis rendez-le exécutable :
   ```bash
   chmod +x DS5-Bridge-Companion-Lite-v1.3.0-linux-x86_64.AppImage
   ```
2. **Dépendances runtime :** Vérifiez que `libusb` est installé (présent par défaut sur la plupart des distributions ; Debian/Ubuntu : `sudo apt install libusb-1.0-0`, Fedora : `sudo dnf install libusb1`, Arch/SteamOS : `libusb`).
3. **Installer les règles udev** (accès sans `sudo` aux VIDs Sony `054c`, DS5 Bridge `1209` et RP2040/RP2350 BOOTSEL `2e8a`) :
   ```bash
   sudo cp tools/linux/99-ds5-bridge.rules /etc/udev/rules.d/
   sudo udevadm control --reload-rules && sudo udevadm trigger
   ```
   *(Sur **SteamOS**, le système de fichiers racine est en lecture seule lors des mises à jour ; le pont fonctionne déjà 100 % en autonomie sans ces règles. Installez-les uniquement si vous utilisez Companion Lite en mode Bureau.)*
4. **Ou compiler depuis les sources** (aucun `.NET` ni PowerShell requis) :
   ```bash
   cd companion && npm install && npm install --no-save usb && npm run build:lite && npx electron .
   ```
5. **Détection UF2 BOOTSEL :** Scanne automatiquement `/run/media/$USER/{RPI-RP2,RP2350}`, `/media/$USER/{RPI-RP2,RP2350}`, `/media/{RPI-RP2,RP2350}` et `/mnt/{RPI-RP2,RP2350}`.

#### Comment utiliser DS5 Bridge et Companion Lite sur macOS ?

1. **Plug & Play autonome :** Branchez le pont RP2350 appairé via un câble/adaptateur USB **compatible données** (Intel et Apple Silicon pris en charge). macOS le reconnaît nativement comme une DualSense filaire (Steam, jeux natifs Mac, Remote Play, émulateurs) sans pilote noyau.
2. **Télécharger le binaire de la release :** Récupérez le **`.dmg` Companion Lite** depuis **GitHub Releases** (compilé automatiquement par la CI). Aucune dépendance externe n'est requise (`libusb` est intégré dans l'application).
   - *Compilation depuis les sources (optionnelle) :* `cd companion && npm install && npm install --no-save usb && npm run build:lite && npx electron .`
3. **Gatekeeper (premier lancement) :** Tant que les builds ne sont pas signés et notarisés Apple, faites un clic droit sur l'app → **Ouvrir** (ou exécutez `xattr -dr com.apple.quarantine "/Applications/DS5 Bridge.app"`).
4. **Détection UF2 BOOTSEL :** Scanne automatiquement `/Volumes/RPI-RP2` et `/Volumes/RP2350`.

#### Comment utiliser DS5 Bridge sur Android (USB-C OTG) ?

1. Appairez d'abord votre DualSense au Pico 2 W (appui court `BOOTSEL`, puis `PS + Create` pendant 3 s).
2. Branchez le Pico 2 W à votre smartphone/tablette Android avec un **adaptateur USB-C OTG compatible données** (les câbles charge uniquement ne fonctionnent pas).
3. Basculez entre vos 2 profils en flash directement sur le dongle (**double-clic `BOOTSEL`** ou **`PS + Pavé tactile` 2,5 s**).
4. **Limites :** Il n'existe pas d'application Companion native sur Android (Android restreint la capture audio interne des jeux et l'accès USB Host en arrière-plan). La compatibilité dépend de la version d'Android, du jeu et de l'émulateur.

Consultez la spécification technique complète dans [`docs/companion-lite-macos-linux.md`](./docs/companion-lite-macos-linux.md).

---

### 4. Dépôt, Releases & Personnalisation

#### Où télécharger les binaires compilés (`.uf2` et `DS5 Bridge.exe`) ?

Le dépôt Git contient uniquement les sources, les assets libres et les scripts de build (les gros binaires compilés ne sont pas versionnés dans Git).
Pour récupérer les fichiers prêts à l'emploi :
- Rendez-vous dans l'onglet **Releases** du dépôt GitHub **`Katkat95/DS5_Bridge`**.
- Vous y trouverez le firmware **`DS5-Bridge-Firmware-v<version>.uf2`** (pour Pico 2 W) ou **`DS5-Bridge-Firmware-Waveshare-v<version>.uf2`** (pour Waveshare RP2350B-Plus-W) ainsi que l'**installateur / archive Windows** contenant `DS5 Bridge.exe`.

#### Pourquoi certains exécutables (launchers, updaters) sont-ils ignorés lors du scan de bibliothèque ?

Lors du scan de votre bibliothèque Steam et de vos disques, `DS5 Bridge.exe` filtre volontairement les exécutables techniques tels que les **launchers**, **updaters**, **installateurs de prérequis** (`vcredist`, `DirectX`, `EasyAntiCheat`, etc.) et **outils de crash report**. Cela évite les faux positifs dans **Game Profiles** et garantit que la bascule automatique se déclenche uniquement sur le véritable exécutable du jeu.

#### Puis-je personnaliser le logo ou modifier le code source ?

Oui, dans le respect strict de la licence **`AGPL-3.0-only`** et du droit des marques :
- **Code source & modifications (`AGPL-3.0`) :** vous pouvez modifier, compiler et redistribuer le firmware comme l'application Companion, à condition de **conserver la licence `AGPL-3.0-only`**, de **maintenir les mentions de copyright et crédits d'origine** (voir [LICENSE](LICENSE) et [NOTICE](NOTICE)) et de publier le code source complet de toute version modifiée distribuée ou mise à disposition en réseau.
- **Logos et marques déposées :** vous êtes libre de remplacer les icônes ou le logo du projet par vos propres créations. En revanche, **n'utilisez pas les logos officiels déposés** (PlayStation, Sony, DualSense, Steam, Xbox, etc.) comme identité de votre fork ou de vos binaires distribués.

---

[← Back to README / Retour au README](./README.md)
