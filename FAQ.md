[← Retour au README](./README.md)

# Foire aux questions (FAQ) — DS5 Bridge

Guide détaillé pour l'installation matérielle sur **Raspberry Pi Pico 2 W (RP2350)**, l'utilisation sur **Windows**, le jeu sur **Steam Deck docké (SteamOS)** et **Linux**, ainsi que les règles de contribution sous licence **`AGPL-3.0`**.

---

## Sommaire

1. [Matériel, Flashage & Appairage (Pico 2 W / RP2350)](#1-matériel-flashage--appairage-pico-2-w--rp2350)
2. [Utilisation sur PC Windows & Jeu](#2-utilisation-sur-pc-windows--jeu)
3. [Steam Deck (SteamOS) & Linux](#3-steam-deck-steamos--linux)
4. [Dépôt, Releases & Personnalisation](#4-dépôt-releases--personnalisation)

---

## 1. Matériel, Flashage & Appairage (Pico 2 W / RP2350)

### Comment flasher le firmware sur le Pico 2 W en mode BOOTSEL ?

1. Téléchargez le fichier **`ds5-bridge-pico2w.uf2`** depuis l'onglet **Releases** du dépôt GitHub (ou le fichier correspondant à votre carte si vous utilisez une Waveshare RP2350B-Plus-W).
2. Débranchez le Pico 2 W de tout port USB.
3. Maintenez le bouton physique **`BOOTSEL`** enfoncé sur la carte.
4. Branchez le Pico 2 W à votre ordinateur avec un câble **compatible données** (les câbles « charge seule » ne fonctionnent pas).
5. Relâchez **`BOOTSEL`** dès qu'un lecteur amovible nommé **`RP2350`** apparaît dans votre explorateur de fichiers.
6. Copiez-collez `ds5-bridge-pico2w.uf2` à la racine du lecteur **`RP2350`**. La carte redémarre automatiquement en quelques secondes.

> [!TIP]
> Pour une **mise à jour ultérieure** du firmware, vous pouvez soit répéter la procédure **`BOOTSEL`**, soit utiliser l'outil intégré dans `DS5 Bridge.exe` (onglet **System**), qui demande une confirmation physique sur la manette avant de basculer la carte en mode flash.

---

### Comment appairer ma DualSense / DualSense Edge au pont ?

1. Branchez le Pico 2 W déjà flashé à votre PC ou console.
2. Appuyez **brièvement une fois** sur le bouton **`BOOTSEL`** du Pico 2 W (sans le maintenir) et patientez environ **1 seconde** : la fenêtre d'appairage Bluetooth s'ouvre.
3. Sur votre manette éteinte, maintenez simultanément **`PS` + `Create`** pendant environ **3 secondes** jusqu'à ce que la barre lumineuse clignote rapidement en bleu.
4. Posez la manette quelques secondes : elle se connecte automatiquement au Pico 2 W et sa barre lumineuse se stabilise.

> [!IMPORTANT]
> **N'appairez jamais la manette dans les paramètres Bluetooth de Windows ou du Steam Deck** lorsque vous utilisez DS5 Bridge. La liaison Bluetooth doit exister uniquement entre la DualSense et le Pico 2 W.

---

### Que signifient les voyants et états de connexion ?

- **Barre lumineuse clignotante bleue (rapide)** : la DualSense est en mode recherche/appairage Bluetooth (`PS + Create`).
- **Barre lumineuse bleue / couleur du profil stable** : la manette est connectée au pont RP2350 et prête à jouer.
- **Indicateur de batterie sur la barre lumineuse** : selon la configuration du firmware, la couleur ou le motif peut refléter le niveau de batterie de la manette, ou être piloté dynamiquement par un jeu DualSense natif.
- **Dans `DS5 Bridge.exe` (onglet Overview)** : vous visualisez en temps réel l'état du pont USB, la connexion Bluetooth, le profil matériel actif (**Profil 1** ou **Profil 2**) et le persona USB émulé.

---

### Comment basculer entre le Profil 1 (PC) et le Profil 2 (Steam Deck Dock) ?

Le firmware RP2350 embarque **2 profils complets en mémoire flash**, chacun pouvant mémoriser un mode de sortie USB (`DualSense`, `DualSense Edge`, `DS4`, `Xbox 360`), des niveaux de gâchettes/haut-parleur, le mode silencieux et des zones mortes :

| Action matérielle | Effet |
| :--- | :--- |
| **Appui bref sur `BOOTSEL`** | Ouvre la fenêtre d'appairage Bluetooth |
| **Double-clic rapide sur `BOOTSEL`** | Bascule entre **Profil 1 (PC)** et **Profil 2 (Steam Deck Dock)** |
| **Raccourci `PS + Mute`** *(si configuré)* | Bascule entre **Profil 1** et **Profil 2** directement depuis la manette |
| **`PS + Create` (3 s sur manette)** | Met la DualSense en mode appairage Bluetooth |

> [!NOTE]
> Les réglages enregistrés dans les Profils 1 et 2 restent conservés dans la flash du Pico 2 W même après débranchement.

---

## 2. Utilisation sur PC Windows & Jeu

### Quel est le rôle de `DS5 Bridge.exe` et d'`AudioHelper` ?

- **`DS5 Bridge.exe` (Application Companion)** : interface de configuration du pont (onglets *Overview*, *Game Profiles*, *Triggers*, *Audio*, *Lighting*, *Remapping*, *System*). Elle surveille les processus de jeu en cours pour appliquer automatiquement le bon profil parmi les **90 profils calibrés** (et vos profils personnalisés), puis restaure votre profil de base à la sortie du jeu.
- **`AudioHelper` (utilitaire WASAPI .NET intégré)** : capture le flux audio Windows (ou d'un jeu spécifique) et le redirige vers le périphérique audio USB du pont afin d'alimenter le **haut-parleur de la manette** et l'**haptique audio** sans câble.

---

### Comment désactiver Steam Input par jeu dans Steam ?

Pour que les jeux PC compatibles reconnaissent directement la DualSense USB émulée par le pont (gâchettes adaptatives, haptique USB, icônes PlayStation) :

1. Ouvrez **Steam** et allez dans votre **Bibliothèque**.
2. Faites un **clic droit** sur le jeu souhaité → **Propriétés…**
3. Ouvrez l'onglet **Contrôleur**.
4. Dans le menu déroulant **Remplacement pour [Nom du jeu]**, choisissez **Désactiver Steam Input**.
5. Fermez la fenêtre et lancez le jeu.

> [!TIP]
> Vérifiez également dans **Steam → Paramètres → Contrôleur** que l'option *Activer Steam Input pour les manettes PlayStation* est réglée sur **Désactivé** ou **Activé dans les jeux non pris en charge** afin de ne pas forcer Steam Input par défaut sur les titres natifs.

---

### Quelle est la différence entre un jeu DualSense natif et un jeu calibré par genre ?

DS5 Bridge distingue deux grandes catégories de jeux dans son catalogue :

- **Jeux DualSense natifs (43 titres calibrés)** :
  - Le pont expose la manette en mode **`DualSense`** USB natif avec l'audio USB 48 kHz actif (`quietMode: false`).
  - **Cohabitation en temps réel :** le jeu pilote lui-même la résistance des gâchettes adaptatives, les effets audio haptiques 48 kHz et la couleur dynamique de la barre lumineuse. En parallèle, DS5 Bridge applique votre enveloppe d'intensité maximale (ex. 90–100 %) et vos zones mortes radiales sans altérer la logique du jeu.
- **Jeux calibrés par genre (47 titres calibrés) & jeux hors catalogue** :
  - Selon le jeu, DS5 Bridge choisit le mode de sortie optimal (`DualSense`, `DS4` ou `Xbox 360 / XInput`).
  - Les gâchettes adaptatives sont forcées à **0 % de résistance parasite** (course libre fluide).
  - Le **mode silencieux (`quietMode`)** coupe l'étage audio inutilisé pour éviter tout bruit de fond ou souffle sur le haut-parleur de la manette lorsqu'aucun flux haptique natif n'est envoyé.

| Mode de sortie USB | Cas d'usage principal | Gâchettes adaptatives | Audio USB / Haptique natif |
| :--- | :--- | :---: | :---: |
| **`DualSense`** | Jeux PC natifs DualSense, Steam Deck, Linux | Natives (pilotées par le jeu) | Oui (48 kHz) |
| **`DualSense Edge`** | Jeux supportant les palettes / profils Edge natifs | Natives | Oui (48 kHz) |
| **`DS4` (DualShock 4)** | Jeux PC anciens avec support PlayStation sans DualSense | Désactivées (0 %) | Non |
| **`Xbox 360` (XInput)** | Jeux Windows / Xbox Game Studios / Game Pass sans support PlayStation | Désactivées (0 %) | Non |

---

### DS5 Bridge vs DSX / Bluetooth natif en pratique

- **Face au Bluetooth natif Windows :** sous Windows, la DualSense en Bluetooth perd l'audio USB 48 kHz (haut-parleur et haptique audio) et de nombreux jeux n'activent leurs gâchettes adaptatives qu'en USB. Avec DS5 Bridge, le PC voit un câble USB natif tout en vous laissant jouer sans fil.
- **Face aux logiciels tiers (ex. DSX) :** DSX repose sur des pilotes virtuels Windows (ViGEmBus / HidHide), ce qui peut provoquer des conflits de double manette, poser problème avec certains anti-triches et ne fonctionne ni sur SteamOS ni sur Linux. DS5 Bridge ne repose sur **aucun pilote noyau virtuel** et embarque sa logique directement dans le RP2350.

---

## 3. Steam Deck (SteamOS) & Linux

### Comment utiliser DS5 Bridge sur Steam Deck docké ?

Vous n'avez besoin d'installer **ni `DS5 Bridge.exe` ni `AudioHelper.exe`** sur le Steam Deck :

1. Configurez au préalable votre **Profil 2** dans `DS5 Bridge.exe` sur Windows (recommandé : mode **`DualSense`**, polling `1000 Hz`, intensité des gâchettes adaptée à vos préférences).
2. Branchez le Pico 2 W sur un port USB du **dock du Steam Deck**.
3. Basculez le pont sur le **Profil 2 (Steam Deck Dock)** via un **double-clic sur `BOOTSEL`** ou le raccourci **`PS + Mute`**.
4. Allumez votre DualSense : elle se connecte au Pico 2 W et SteamOS la détecte immédiatement comme une DualSense filaire USB.
5. Sur les jeux compatibles DualSense natifs sous Proton, pensez à **désactiver Steam Input** dans les propriétés du jeu sur SteamOS.

---

### Comment garder le son sur la TV (HDMI) tout en conservant les vibrations haptiques ?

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
4. Si vous souhaitez uniquement supprimer le basculement automatique du flux stéréo principal sans couper les vibrations classiques, vérifiez le profil audio du périphérique `DualSense` dans *Paramètres système → Audio* : choisissez un profil qui ne prend pas le pas sur votre sortie HDMI, puis testez un jeu sous Proton avant de revenir en Mode Jeu.

</details>

---

### Comment fonctionne DS5 Bridge sous Linux Desktop ?

- **Prise en charge noyau :** le noyau Linux inclut le pilote natif **`hid-playstation`**, qui reconnaît immédiatement la DualSense USB émulée par le Pico 2 W (y compris sous Steam / Proton).
- **Périmètre du Companion :** `DS5 Bridge.exe` et `AudioHelper` sont des binaires **Windows** (Electron + .NET WASAPI). Sous Linux, vous profitez pleinement du pont matériel (Profil 1 / Profil 2 en flash, bascule `BOOTSEL` / `PS + Mute`, gâchettes natives et vibrations).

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

</details>

---

## 4. Dépôt, Releases & Personnalisation

### Où télécharger les binaires compilés (`.uf2` et `DS5 Bridge.exe`) ?

Le dépôt Git contient uniquement les sources, les assets libres et les scripts de build (les gros binaires compilés ne sont pas versionnés dans Git).
Pour récupérer les fichiers prêts à l'emploi :
- Rendez-vous dans l'onglet **Releases** du dépôt GitHub **`Katkat95/DS5_Bridge`**.
- Vous y trouverez le firmware **`ds5-bridge-pico2w.uf2`** (pour le Pico 2 W) ainsi que l'**installateur / archive Windows** contenant `DS5 Bridge.exe`.

---

### Pourquoi certains exécutables (launchers, updaters) sont-ils ignorés lors du scan de bibliothèque ?

Lors du scan de votre bibliothèque Steam et de vos disques, `DS5 Bridge.exe` filtre volontairement les exécutables techniques tels que les **launchers**, **updaters**, **installateurs de prérequis** (`vcredist`, `DirectX`, `EasyAntiCheat`, etc.) et **outils de crash report**.
- Cela évite de polluer votre liste **Game Profiles** avec des dizaines de faux positifs.
- Cela garantit que le changement automatique de profil se déclenche uniquement lorsque le **véritable exécutable du jeu** est lancé.

---

### Puis-je personnaliser le logo ou modifier le code source ?

Oui, dans le respect strict de la licence **`AGPL-3.0-only`** et du droit des marques :

- **Code source & modifications (`AGPL-3.0`) :** vous pouvez modifier, compiler et redistribuer le firmware comme l'application Companion, à condition de **conserver la licence `AGPL-3.0-only`**, de **maintenir les mentions de copyright et crédits d'origine** (voir [LICENSE](LICENSE) et [NOTICE](NOTICE)) et de publier le code source complet de toute version modifiée distribuée ou mise à disposition en réseau.
- **Logos et marques déposées :** vous êtes libre de remplacer les icônes ou le logo du projet par vos propres créations. En revanche, **n'utilisez pas les logos officiels déposés** (PlayStation, Sony, DualSense, Steam, Xbox, etc.) comme identité de votre fork ou de vos binaires distribués.

---

[← Retour au README](./README.md)
