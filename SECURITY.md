[← Back to README / Retour au README](./README.md) · [English](#english) · [Français](#français)

# Security Policy / Politique de sécurité

---

## English

### Supported Versions

Security fixes are provided for the latest minor release line:

| Version | Supported |
| :--- | :---: |
| `1.3.x` | Yes |
| `< 1.3.0` | No (please upgrade) |

### Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report privately via **GitHub Private Vulnerability Reporting**:
1. Open **Security → Advisories → Report a vulnerability** on `Katkat95/DS5_Bridge`.
2. Include a clear description, affected component (RP2350 firmware, Electron Companion, `AudioHelper`, or preset catalog verification), reproduction steps, and potential impact.

We will acknowledge receipt as soon as possible and coordinate a fix and disclosure once verified.

### Verification & Integrity

- Always verify downloaded release artifacts against the official **`SHA256SUMS.txt`** attached to each GitHub Release.
- Preset catalog manifests are signed with **Ed25519** and verified offline before application.
- Never commit private signing keys, tokens, or local user data to the repository.

---

## Français

### Versions prises en charge

Les correctifs de sécurité sont fournis pour la dernière branche mineure :

| Version | Prise en charge |
| :--- | :---: |
| `1.3.x` | Oui |
| `< 1.3.0` | Non (veuillez mettre à jour) |

### Signaler une vulnérabilité

Merci de **ne pas** ouvrir d'issue GitHub publique pour une faille de sécurité.

Utilisez plutôt le **signalement privé GitHub** :
1. Rendez-vous dans **Security → Advisories → Report a vulnerability** sur `Katkat95/DS5_Bridge`.
2. Décrivez clairement le composant concerné (firmware RP2350, Companion Electron, `AudioHelper` ou vérification du catalogue de presets), les étapes pour reproduire et l'impact potentiel.

Nous accuserons réception dès que possible afin de préparer un correctif avant toute divulgation publique.

### Vérification & intégrité

- Vérifiez toujours les fichiers téléchargés à l'aide du fichier officiel **`SHA256SUMS.txt`** joint à chaque release GitHub.
- Les manifestes du catalogue de presets sont signés avec **Ed25519** et vérifiés hors-ligne avant application.
- Ne commitez jamais de clés privées de signature, de jetons d'accès ou de données locales personnelles.
