# Contributing

## Commit Style

Use short, prefixed commit messages so the purpose is clear at a glance:

- `feat:` for new user-facing behavior.
- `fix:` for bug fixes.
- `docs:` for documentation-only changes.
- `chore:` for repository maintenance, release setup, or other non-feature work.
- `refactor:` for code changes that should not alter behavior.
- `test:` for test-only changes.
- `build:` for build system, dependency, or packaging changes.
- `ci:` for GitHub Actions and other automation changes.

Keep the summary in the imperative mood when it reads naturally, for example
`docs: update PC firmware notes`.

## Checks Before Committing

Run these validation commands inside `companion/` before committing or opening a pull request:

- `npm run typecheck` — verify TypeScript types for both main and renderer processes.
- `npm run localize:check` — ensure `master.en.json` and all 8 translation catalogs are in sync.
- `npm run test:companion` — run the full Vitest unit and rendered test suite.
- `npm run presets:export` — regenerate `companion/release-assets/presets/presets-manifest.json` and `presets-catalog.json` if any game presets were added or modified.

Do not include personal information (real names, private emails, local user profile paths), secrets, API tokens, or large build binaries (`.exe`, `.uf2`, `.elf`) in commits.

## Anti-Cheat, Security & Privacy Rules

To keep **DS5 Bridge** safe alongside kernel-level anti-cheat systems and respectful of user privacy, all contributions **must** adhere to the following strict boundaries:

- **Passive Process Detection Only:** Foreground game detection must rely solely on `PROCESS_QUERY_LIMITED_INFORMATION` (read-only Windows API queries). Never use `SetWindowsHookEx`, DLL injection, memory reading/writing, or invasive process handles.
- **Zero Third-Party Kernel Drivers:** Do not introduce virtual controller kernel drivers (e.g., ViGEmBus, HidHide) or custom unsigned kernel drivers. The RP2350 bridge enumerates natively as a standard USB HID + Audio device.
- **Zero Macros or Input Automation:** Hardware shortcuts and the opt-in backup mouse must remain pure 1:1 HID actions. Do not add rapid-fire, recoil compensation, turbo, or scripted input macros.
- **Zero Telemetry (Offline-First):** Never add analytics, crash-reporting beacons, tracking identifiers, or unsolicited background network calls. Network access is strictly opt-in (manual catalog or release checks with SHA-256 verification).

## Changelog Policy

Every significant change to the codebase (RP2350 firmware, Electron/React Companion, `AudioHelper`), game preset catalog, documentation, or CI/CD workflows **must** update the `[Unreleased]` section of [CHANGELOG.md](./CHANGELOG.md) in bilingual **EN / FR** *Keep a Changelog* format:

- Update both the `## English` and `## Français` `[Unreleased]` sections under the appropriate subsections (`Added` / `Ajouté`, `Changed` / `Modifié`, `Fixed` / `Corrigé`, `Security & Privacy` / `Sécurité & Confidentialité`, etc.).
- Never include personal information, secrets, or local filesystem paths in changelog entries.
- When preparing a release, move the `[Unreleased]` entries under `[X.Y.Z] - YYYY-MM-DD` (leaving a fresh empty `[Unreleased]` section above it) and update the comparison links at the bottom of `CHANGELOG.md`.

