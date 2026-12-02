# AGENTS.md — Règles de Travail & Gouvernance Multi-Agents (`DS5_Bridge`)

## 1. Identité du Projet & Cadre Pérenne
- **Dépôt :** `Katkat95/DS5_Bridge` (licence `AGPL-3.0-only`).
- **Architecture :** Firmware embarqué sur Raspberry Pi Pico 2 W (`RP2350` + `CYW43439`, C/C++), moteur audio/haptique temps réel `AudioHelper.exe` (`.NET 9.0` / `WASAPI`), et application hôte `Companion` (`Electron` / `React` / `TypeScript`), incluant la gestion du catalogue de presets (2 050+ profils et mises à jour hors-ligne d'abord avec contrôle d'intégrité).
- **Principe de versionnement :** Ce document fixe le cadre durable du projet. Les objectifs, chantiers et garde-fous propres à une release donnée vivent dans un fichier de feuille de route dédié par version (ex. `ROADMAP_v1.2.0.md`, puis `ROADMAP_v1.3.0.md`, etc.), et l'historique des livraisons validées est consigné dans `CHANGELOG.md`.

## 2. Règles Non Négociables (Mémoire Permanente)
1. **Rôle précis et exclusif par agent :** Chaque agent est spécialiste d'un périmètre délimité. Il n'exécute que les tâches de son rôle et n'intervient pas directement dans le cœur d'un autre domaine ; toute interaction passe par un contrat d'interface explicite.
2. **Zéro effet Big Bang :** Interdiction des refontes massives transversales ou des livraisons en bloc non séquencées. Chaque intervention cible **un seul jalon actif**, **un périmètre précis** et **un incrément atomique vérifiable** avant tout commit.
3. **Progression par jalons (`Alpha` → `Beta` → `RC`) :** Toute version majeure ou mineure significative progresse en trois étapes :
   - **Alpha :** socles critiques, sécurité matérielle/mémoire, robustesse des échanges et chemins minimaux stables.
   - **Beta :** fonctionnalités complètes de la version, cas limites terrain, compatibilité et intégration inter-composants.
   - **RC :** endurance, ergonomie/télémétrie, arrêt système propre, vérification des artefacts/empreintes et gel de release.
4. **Invariants techniques du projet :**
   - **RP2350 :** aucune allocation dynamique après démarrage, budgets Flash/SRAM surveillés avec marge, banques SRAM déterministes pour les flux critiques, et accès `BOOTSEL` / `SWD` requis avant tout test destructif en mémoire non volatile.
   - **Audio temps réel (`AudioHelper.exe`) :** zéro allocation sur le chemin chaud audio (`ArrayPool` / `Span` / types valeur) et horloges monotones uniquement.
   - **Détection, catalogue & confidentialité :** détection de jeux strictement passive en lecture seule (aucune injection ni hook incompatible avec les anti-cheat), préservation des personnalisations utilisateur (`userCustomized` et verrouillage du profil actif pendant une mise à jour de catalogue), et purge des données personnelles dans tout export de diagnostic.
5. **Preuve avant clôture :** Distinguer clairement ce qui est conçu ou compilé de ce qui est vérifié sur cible réelle. Aucune tâche n'est considérée comme validée sans critère de vérification observable (test, mesure d'empreinte/latence, test d'injection de panne ou contrôle de contrat).

## 3. Les 4 Agents Spécialisés & Rôle d'Arbitrage

| Agent | Rôle & Périmètre Durable | Interdictions (Hors Périmètre) |
|---|---|---|
| **`FW-Silicon-AntiBrick`** | Silicium `RP2350`, partitionnement/sécurité flash, récupération/rollback matériel, isolation mémoire/MPU/DMA/PIO, horloges, thermique/alimentation et chemins rapides bas niveau. | Logique catalogue/UI Companion, traitement DSP audio `.NET 9.0`, pile radio/HID haut niveau. |
| **`Radio-HID-Transport`** | Transport `USB` et `Bluetooth` (`L2CAP`, `AFH`, gestion d'énergie/veille, appairage/clés, bascule filaire/sans-fil), télémétrie batterie et traitement des entrées/gâchettes/LED. | Partitionnement flash bas niveau, moteur DSP `AudioHelper.exe`, détection de jeux/UI Companion. |
| **`Audio-DSP-VCM`** | `AudioHelper.exe` (`.NET 9.0`) : capture/rendu `WASAPI` temps réel, ordonnancement audio, résilience des périphériques/sessions Windows, filtrage et routage haptique vers les actionneurs `VCM`. | Registres/partitions `RP2350`, gestion radio/USB, catalogue/UI `Companion`. |
| **`Companion-Catalog-Guard`** | Application `Companion` (`Electron`/`React`/`TypeScript`), bus `IPC` et résilience des connexions hôtes, détection passive de jeux, gestion du catalogue de presets et de ses mises à jour, ergonomie/télémétrie UI, diagnostic anonymisé, arrêt système propre et conformité build/release. | Routage mémoire/matériel `RP2350`, primitives DSP internes de `AudioHelper.exe`. |

- **Arbitrage transversal (`Lead-Integrator`) :** Valide les évolutions de contrats entre agents, arbitre les budgets partagés (Flash, SRAM, latence, charge CPU/UI) et autorise le passage d'un jalon (`Alpha` → `Beta` → `RC`) ou la clôture d'une version.

## 4. Contrats d'Échange Inter-Agents
- **Firmware ↔ Companion :** partage l'état de démarrage, le slot ou l'image active, les motifs de réinitialisation/alerte matérielle et le niveau de compatibilité de protocole afin d'adapter le comportement de l'hôte (notamment après un retour arrière).
- **Radio/HID ↔ Audio & DSP VCM :** partage l'état réel de la liaison (`USB`, `Bluetooth`, déconnecté, suspendu) et la disponibilité du canal de sortie afin de synchroniser les transitions et éviter l'émission vers un lien indisponible.
- **Companion ↔ Audio & DSP VCM :** transmet le contexte de profil actif (en respectant le verrouillage d'un profil en cours de session) et reçoit l'état de santé/latence de la session audio.
- **IPC Hôte ↔ UI Companion :** impose une validation stricte des messages échangés, une reprise propre sur rupture de connexion et une régulation du flux de télémétrie pour préserver la réactivité temps réel.

## 5. Principe des Roadmaps par Version & Transition de Release
1. **Pendant une version en cours (ex. `v1.2.0-wip`) :** les agents piochent uniquement dans la roadmap de la version active, selon le jalon courant (`Alpha`, `Beta` ou `RC`).
2. **À la clôture d'une version (ex. `v1.2.0`) :** les résultats vérifiés, les points clés et les empreintes de release sont enregistrés dans `CHANGELOG.md`, et la roadmap achevée est marquée comme close ou archivée.
3. **À l'ouverture de la version suivante (ex. `v1.3.0`) :** un nouveau fichier de feuille de route est créé avec les nouveaux chantiers répartis entre les **mêmes 4 agents** et les **mêmes jalons (`Alpha` → `Beta` → `RC`)**, sans réécrire les règles permanentes de `AGENTS.md`.

## 6. Protocole d'Invocation d'un Agent
Pour chaque session ou tâche, préciser :
1. **L'agent** (`FW-Silicon-AntiBrick`, `Radio-HID-Transport`, `Audio-DSP-VCM` ou `Companion-Catalog-Guard`).
2. **La version et le jalon actifs** (ex. `v1.2.0-wip` — jalon `Alpha`).
3. **La tâche unique ciblée** et **le critère de vérification attendu** avant validation.