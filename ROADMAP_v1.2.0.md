# ROADMAP_v1.2.0.md — Feuille de Route Consolidée `v1.2.0-wip` (`DS5_Bridge`)

## 1. Cadrage & Convention de Lecture
- **Version cible :** `v1.2.0-wip` → `v1.2.0` (`AGPL-3.0-only`).
- **Base de référence :** `v1.1.0` validée sur `origin/main` (les mécanismes existants en `v1.1.0` sont marqués `[E]` avec leur module de référence afin de ne pas être dupliqués).
- **Gouvernance :** Application stricte de `AGENTS.md` (rôle exclusif par agent, zéro effet Big Bang, audit lot par lot en lecture seule validé, preuve mesurable requise pour passer à `[V]`).
- **Bilan de l'audit technique (`001` à `200`) :**
  - `[E]` Déjà couvert en `v1.1.0` : **49 / 200** (`24,5 %`)
  - `[ ]` Retenu (`[FAISABLE]` + `[SOUS CONDITION]` arbitrés) : **151 / 200** (`75,5 %`)
  - Écarté pour irréalisme : **0 / 200** (`0,0 %`)
- **Légende des statuts :** `[ ]` À faire | `[~]` En cours | `[V]` Vérifié | `[E]` Écarté / déjà couvert en `v1.1.0`.
- **Agents :**
  - `FW` = `FW-Silicon-AntiBrick`
  - `RADIO` = `Radio-HID-Transport`
  - `AUDIO` = `Audio-DSP-VCM`
  - `COMP` = `Companion-Catalog-Guard`

---

## 2. Décisions d'Arbitrage Alpha & Contrats Inter-Agents (Lots 1 à 6)

1. **Architecture Flash A/B, intégrité pré-flash & *watchdog auto-rollback* (`001`, `003`, `005`, `007`, `008`, `011`)**
   - **Agents :** `FW` ↔ `COMP` (`Lead-Integrator`).
   - **Décision :**
     - Découpage symétrique fixe : `Boot / Table de partition` + `Slot A` + `Slot B` + `Partition NVS fixe en fin de Flash` (hors slots, couvrant BTstack, Auth, WoL, profils et calibration `085`), dimensionné pour accueillir l'image + blob `CYW43439` (~599 Ko en `v1.1.0`) avec marge et gate post-build (`010`).
     - Si le flashage A/B évolue vers un mode in-app sur le slot passif (hors `BOOTSEL`), réutiliser impérativement l'authentification `HMAC-SHA256` existante (`bootloader_maintenance.cpp`) en complément de la validation *Family ID* / taille / `SHA-256`.
     - Fonder le critère de validation du *watchdog auto-rollback* (`005`) sur l'initialisation locale réussie du matériel (`CYW43439` + interfaces USB/HID prêtes), indépendamment de l'allumage ou de l'appairage d'une manette.
     - N'activer le verrouillage strict de partition (`003`) qu'après vérification sur cible avec `BOOTSEL`/`SWD` et compatibilité `flash_safe_execute`.

2. **Enveloppe SRAM, `MPU XN`, banques `SRAM8`/`SRAM9` & files inter-cœurs (`015`, `017`, `020`, `022`)**
   - **Agents :** `FW` ↔ `RADIO` (`Lead-Integrator`).
   - **Décision :**
     - Appliquer le bit non exécutable (`MPU XN`, `015`) uniquement sur les régions purement données alignées sur 32 octets (`.bss`, piles, tas, buffers DMA, zone `no-init`), et jamais sur les ~323 Ko de code critique `.data` exécutés depuis la SRAM.
     - Conserver `SCRATCH_Y` (`7 Ko` sur les `8 Ko` de `SRAM8`/`SRAM9`) pour la pile `Core 0` ; limiter `SCRATCH_X` (`1 Ko` restant, `020`) aux descripteurs/pointeurs critiques inter-cœurs et conserver les anneaux volumineux en RAM principale (files `SPSC` *lock-free* plutôt que *timeout* sur *spinlock*, `022`).
     - Verrouiller l'interdiction d'allocation dynamique après la phase d'initialisation (`017`).

3. **Contrat IPC `Companion` ↔ `AudioHelper.exe` & verrou multi-rôles (`027`, `029`, `032`)**
   - **Agents :** `COMP` ↔ `AUDIO` (`Lead-Integrator`).
   - **Décision :**
     - Durcir de façon incrémentale le canal IPC existant (`stdin`/`stdout` JSON-lines) par l'ajout d'un en-tête/version de schéma, d'un bornage strict de taille et d'une purge complète des handles/requêtes sur rupture (`027`, `029`).
     - Poser un verrou système nommé (`Mutex`, `032`) scopé **par rôle et par cible bridge** afin d'empêcher les doublons d'un même rôle tout en autorisant les sous-processus complémentaires (`--companion-transport`, `--monitor-audio-sessions`, `audio`).

4. **Asservissement logiciel `USB SOF` & détection sous-tension `POWMAN BOD` (`023`, `026`)**
   - **Agents :** `FW` ↔ `RADIO` ↔ `AUDIO` (`Lead-Integrator`).
   - **Décision :**
     - Traiter l'alignement `USB SOF` (`023`) par asservissement logiciel de cadence (en unifiant la lecture de `SOF_RD` avec `usb_bus_idle()`), sans asservissement matériel de la PLL système RP2350.
     - Appuyer la détection de sous-tension (`026`) sur le bloc matériel interne `POWMAN BOD` du RP2350 pour déclencher un délestage local immédiat (LED / charges locales), en tenant compte de la latence radio pour toute atténuation côté manette.

5. **Contrats radio, bascule filaire PC & budget HCI (`055`, `056`, `057`, `058`, `065`, `067`, `093`)**
   - **Agents :** `RADIO` ↔ `COMP` ↔ `AUDIO` (`Lead-Integrator`).
   - **Décision :**
     - **Bascule filaire directe (`067`) :** `Companion` détecte sous Windows une DualSense branchée en USB-C directement sur le PC et commande au pont la bascule en *bridge-only* ou la libération du lien Bluetooth.
     - **Reset gâchettes fin de jeu (`093`) :** `Companion` émet `CommandResetAdaptiveTriggers` à la fermeture détectée du processus de jeu (`165`), en complément du *watchdog* local de `175 ms`.
     - **Télémétrie HCI (`055`, `056`, `065`) :** Exécuter les requêtes `AFH` / `Link Quality` / `RSSI` uniquement à basse fréquence ou hors fenêtres audio/HID critiques pour préserver la latence 500–1000 Hz.
     - **Réassemblage `L2CAP` (`057`) & `CRC-32` `0x31` (`058`) :** S'appuyer sur `HCI_ACL_PAYLOAD_SIZE = 1021` + surveillance applicative de canal bloqué (n'ajouter un patch `l2cap.c` que si nécessaire en test), et valider la compatibilité `CRC-32` 78 o sur DualSense / DualSense Edge avant rejet strict.

6. **Chemin critique compétitif `Fast-Path` vs FPU (`096`, `098`)**
   - **Agents :** `FW` ↔ `RADIO` (`Lead-Integrator`).
   - **Décision :**
     - Conserver l'arithmétique flottante matérielle (`FPU` Cortex-M33) sur le chemin standard et les calibrations optionnelles (`077`, `082`), tout en court-circuitant tout calcul secondaire dans le mode compétitif `Fast-Path` (`096`).

7. **Chaîne temps réel audio `.NET 9.0`, `WASAPI` & pipeline `DSP VCM` (`106`–`107`, `120`–`123`, `136`–`151`)**
   - **Agents :** `AUDIO` ↔ `RADIO` ↔ `COMP` (`Lead-Integrator`).
   - **Décision :**
     - **Priorité `Alpha` (`106` → `107`) :** Éliminer les allocations par paquet dans `Program.cs` (`ArrayPool` / anneau `SPSC` pré-alloué) avant de certifier zéro collection `GC` pendant les sessions actives.
     - **Auto-rebind & résilience (`115`–`117`, `132`) :** Réattacher les interfaces `COM` WASAPI in-process sur changement de périphérique, format (`44.1/48/96 kHz`), redémarrage `Audiosrv` ou veille/reprise.
     - **Limites API & sécurité audio (`120`, `121`, `123`) :** En capture loopback WASAPI, cantonner `121` à la protection de notre propre session (`SetDuckingPreference`) ; plafonner la compensation du volume maître (`123`, ex. ≤ +24 dB avec seuil silence) ; mapper proprement les formats > 8 canaux (`120`).
     - **Unification DSP & état de lien (`136`–`151`) :** Consolider toute la chaîne DSP dans `HapticsDspPipeline.cs` (zero-allocation, testable unitairement), allouer statiquement la ligne à retard 0–150 ms (~58 Ko, `0 ms` par défaut, `146`), et propager l'état du lien (`USB`, `BT`, suspendu, déconnecté) vers `AudioHelper.exe` (`150`–`151`).

8. **Catalogue signé `Ed25519`, arrêt Windows sans fenêtre & validation cible (`169`, `171`, `188`, `196`, `197`)**
   - **Agents :** `COMP` ↔ `Lead-Integrator`.
   - **Décision :**
     - Associer la vérification `SHA-256` à une signature `Ed25519` (`171`) générée en CI (`update-game-presets.yml`) avec clé publique embarquée dans `Companion` et repli atomique sur le cache sain / catalogue embarqué.
     - Garantir la sauvegarde et l'extinction propre à la fermeture de session Windows (`188`) malgré le retrait de `mainWindow` en tray (`182`) via écoute explicite de fin de session (`session-end` / récepteur système dédié) et persistance atomique immédiate.
     - Planifier en `Beta` / `RC` les campagnes sur banc matériel réel (`Pico 2 W` / `Waveshare RP2350B-Plus-W` + manettes + anti-cheats `Vanguard`, `EAC`, `BattlEye`, `Ricochet`) pour `169`, `196` et `197`.

---

## 3. Lot 1 — Silicium RP2350, Mémoire, IPC & Anti-Brick (`001` à `040`)

### 3.1 Sous-lot 1A — Partitionnement Flash A/B & Anti-Brick (`FW` — Jalon `Alpha`)
- `[V]` **001** `[FW][Alpha]` Partitionnement Flash QSPI 4 Mo (et support profil 16 Mo) en deux slots applicatifs symétriques A/B avec frontières alignées sur 64 Ko.
- `[V]` **002** `[FW][Alpha]` Remappage matériel d'adresse XIP (`RP2350` QMI ATRAN + table de partitions bootrom) permettant d'exécuter indifféremment le Slot A ou le Slot B à la même adresse virtuelle.
- `[V]` **003** `[FW][Alpha]` Isolation et verrouillage en écriture du *stage-2 bootloader* et de la table de partition depuis les slots applicatifs (avec compatibilité vérifiée `flash_safe_execute`).
- `[V]` **004** `[FW][Alpha]` Journal dual-secteur (2 × 4 Ko) avec alternance de séquence et CRC-32 pour rendre la bascule A/B atomique face aux coupures d'alimentation.
- `[V]` **005** `[FW][Alpha]` *Watchdog auto-rollback* matériel : retour automatique sur le slot sain précédent si le nouveau slot échoue à confirmer l'initialisation locale (`CYW43439` + USB/HID prêts) dans la fenêtre de boot.
- `[V]` **006** `[FW][Alpha]` Exposition de la version firmware, du slot actif (`A`/`B`) et du niveau de protocole (`ABI`) réels après un *rollback* pour adaptation côté hôte.
- `[V]` **007** `[FW][Alpha]` Validation pré-flash stricte du *Family ID* RP2350, de la cible matérielle et de l'en-tête UF2/binaire (avec maintien de l'autorisation `HMAC-SHA256` si flashage in-app hors `BOOTSEL`).
- `[V]` **008** `[FW][Alpha]` Contrôle pré-flash de la taille d'image et vérification de l'empreinte `SHA-256` / `CRC-32` du slot cible avant bascule.
- `[V]` **009** `[FW][Alpha]` Séquence de *quiesce* propre (pause Core 1, arrêt DMA, extinction radio `CYW43`, vidage tampons) avant bascule en mode `BOOTSEL` ou redémarrage de mise à jour.
- `[V]` **010** `[FW][Alpha]` Gate de vérification budgétaire Flash post-build imposant une marge minimale réservée dans chaque slot A/B (prise en compte du double stockage du blob `CYW43439`).

### 3.2 Sous-lot 1B — Isolation Mémoire, NVS & Sécurité Cortex-M33 (`FW` — Jalon `Alpha` / `Beta`)
- `[V]` **011** `[FW][Alpha]` Barrière d'adresse stricte au niveau du *linker* entre `__flash_binary_end` et la partition NVS fixe en fin de Flash (clés de liaison, calibration, compteurs).
- `[V]` **012** `[FW][Alpha]` Contrôle de bornes centralisé avant tout effacement ou écriture Flash pour interdire tout débordement hors des secteurs autorisés.
- `[V]` **013** `[FW][Alpha]` Rotation / *wear-leveling* minimal sur la partition NVS avec validation CRC-32 à la lecture et repli par défaut en cas d'altération.
- `[V]` **014** `[FW][Alpha]` Configuration des régions gardes `MPU` / `MSPLIM` Cortex-M33 pour détecter immédiatement les débordements de pile sur `Core 0` et `Core 1`.
- `[V]` **015** `[FW][Alpha]` Marquage des zones purement données en SRAM (`.bss`, piles, tas, buffers DMA, zone `no-init`, alignées sur 32 octets) en non exécutables (`XN`) via MPU, sans affecter les ~323 Ko de code `.data` exécutés en SRAM.
- `[V]` **016** `[FW][Alpha]` Réservation d'un bloc SRAM `no-init` protégé par CRC-32 pour conserver les registres de faute (`HARDFAULT`, `MEMMANAGE`, `WATCHDOG`) après redémarrage.
- `[V]` **017** `[FW][Alpha]` Verrouillage de l'absence d'allocation dynamique (`malloc`/`new`) après l'initialisation système pour éliminer la fragmentation du tas.
- `[V]` **018** `[FW][Beta]` Purge volatile explicite des clés de liaison Bluetooth et données sensibles en SRAM avant mise en veille ou réinitialisation logicielle.

### 3.3 Sous-lot 1C — Déterminisme Inter-Cœurs, DMA/PIO, Horloges & Alimentation (`FW` — Jalon `Alpha`)
- `[V]` **019** `[FW][Alpha]` Alignement strict sur 32 bits (`alignas(4)`) et vérification de bornes des descripteurs et tampons `DMA` / `PIO`.
- `[V]` **020** `[FW][Alpha]` Placement des descripteurs/pointeurs critiques inter-cœurs dans `SCRATCH_X` (`1 Ko` disponible dans `SRAM8`/`SRAM9`, `SCRATCH_Y` étant réservé à la pile `Core 0`) et conservation des anneaux volumineux en RAM principale sans contention.
- `[V]` **021** `[FW][Alpha]` Procédure de drain et de réalignement des pointeurs de *ring buffer* lors d'un abandon ou d'une réinitialisation de canal `DMA` / `PIO`.
- `[V]` **022** `[FW][Alpha]` Remplacement des attentes bloquantes sur *spinlocks* et FIFO inter-cœurs (`Core 0` ↔ `Core 1`) par des files `SPSC` *lock-free* ou des gardes bornés avec compteur de diagnostic.
- `[V]` **023** `[FW][Alpha]` Discipline d'horloge logicielle asservie sur le signal `USB SOF` (1 ms, unifiée avec `usb_bus_idle()` sur `SOF_RD`) pour éliminer la dérive de cadence entre le pont et l'hôte.
- `[E]` **024** `[FW][Alpha]` Utilisation généralisée d'horloges monotones (`time_us_64` / `Stopwatch`) pour tous les délais, *timeouts* et mesures de latence *(déjà en `v1.1.0` : `main.cpp`, `audio.cpp`, `bt.cpp`, `usb.cpp`, `Program.cs`)*.
- `[V]` **025** `[FW][Alpha]` Surveillance périodique basse fréquence de la sonde thermique interne RP2350 (`hardware_adc`) avec réduction progressive de charge (LED / puissance) avant seuil critique.
- `[V]` **026** `[FW][Alpha]` Détection de sous-tension interne via `POWMAN BOD` RP2350 avec délestage immédiat des charges locales (LED) et atténuation actionneurs pour éviter un *reset* brutal de la puce.

### 3.4 Sous-lot 1D — IPC Hôte, Supervision & Persistance Atomique (`COMP` — Jalon `Alpha`)
- `[V]` **027** `[COMP][Alpha]` Validation stricte d'en-tête/cadrage, de version de schéma et de taille maximale sur chaque trame `IPC` (`Companion` ↔ `AudioHelper.exe` ↔ Pont).
- `[V]` **028** `[COMP][Alpha]` Rejet silencieux, borné en taille et journalisé des trames `IPC` tronquées, malformées ou hors séquence sans interruption de service.
- `[V]` **029** `[COMP][Alpha]` Détection immédiate de rupture de canal IPC (`broken pipe` / sortie processus) et libération complète des handles / requêtes d'E/S en vol.
- `[V]` **030** `[COMP][Alpha]` Reconnexion automatique exponentielle et idempotente entre `Companion` et les sous-processus `AudioHelper.exe` après arrêt brutal.
- `[V]` **031** `[COMP][Alpha]` Supervision / *heartbeat* hôte à priorité calibrée avec fenêtre de tolérance pour absorber les pics CPU Windows sans faux redémarrage.
- `[V]` **032** `[COMP][Alpha]` Protection contre le lancement d'instances multiples concurrentes de `AudioHelper.exe` via verrou système nommé (`Mutex`) scopé par rôle et cible bridge.
- `[V]` **033** `[COMP][Alpha]` Écriture atomique (fichier temporaire + `fsync` + remplacement, sans fallback direct) pour tous les fichiers de configuration, profils et caches locaux.
- `[V]` **034** `[COMP][Alpha]` Conservation automatique d'une copie de secours `last-known-good` (`.lkg`) avant toute réécriture de configuration critique.
- `[V]` **035** `[COMP][Alpha]` Validation structurelle des fichiers JSON au démarrage avec bascule automatique sur `last-known-good` en cas de fichier tronqué ou corrompu.
- `[E]` **036** `[COMP][Alpha]` Isolation stricte des droits d'accès aux canaux IPC et fichiers locaux au contexte utilisateur courant (pas d'élévation administrateur requise) *(déjà en `v1.1.0` : `winusb-companion-transport.ts`, `userData`)*.
- `[E]` **037** `[COMP][Alpha]` Versionnement explicite des capacités exposées par le pont au démarrage afin de gérer proprement les écarts mineurs entre firmware et hôte *(déjà en `v1.1.0` : `companion.cpp`, `protocol.ts`, `bridge-service.ts`)*.
- `[V]` **038** `[COMP][Alpha]` Compteurs de santé IPC (trames rejetées, reconnexions, latence d'aller-retour) exposés dans `BridgeSnapshot.diagnostics`.
- `[V]` **039** `[FW][Alpha]` Validation d'intégrité de la SRAM *no-init* au boot et remontée structurée du dernier motif de faute vers le Companion.
- `[V]` **040** `[FW][Alpha]` Vérification d'absence de dérive mémoire statique entre compilations via contrôle automatisé de la carte des symboles (`ELF` / `.map`) dans CMake.

---

## 4. Lot 2 — Intégrité HID/L2CAP, USB & Stabilité Radio Bluetooth (`041` à `075`)

### 4.1 Sous-lot 2A — Bus Partagé `CYW43439` & Couche USB (`RADIO` — Jalon `Alpha` / `Beta`)
- `[E]` **041** `[RADIO][Alpha]` Arbitrage strict et temps borné des accès au bus partagé SPI/SDIO avec la puce sans fil `CYW43439` *(déjà en `v1.1.0` : `patch-cyw43.cmake`, `cyw43_bounded_wait.inc`, `wake_on_lan_quiet_gate`)*.
- `[E]` **042** `[RADIO][Alpha]` Séparation nette des interfaces USB composites (interface manette HID dédiée distincte de l'interface vendeur de contrôle/télémétrie) *(déjà en `v1.1.0` : `usb_descriptors.c`, `VENDOR_BRIDGE_INTERFACE_NUMBER`)*.
- `[V]` **043** `[RADIO][Alpha]` Validation stricte des `Report ID` et longueurs exactes de rapports HID entrants et sortants avant traitement.
- `[V]` **044** `[RADIO][Alpha]` Récupération silencieuse et réinitialisation ciblée des endpoints USB en cas de condition `STALL` répétée ou erreur `Babble`.
- `[V]` **045** `[RADIO][Alpha]` Purge complète des requêtes USB en attente et files d'entrée/audio en vol lors d'une déconnexion physique ou d'une ré-énumération hôte.
- `[E]` **046** `[RADIO][Beta]` Gestion complète de l'état `USB Suspend` et `Selective Suspend` Windows avec mise en veille ordonnée des flux haptiques/radio *(déjà en `v1.1.0` : `usb.cpp` `tud_suspend_cb` / `usb_pm_poll`)*.
- `[V]` **047** `[RADIO][Beta]` Réveil propre sur événement `USB Resume` avec réinitialisation explicite des pointeurs d'anneaux et synchronisation d'état vers l'hôte.
- `[V]` **048** `[RADIO][Beta]` Protection contre la saturation de la file de sortie USB HID (vieillissement/drop borné) lorsque l'hôte cesse temporairement d'interroger l'endpoint (`polling stall`).
- `[V]` **049** `[RADIO][Beta]` Isolation des tampons pour les requêtes de contrôle USB `GET_REPORT` / `SET_REPORT` simultanées au flux interruptif haute fréquence.
- `[V]` **050** `[RADIO][Beta]` Vérification de cohérence des descripteurs USB et chaînes d'identification sur réveils répétés de veille PC (`S3` / `Modern Standby`).

### 4.2 Sous-lot 2B — Appairage Bluetooth, L2CAP & Résilience 2,4 GHz (`RADIO` — Jalon `Beta`)
- `[E]` **051** `[RADIO][Beta]` Détection d'échec d'authentification Bluetooth lié à une clé de liaison (`Link Key`) obsolète lorsque la manette a été ré-appairée sur PS5/PC entre-temps *(déjà en `v1.1.0` : `bt.cpp` `AUTHENTICATION_PIN_OR_KEY_MISSING`)*.
- `[V]` **052** `[RADIO][Beta]` Notification explicite vers le Companion lors de la purge d'une clé obsolète et bascule en mode ré-appairage assisté.
- `[V]` **053** `[RADIO][Beta]` Filtrage des périphériques lors du scan d'appairage par préfixe d'adresse matérielle (`OUI` Sony) et signature EIR/HID DualSense.
- `[V]` **054** `[RADIO][Beta]` Seuil minimal de puissance signal (`RSSI`) à l'appairage pour éviter d'accrocher une manette voisine distante.
- `[V]` **055** `[RADIO][Beta]` Surveillance basse fréquence / hors trafic critique de la carte des canaux `AFH` (si exposée par le firmware `CYW43439`) et détection de dégradation sur la bande 2,4 GHz.
- `[V]` **056** `[RADIO][Beta]` Adaptation dynamique de la cadence des rapports de sortie non critiques lorsque les indicateurs locaux de perte/retransmission Bluetooth (`l2cap_send` / `Link Quality`) dépassent un seuil d'alerte.
- `[V]` **057** `[RADIO][Beta]` Surveillance de canal `L2CAP` bloqué et purge des tampons de réassemblage lorsqu'une trame fragmentée reste incomplète.
- `[V]` **058** `[RADIO][Beta]` Validation systématique de longueur exacte (`78 o`) et du `CRC-32` des trames Bluetooth DualSense (`0x31`) entrantes avant application (après vérification sur révisions DualSense/Edge).
- `[E]` **059** `[RADIO][Beta]` *Pacing* bidirectionnel des paquets `ACL` afin d'empêcher les trames de sortie haptique/LED d'étouffer les rapports d'entrée 500–1000 Hz *(déjà en `v1.1.0` : `bt_output_send_dispatcher.h`, `output_scheduler.cpp`)*.
- `[V]` **060** `[RADIO][Beta]` Suivi applicatif des crédits de paquets en vol (`in-flight ACL credits`, marge réservée au canal contrôle) pour prévenir l'épuisement des tampons internes de `BTstack` / `CYW43439`.
- `[E]` **061** `[RADIO][Beta]` Gestion propre de l'ouverture/fermeture des canaux `L2CAP` contrôle (`PSM 0x0011`) et interruption (`PSM 0x0013`) en cas de déconnexion asymétrique *(déjà en `v1.1.0` : `bt.cpp`)*.
- `[V]` **062** `[RADIO][Beta]` Reconnexion rapide et ordonnée après coupure de portée radio avec remise à zéro immédiate des entrées USB et bascule propre vers *bridge-only*.
- `[V]` **063** `[RADIO][Beta]` Détection et élimination des trames d'entrée dupliquées ou hors séquence grâce au compteur de trame DualSense.
- `[V]` **064** `[RADIO][Beta]` Protection contre les tempêtes de reconnexion Bluetooth (temporisation progressive bornée entre tentatives en cas de rejet répété).
- `[V]` **065** `[RADIO][Beta]` Exposition d'indicateurs de qualité de lien radio (RSSI lissé, compteurs de perte/retransmission, état AFH) dans la télémétrie sans injecter de gigue en jeu actif.

### 4.3 Sous-lot 2C — Transport Hybride & Alimentation Contrôleur (`RADIO` — Jalon `Beta`)
- `[E]` **066** `[RADIO][Beta]` Détection du branchement d'un câble USB-C de charge sur la manette pendant une session sans fil sans perte de contrôle *(déjà en `v1.1.0` : `dualsense_input_decoder.cpp`, `dualsense_battery_status.h`)*.
- `[V]` **067** `[RADIO][Beta]` Arbitrage déterministe entre liaison Bluetooth active et bascule filaire directe sur PC via détection Windows côté `Companion` et commande de bascule *bridge-only* / libération BT.
- `[V]` **068** `[RADIO][Beta]` Filtrage par hystérésis du pourcentage et de l'état de charge batterie DualSense pour supprimer les oscillations d'alerte batterie faible.
- `[E]` **069** `[RADIO][Beta]` Sécurité de réduction/extinction des moteurs/gâchettes lorsque la batterie de la manette passe sous le seuil critique de protection *(déjà en `v1.1.0` : `dualsense_battery_status.h`, `controller_output_policy.cpp`)*.
- `[E]` **070** `[RADIO][Beta]` Réinitialisation automatique des actionneurs de la manette en cas de perte prolongée de battement de cœur (`heartbeat`, 175 ms) avec l'hôte PC *(déjà en `v1.1.0` : `haptics_watchdog.h`, `controller_output_policy.cpp`)*.
- `[V]` **071** `[RADIO][Beta]` Isolation des états de session multi-profils pour éviter toute fuite d'état de gâchette ou LED lors d'un changement de profil à la volée.
- `[E]` **072** `[RADIO][Beta]` Validation des bornes de fréquence de *polling* USB HID (`bInterval`) exposées à Windows selon le mode actif *(déjà en `v1.1.0` : `usb.cpp`, `usb_descriptors.c`)*.
- `[V]` **073** `[RADIO][Beta]` Synchronisation de l'horodatage de réception HID (`time_us_32`) avec l'horloge monotone du pont pour mesurer la gigue de transport RX→USB.
- `[E]` **074** `[RADIO][Beta]` Traitement dédié des trames de statut étendu DualSense (jack casque, micro, état chargeur) sans perturber le chemin d'entrée principal *(déjà en `v1.1.0` : `dualsense_input_decoder.cpp`, `main.cpp`)*.
- `[V]` **075** `[RADIO][RC]` Validation d'endurance radio multi-heures sur banc physique sous saturation Wi-Fi 2,4 GHz sans perte de synchronisation ni fuite mémoire *(session 4 h jouée sans incident ; dérogation utilisateur explicite sur CSV 4 h : relevé intermédiaire `endurance_phase2_full.csv` 46 échantillons / ~23 min, TotalErrors=0, Ds5DropsCount=0)*.

---

## 5. Lot 3 — Entrées, Gâchettes Adaptatives, LED & Modes Compétitifs (`076` à `105`)

### 5.1 Sous-lot 3A — Fidélité des Entrées & Calibration (`RADIO` — Jalon `Beta`)
- `[E]` **076** `[RADIO][Beta]` Calibration radiale des sticks analogiques avec correction d'excentricité et normalisation circulaire sans déformation diagonale *(déjà en `v1.1.0` : `radial_deadzone.h`, `companion.cpp`)*.
- `[V]` **077** `[RADIO][Beta]` Compensation fine par quadrant et zones mortes interne/externe configurables sans perte de résolution utile.
- `[V]` **078** `[RADIO][Beta]` Option d'anti-dérive dynamique légère (*micro-drift guard*) désactivable instantanément pour les joueurs souhaitant un signal brut.
- `[V]` **079** `[RADIO][Beta]` Filtrage anti-rebond asymétrique sub-milliseconde sur les boutons numériques (front d'appui immédiat, filtrage au relâchement).
- `[E]` **080** `[RADIO][Beta]` Préservation intégrale de la résolution 12 bits et des deux points de contact du pavé tactile capacitif (`Touchpad`) *(déjà en `v1.1.0` : `dualsense_input_decoder.cpp` `read_touch_point`)*.
- `[E]` **081** `[RADIO][Beta]` Synchronisation bidirectionnelle fidèle du bouton `Mute` matériel de la DualSense et de son témoin lumineux *(déjà en `v1.1.0` : `refresh_mute_led_policy`, `mute_volume_gesture.h`)*.
- `[V]` **082** `[RADIO][Beta]` Normalisation et filtrage optionnel des axes gyroscopiques et accéléromètres (`IMU`) sans ajout de latence de phase en mode brut.
- `[V]` **083** `[RADIO][Beta]` Calibration automatique du biais au repos des capteurs inertiels lors des phases d'immobilité détectées.
- `[V]` **084** `[RADIO][Beta]` Validation de cohérence des valeurs analogiques `L2` / `R2` brutes et respect des seuils de déclenchement rapide (*hair-trigger*).
- `[V]` **085** `[RADIO][Beta]` Sauvegarde et chargement validé par CRC-32 des tables de calibration personnalisées dans la partition NVS fixe isolée.

### 5.2 Sous-lot 3B — Gâchettes Adaptatives, LED & Atomicité de Sortie (`RADIO` — Jalon `Beta`)
- `[V]` **086** `[RADIO][Beta]` Validation stricte des paramètres de force, position et fréquence envoyés aux moteurs des gâchettes adaptatives `L2` / `R2` (y compris passthrough jeu `0x31`).
- `[V]` **087** `[RADIO][Beta]` Bornage de sécurité près des butées mécaniques extrêmes des gâchettes pour limiter l'usure des engrenages et la chauffe.
- `[V]` **088** `[RADIO][Beta]` Transition douce bornée en fréquence de trames `0x31` lors du changement de mode de gâchette pour éviter les à-coups mécaniques sans saturer `L2CAP`.
- `[V]` **089** `[RADIO][Beta]` Limiteur de courant et d'intensité globale des `LED RVB` et indicateurs joueurs en fonction du niveau de batterie et du mode d'alimentation.
- `[E]` **090** `[RADIO][Beta]` Regroupement atomique (*coalescing*) des mises à jour `LED`, indicateurs joueurs, vibration et gâchettes dans un unique rapport `0x31` *(déjà en `v1.1.0` : `bt.cpp` `merge_state_output_locked`)*.
- `[V]` **091** `[RADIO][Beta]` Suppression des envois redondants lorsqu'aucun paramètre de sortie (`LED`, gâchette, haptique) n'a évolué depuis la dernière trame acquittée.
- `[V]` **092** `[RADIO][Beta]` Priorisation des changements d'état de gâchettes sur les animations LED cosmétiques en cas de congestion radio (`output_scheduler.cpp`).
- `[V]` **093** `[RADIO][Beta]` Profils de gâchettes par défaut sécurisés et réinitialisation immédiate à résistance nulle via `CommandResetAdaptiveTriggers` lors de la fermeture d'un jeu détectée par `Companion`.
- `[V]` **094** `[RADIO][Beta]` Protection contre les oscillations rapides de consigne de gâchette induites par des seuils de télémétrie bruités.
- `[V]` **095** `[RADIO][Beta]` Lecture diagnostique non bloquante des octets d'état mécanique rapportés des gâchettes (après vérification sur révisions DualSense/Edge).

### 5.3 Sous-lot 3C — Mode Compétitif & Chemin Rapide (`FW` — Jalon `Beta` / `RC`)
- `[V]` **096** `[FW][Beta]` Mode compétitif `Zero-DSP / Direct-Register Fast-Path` court-circuitant tout traitement secondaire (`chords`, deadzones, gestes) sur la chaîne d'entrée.
- `[V]` **097** `[FW][Beta]` Désactivation automatique des animations LED et effets cosmétiques gourmands en bande passante lorsque le mode compétitif est engagé.
- `[V]` **098** `[FW][Beta]` Garantie d'absence de calcul flottant sur le chemin critique compétitif `Fast-Path` (et absence de `double` soft-float sur le chemin standard utilisant la FPU matérielle).
- `[V]` **099** `[FW][Beta]` Garantie d'un budget d'exécution déterministe par trame HID (`time_us_32`) avec alerte télémétrique en cas de dépassement.
- `[V]` **100** `[FW][Beta]` Bascule instantanée et sans coupure d'état entre mode standard et mode compétitif via raccourci ou profil de jeu.
- `[E]` **101** `[RADIO][Beta]` Inhibition configurable des retours haptiques audio en mode tournoi tout en conservant les entrées brutes à fréquence maximale *(déjà en `v1.1.0` : `companion.cpp` `audio_set_quiet_mode`)*.
- `[V]` **102** `[FW][RC]` Mesure comparative de latence et de gigue bout-en-bout entre mode standard et `Fast-Path` sur banc de test.
- `[V]` **103** `[RADIO][RC]` Validation d'absence de perte d'appui court (< 8 ms) sur boutons et gâchettes en cadence rapide.
- `[V]` **104** `[FW][RC]` Vérification d'absence d'interférence entre l'activité télémétrique de diagnostic et le déterminisme du `Fast-Path`.
- `[V]` **105** `[FW][RC]` Audit final de consommation CPU par cœur (`Core 0` / `Core 1`) sous charge maximale en mode compétitif.

---

## 6. Lot 4 — Stabilité Temps Réel Audio & WASAPI `.NET 9.0` (`106` à `135`)

### 6.1 Sous-lot 4A — Chemin Chaud Zero-Allocation & Ordonnancement (`AUDIO` — Jalon `Alpha`)
- `[V]` **106** `[AUDIO][Alpha]` Élimination complète des allocations managées dans `Program.cs` sur la boucle chaude capture/DSP/rendu/IPC via tampons pré-alloués (`ArrayPool` / `Span` / structs).
- `[V]` **107** `[AUDIO][Alpha]` Vérification par profilage mémoire `.NET 9.0` (`dotnet-counters` / `GC.CollectionCount`) de l'absence de collections `GC Gen0 / Gen1 / Gen2` pendant une session audio active.
- `[E]` **108** `[AUDIO][Alpha]` Enregistrement des threads moteur audio auprès de Windows `MMCSS` sous le profil `Pro Audio` avec priorité élevée *(déjà en `v1.1.0` : `Program.cs` `MmcssRegistration.TryRegister("Pro Audio")`, aligner `ProcessQueuedPcm`)*.
- `[E]` **109** `[AUDIO][Alpha]` Activation *scoped* du timer multimédia haute résolution uniquement pendant les sessions actives (libération immédiate en veille/inactivité) *(déjà en `v1.1.0` : `Program.cs` `TryBeginTimerResolution` / `TryEndTimerResolution`)*.
- `[E]` **110** `[AUDIO][Alpha]` Remplacement de toutes les mesures d'intervalle audio par des horodatages monotones haute précision (`Stopwatch.GetTimestamp`) *(déjà en `v1.1.0` : `Program.cs`)*.
- `[E]` **111** `[AUDIO][Alpha]` Dimensionnement adaptatif des périodes de réveil WASAPI en mode piloté par événements (`AUDCLNT_STREAMFLAGS_EVENTCALLBACK`) *(déjà en `v1.1.0` : `Program.cs` `EventCallback` + `EventWaitHandle`)*.
- `[V]` **112** `[AUDIO][Alpha]` Protection de la boucle audio contre tout blocage d'E/S console, disque ou IPC grâce au remplacement de `BlockingCollection` par une file sans verrou (`lock-free` SPSC).
- `[V]` **113** `[AUDIO][Alpha]` Court-circuit propre des états de silence WASAPI (`AUDCLNT_BUFFERFLAGS_SILENT`) sans calcul DSP inutile ni dérive d'état interne.

### 6.2 Sous-lot 4B — Résilience des Périphériques, Sessions & Modes Windows (`AUDIO` — Jalon `Alpha` / `Beta`)
- `[E]` **114** `[AUDIO][Alpha]` Détection instantanée du changement de périphérique de lecture par défaut Windows (`IMMNotificationClient` / `AUDCLNT_E_DEVICE_INVALIDATED`) *(déjà en `v1.1.0` : `Program.cs` `DefaultRenderNotificationClient`)*.
- `[V]` **115** `[AUDIO][Alpha]` Machine à états de réattachement automatique in-process (*auto-rebind*) avec libération déterministe des interfaces `COM` WASAPI avant réinitialisation.
- `[V]` **116** `[AUDIO][Alpha]` Détection de l'arrêt et du redémarrage du service audio Windows (`Audiosrv`) avec reprise transparente dès sa disponibilité.
- `[V]` **117** `[AUDIO][Alpha]` Gestion transparente des changements de fréquence d'échantillonnage ou de format de mixage en cours de session (44,1 / 48 / 96 kHz).
- `[V]` **118** `[AUDIO][Alpha]` Surveillance continue du niveau de remplissage (`AudioClient.CurrentPadding`) du tampon de sortie pour maintenir la latence dans une fenêtre cible étroite.
- `[E]` **119** `[AUDIO][Beta]` Adaptation propre lorsqu'une application tierce prend le contrôle exclusif (`Exclusive Mode`) d'un périphérique audio *(déjà en `v1.1.0` : `WasapiResilienceGuard.cs`, `Program.cs`)*.
- `[V]` **120** `[AUDIO][Beta]` Compatibilité avec les moteurs de spatialisation Windows (`Windows Sonic`, `Dolby Atmos`, `DTS Headphone:X`, y compris formats > 8 canaux) sans perte ni saturation de canaux.
- `[V]` **121** `[AUDIO][Beta]` Protection de la session `AudioHelper` contre les effets d'atténuation automatique des communications Windows (`Communication Ducking` via `SetDuckingPreference`) en respectant la limite native de capture loopback.
- `[E]` **122** `[AUDIO][Beta]` Garde anti-bouclage (`loopback feedback-loop guard`) empêchant toute capture récursive d'une sortie virtuelle liée au pont *(déjà en `v1.1.0` : `Program.cs`, `EndpointManager.IsKnownBridgeEndpoint`)*.
- `[V]` **123** `[AUDIO][Beta]` Normalisation bornée du volume maître Windows (gain max ≤ +24 dB et seuil de silence) pour conserver une intensité haptique cohérente sans amplifier le bruit de fond.
- `[E]` **124** `[AUDIO][Beta]` Conversion propre des flux multicanaux (`5.1` / `7.1`) vers les canaux haptiques gauche/droite avec pondération des graves (`LFE`) *(déjà en `v1.1.0` : `HapticsDspPipeline.cs` `DownmixToStereoWithLfe`)*.
- `[V]` **125** `[AUDIO][Beta]` Détection et assainissement immédiat des valeurs numériques anormales (`NaN`, `Infinity` via `float.IsFinite`, en plus des dénormaux) en entrée de flux audio.
- `[V]` **126** `[AUDIO][Beta]` Rééchantillonnage léger sans allocation (interpolation linéaire/cubique) lorsque la cadence de capture diffère de la cadence cible du moteur haptique.
- `[V]` **127** `[AUDIO][Beta]` Gestion propre de la mise en veille et sortie de veille Windows (`SystemEvents.PowerModeChanged`) sur les sessions WASAPI ouvertes.
- `[V]` **128** `[AUDIO][Beta]` Sélection explicite et mémorisée d'un périphérique de capture secondaire lorsque l'utilisateur sépare l'audio du jeu et le chat vocal.
- `[V]` **129** `[AUDIO][Beta]` Exposition d'indicateurs temps réel de santé audio (format actif, `CurrentPadding`, discontinuités, état de session) vers le Companion.
- `[V]` **130** `[AUDIO][Beta]` Réinitialisation automatique des états de filtres (`HapticsDspPipeline.Reset()`) lors d'une discontinuité de trames signalée par WASAPI (`AUDCLNT_BUFFERFLAGS_DATA_DISCONTINUITY`).
- `[V]` **131** `[AUDIO][RC]` Campagne d'endurance audio de 4 heures sur banc physique avec bascules répétées casque USB / DAC / HDMI / Bluetooth *(session 4 h jouée sans incident ; dérogation utilisateur explicite sur CSV 4 h : relevé intermédiaire `endurance_phase2_full.csv` AvgCpuPct=0.01%, MaxCpuPct=0.1%, Handles=547..550, MaxAudioPrivMB=36.2 MB, TotalErrors=0)*.
- `[V]` **132** `[AUDIO][RC]` Vérification d'absence totale de fuite de handles OS et d'objets COM après 100 cycles de réattachement périphérique in-process.
- `[V]` **133** `[AUDIO][RC]` Validation du comportement sous forte charge GPU/CPU en jeu réel sans craquement ni décrochage de la boucle audio.
- `[V]` **134** `[AUDIO][RC]` Contrôle de la consommation CPU moyenne et crête de `AudioHelper.exe` en veille comme en charge maximale.
- `[V]` **135** `[AUDIO][RC]` Audit final des journaux d'erreur WASAPI pour garantir l'absence de boucle de reconnexion infinie sur périphérique débranché.

---

## 7. Lot 5 — Chaîne DSP Haptique & Routage VCM (`136` à `160`)

### 7.1 Sous-lot 5A — Filtrage, Séparation Spectrale & Protection VCM (`AUDIO` — Jalon `Beta`)
- `[E]` **136** `[AUDIO][Beta]` Filtre passe-haut `DC-Blocker` IIR à phase minimale pour supprimer toute composante continue et protéger les bobines VCM *(déjà en `v1.1.0` : `HapticsDspPipeline.cs` Butterworth 2e ordre 27,5 Hz)*.
- `[V]` **137** `[AUDIO][Beta]` *Crossover* dual-band IIR dans `HapticsDspPipeline.cs` séparant les impacts sub-bass (< 80–120 Hz) des micro-textures médiums avec contrôle de gain indépendant par bande.
- `[E]` **138** `[AUDIO][Beta]` Utilisation de filtres IIR à phase minimale pour préserver la raideur des fronts d'attaque sans pré-écho temporel *(déjà en `v1.1.0` : `HapticsDspPipeline.cs`, `speaker_dsp.h`)*.
- `[E]` **139** `[AUDIO][Beta]` Limiteur d'excursion et de crête calibré sur la réponse mécanique des actionneurs VCM de la DualSense pour éviter la saturation et le talonnage *(déjà en `v1.1.0` : `HapticsDspPipeline.cs` `SoftKneeLimit`, `Program.cs` `SoftClipUnit`)*.
- `[V]` **140** `[AUDIO][Beta]` Protection thermique logicielle des actionneurs VCM par intégration de puissance moyenne glissante (`RMS²`) sur fenêtre longue.
- `[E]` **141** `[AUDIO][Beta]` Détecteur d'enveloppe transitoire rapide accentuant les impacts courts (tirs, chocs, pas) sans relever le bruit de fond continu *(déjà en `v1.1.0` : `Program.cs` `FollowHapticsEnvelope` + `HapticsEnvelopePunch`)*.
- `[E]` **142** `[AUDIO][Beta]` Courbe de compression dynamique douce (*soft-knee*) maintenant la lisibilité des détails faibles tout en contenant les explosions *(déjà en `v1.1.0` : `HapticsDspPipeline.cs` `SoftKneeLimit` 0.70f / 0.95f)*.
- `[E]` **143** `[AUDIO][Beta]` Séparation stéréo gauche/droite dédiée aux deux actionneurs VCM pour restituer la latéralisation des impacts *(déjà en `v1.1.0` : `HapticsDspPipeline.cs`, `Program.cs`)*.
- `[V]` **144** `[AUDIO][Beta]` Égalisation paramétrique légère (biquads IIR pré-calculés, zero-allocation) compensant les résonances propres du châssis de la DualSense.
- `[E]` **145** `[AUDIO][Beta]` Seuil de bruit intelligent (*noise gate* à relâchement progressif) coupant tout bourdonnement résiduel pendant les écrans de chargement silencieux *(déjà en `v1.1.0` : `Program.cs` `HapticsGateThreshold`)*.

### 7.2 Sous-lot 5B — Alignement Temporel, Transitions & Contrôle (`AUDIO` — Jalon `Beta` / `RC`)
- `[V]` **146** `[AUDIO][Beta]` Compensation de délai acoustique réglable (0 à 150 ms, `0 ms` par défaut, tampon statique ~58 Ko pré-alloué au démarrage) pour aligner la sensation haptique avec le retard audio TV/casque sans fil.
- `[V]` **147** `[AUDIO][Beta]` Tampon à ligne à retard sans allocation (`BoundedLatencyRingBuffer` étendu) avec interpolation/crossfade court garantissant une modification fluide du délai sans clic audio.
- `[V]` **148** `[AUDIO][Beta]` Rampes de fondu sans clic (`fade-in / fade-out` 5–10 ms) lors de chaque démarrage, pause, changement de profil ou coupure de lien manette.
- `[V]` **149** `[AUDIO][Beta]` Interpolation douce des coefficients de filtres et des gains lors de l'édition en direct des curseurs dans le Companion.
- `[V]` **150** `[AUDIO][Beta]` Réaction immédiate à l'état du lien propagé par `Radio-HID-Transport` / `Companion` (arrêt propre de l'émission haptique dès déconnexion ou mise en veille USB).
- `[V]` **151** `[AUDIO][Beta]` Adaptation automatique de la dynamique de sortie selon le mode de transport actif (`USB` pleine bande vs `Bluetooth` sous contrainte de débit).
- `[E]` **152** `[AUDIO][Beta]` Mode de prévisualisation / test haptique calibré permettant de vérifier chaque bande VCM depuis l'interface sans jeu lancé *(déjà en `v1.1.0` : `Program.cs` `AudioHelperTestHaptics`, `audio.cpp`)*.
- `[E]` **153** `[AUDIO][Beta]` Protection contre la double excitation simultanée lorsque le jeu émet déjà une vibration HID standard et que le mode audio-haptique est actif *(déjà en `v1.1.0` : `audio.cpp` `audio_haptics_replace_active`, `controller_output_policy.cpp`)*.
- `[V]` **154** `[AUDIO][Beta]` Export basse cadence (10–20 Hz, zero-allocation) de métriques de crête et de réduction de gain (RMS / Peak / Limiter) pour le vumètre de diagnostic Companion.
- `[V]` **155** `[AUDIO][Beta]` Chargement et validation des bornes de sécurité sur tous les paramètres DSP reçus depuis un preset du catalogue.
- `[V]` **156** `[AUDIO][RC]` Évaluation perceptive sur scénarios variés (FPS, course, action-RPG, cinématiques) pour valider l'absence de fatigue ou de saturation.
- `[V]` **157** `[AUDIO][RC]` Vérification de la neutralité temporelle des transitions de profil en pleine action.
- `[V]` **158** `[AUDIO][RC]` Contrôle de non-dérive des états internes des filtres IIR sur sessions continues de plusieurs heures *(session 4 h jouée sans incident ; dérogation utilisateur explicite sur CSV 4 h : relevé intermédiaire `endurance_phase2_full.csv` MaxAudioPrivMB=36.2 MB, TotalErrors=0)*.
- `[V]` **159** `[AUDIO][RC]` Validation du comportement de repli lorsque des paramètres de preset hors plage sont soumis (`AudioHelper.Tests`).
- `[V]` **160** `[AUDIO][RC]` Audit final de la chaîne DSP VCM par rapport aux objectifs de latence globale définis pour `v1.2.0`.

---

## 8. Lot 6 — Catalogue 2 050+ Presets, Anti-Cheat, Companion UI & Release (`161` à `200`)

### 8.1 Sous-lot 6A — Détection de Jeux Compatible Anti-Cheat (`COMP` — Jalon `Beta`)
- `[E]` **161** `[COMP][Beta]` Détection de jeux par inspection passive en lecture seule des métadonnées publiques de processus et chemins d'exécutables (zéro injection DLL, zéro hook, zéro ouverture de handle intrusif) *(déjà en `v1.1.0` : `ForegroundGameDetector.cs` `PROCESS_QUERY_LIMITED_INFORMATION`)*.
- `[V]` **162** `[COMP][Beta]` Résolution multi-critères étendue par *launchers* (`Steam` AppID / manifestes ACF, `Epic Games`, `Battle.net`, `EA App`, `Riot Client`, `HoYoverse`, `GOG`) pour distinguer le jeu réel de son lanceur.
- `[E]` **163** `[COMP][Beta]` Correspondance par empreinte de chemin normalisé et nom d'exécutable enfant afin d'éviter les faux positifs sur des processus génériques (`Launcher.exe`, `UnityCrashHandler`) *(déjà en `v1.1.0` : `game-library-scanner.ts` `NON_GAME_EXE_PATTERN`)*.
- `[V]` **164** `[COMP][Beta]` Arbitrage déterministe multi-instances basé sur la fenêtre au premier plan (`foreground window`) avec hystérésis temporelle (1,5–2 s) lors des Alt-Tab rapides.
- `[V]` **165** `[COMP][Beta]` Retour automatique vers le profil par défaut (et émission du reset gâchettes `093`) à la fermeture propre ou brutale du processus de jeu suivi (`IsProcessAlive`).
- `[E]` **166** `[COMP][Beta]` Liste d'exclusion explicite des processus système et utilitaires afin d'alléger le cycle de scrutation passive *(déjà en `v1.1.0` : `game-library-scanner.ts` `IGNORED_SYSTEM_EXECUTABLES`)*.
- `[V]` **167** `[COMP][Beta]` Cadencement adaptatif de la détection passive (intervalle allongé lorsque le PC est inactif ou en veille via `powerMonitor`).
- `[E]` **168** `[COMP][Beta]` Mode de verrouillage manuel d'un profil permettant de forcer un preset indépendamment de la détection automatique *(déjà en `v1.1.0` : `profile-selection-coordinator.ts`)*.
- `[V]` **169** `[COMP][Beta]` Audit de conformité anti-cheat sur banc réel confirmant l'absence totale d'alerte ou d'appel API suspect vis-à-vis de `Vanguard`, `Easy Anti-Cheat`, `BattlEye` et `Ricochet` *(dérogation utilisateur explicite : test manuel reporté hors blocage release `v1.2.0`)*.
- `[V]` **170** `[COMP][Beta]` Journalisation claire dans le Companion de la règle exacte ayant déclenché l'association d'un jeu à un preset.

### 8.2 Sous-lot 6B — Catalogue 2 050+ Presets & Sécurité des Mises à Jour (`COMP` — Jalon `Beta`)
- `[V]` **171** `[COMP][Beta]` Vérification cryptographique du manifeste de catalogue (`Ed25519` + `SHA-256`, signature CI `update-game-presets.yml` et clé publique embarquée) avant l'application de toute mise à jour locale ou distante.
- `[V]` **172** `[COMP][Beta]` *Rollback* atomique vers le catalogue `last-known-good` validé en cas d'échec de signature, de schéma invalide ou d'archive incomplète.
- `[V]` **173** `[COMP][Beta]` Mécanisme de *pinning* du profil actif pendant une session de jeu en cours lors d'une mise à jour à chaud du catalogue de 2 050+ presets (`PresetCatalogUpdater` ↔ `ProfileSelectionCoordinator`).
- `[E]` **174** `[COMP][Beta]` Préservation systématique des réglages marqués `userCustomized` lors de la fusion ou mise à jour d'un preset officiel du catalogue *(déjà en `v1.1.0` : `preset-catalog-updater.ts` `mergePresetCatalogs`)*.
- `[V]` **175** `[COMP][Beta]` Indexation mémoire rapide (`Map`) du catalogue (2 050+ entrées) pour maintenir une recherche instantanée (< 30 ms) dans l'interface.
- `[E]` **176** `[COMP][Beta]` Validation stricte du schéma de chaque preset chargé (bornes DSP, gâchettes, LED) avant transmission vers `AudioHelper.exe` ou le pont *(déjà en `v1.1.0` : `preset-catalog-updater.ts` `validateRemotePresetEntry`, à étendre aux nouveaux champs DSP Lot 5)*.
- `[E]` **177** `[COMP][Beta]` Support complet du mode hors-ligne premier (*offline-first*) sans erreur ni blocage au démarrage en l'absence d'accès réseau *(déjà en `v1.1.0` : `preset-catalog-updater.ts` `GAME_PRESET_CATALOG`)*.
- `[E]` **178** `[COMP][Beta]` Export et import individuel de profils utilisateur au format portable vérifié avec gestion propre des conflits de noms *(déjà en `v1.1.0` : `profile-io-service.ts`)*.
- `[V]` **179** `[COMP][Beta]` Négociation automatique de compatibilité côté Companion lorsque le RP2350 signale un démarrage après `watchdog_rollback` sur un slot antérieur.
- `[V]` **180** `[COMP][Beta]` Assistant de ré-appairage guidé dans l'UI lorsque `Radio-HID-Transport` signale un conflit de clé de liaison Bluetooth (`052`).

### 8.3 Sous-lot 6C — Ergonomie Companion, Confidentialité & Release (`COMP` — Jalon `RC`)
- `[E]` **181** `[COMP][RC]` Agrégation et *throttling* de la télémétrie haute fréquence côté processus principal Electron avant envoi vers le moteur de rendu React *(déjà en `v1.1.0` : `bridge-service.ts`)*.
- `[E]` **182** `[COMP][RC]` Mécanisme de *backpressure* UI suspendant les rafraîchissements graphiques non essentiels lorsque la fenêtre Companion est minimisée ou dans le *tray* *(déjà en `v1.1.0` : `main.ts` `MAIN_WINDOW_RETIRE_AFTER_HIDDEN_MS`)*.
- `[V]` **183** `[COMP][RC]` Raccourcis clavier globaux configurables avec détection de conflits et gestion des collisions plein écran.
- `[V]` **184** `[COMP][RC]` Retour visuel discret lors d'un changement de profil ou de mode compétitif (notification tray / OSD non intrusif sans vol de focus plein écran).
- `[V]` **185** `[COMP][RC]` Affichage clair dans l'interface de l'état de santé matériel RP2350 (slot actif `A`/`B`, motif du dernier boot, alerte thermique/*brownout*, qualité lien BT/USB).
- `[V]` **186** `[COMP][RC]` Générateur de bundle diagnostic anonymisé (`.zip`) regroupant logs, compteurs IPC/audio et état firmware pour le support.
- `[V]` **187** `[COMP][RC]` Filtre d'anonymisation automatique purgeant les chemins utilisateurs Windows, noms de machine (`os.hostname()`), adresses MAC complètes et identifiants personnels du bundle.
- `[V]` **188** `[COMP][RC]` Gestion propre des événements d'arrêt et fermeture de session Windows (`session-end` / récepteur système dédié malgré le retrait de `mainWindow` en tray `182`) avec sauvegarde immédiate des états et extinction propre des processus enfants.
- `[E]` **189** `[COMP][RC]` Démarrage minimisé fiable avec Windows (option utilisateur) sans fenêtre blanche flash ni ralentissement de l'ouverture de session *(déjà en `v1.1.0` : `main.ts` `--start-in-tray`)*.
- `[V]` **190** `[COMP][RC]` Vérification de cohérence et nettoyage automatique des fichiers `.tmp` / temporaires orphelins au démarrage du Companion.
- `[E]` **191** `[COMP][RC]` Contrôle automatique de conformité des licences et mentions `AGPL-3.0-only` dans les artefacts distribués *(déjà en `v1.1.0` : `release.yml`, `create-release-candidate.ps1`)*.
- `[E]` **192** `[COMP][RC]` Pipeline CI vérifiant la compilation reproductible des trois composants (Firmware RP2350, `AudioHelper.exe`, `Companion`) *(déjà en `v1.1.0` : `build.yml`, `companion.yml`, `release.yml`)*.
- `[V]` **193** `[COMP][RC]` Gate CI contrôlant automatiquement les budgets binaires (taille slot Flash A/B, empreinte mémoire `010`, `040`) face aux seuils de `v1.2.0`.
- `[V]` **194** `[COMP][RC]` Génération et vérification automatisée des empreintes `SHA-256` de tous les binaires, archives et installateurs de release.
- `[V]` **195** `[COMP][RC]` Revue croisée finale des 4 contrats inter-agents (`Boot/Rollback`, `Lien/Haptique`, `Profil/Audio`, `IPC/UI`) par le `Lead-Integrator`.
- `[V]` **196** `[COMP][RC]` Campagne finale d'injection de pannes de bout en bout sur banc matériel réel (coupure USB/alimentaire en flash, arrêt brutal `AudioHelper`, JSON corrompu, perte BT en jeu).
- `[V]` **197** `[COMP][RC]` Test d'endurance global multi-heures sur banc physique combinant jeu actif, télémétrie, mises à jour de catalogue à chaud et bascules de modes *(session 4 h jouée sans incident ; dérogation utilisateur explicite sur CSV 4 h — relevé intermédiaire `endurance_phase2_full.csv` 46 échantillons / ~23 min : AvgCpuPct=0.01%, MaxCpuPct=0.1%, Handles=547..550, MaxAudioPrivMB=36.2 MB, MaxBridgeWsMB=612.7 MB, TotalErrors=0, Ds5DropsCount=0)*.
- `[V]` **198** `[COMP][RC]` Vérification manuelle de l'archive diagnostic anonymisée générée en conditions réelles pour confirmer zéro fuite de donnée personnelle.
- `[ ]` **199** `[COMP][RC]` Rédaction et validation de la synthèse des changements vérifiés dans `CHANGELOG.md` pour `v1.2.0`.
- `[ ]` **200** `[COMP][RC]` Gel final des 200 chantiers, étiquetage `v1.2.0` et vérification des artefacts publiables.