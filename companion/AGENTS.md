# SenseBridge Companion — Règles de gestion de version

- À chaque mise à jour de l'application Companion, incrémenter le champ `"version"` dans `package.json` avant de compiler ou packager une nouvelle version.
- Ne modifier `BUNDLED_FIRMWARE_VERSION` dans `src/main/bridge-service.ts` (et les tests associés) **que** lorsque le firmware RP2350 change réellement ; ne pas le désynchroniser lors des mises à jour purement applicatives / UI.
