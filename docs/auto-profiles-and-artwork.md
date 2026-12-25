# Auto-Created Profiles & Artwork (ROMs & Recomps) — Architecture & Plan

This document specifies how **DS5 Bridge Companion** (Windows) supports opt-in on-the-fly profile creation and artwork lookup for **emulated ROMs** and **PC recomps** while preserving offline-first privacy, clean profile lists, and **Update Game Presets Catalog** safety.

## Goals & Guardrails

1. **Strictly opt-in (`autoCreateEmulatorProfiles`, default `false`)**
   - Off by default so existing users never get unexpected profiles.
2. **Only reliable sources trigger creation**
   - Known emulators (`isEmulatorExecutable` in `companion/src/shared/game-detection-rules.ts`) when `extractEmulatorRomTitle(windowTitle)` returns a real game title (never the bare emulator name such as `"RetroArch"`, `"RPCS3"`, or `"Dolphin"`).
   - Recomps launched from user-configured directories (planned follow-up) — never arbitrary Windows executables.
3. **Deduplication & non-destructive updates**
   - Check `normalizeSearchText(profile.name)` before creating a profile.
   - Mark auto-created profiles with `sourceKind: 'auto-rom' | 'auto-recomp'`.
   - Once edited by the user, `userCustomized: true` protects the profile permanently.
4. **`Update Game Presets Catalog` safety**
   - `reconcileAutoDetectedProfiles()` in `companion/src/main/preset-catalog-updater.ts` explicitly skips profiles with `sourceKind === 'auto-rom' || sourceKind === 'auto-recomp'`.
   - Catalog updates can therefore never overwrite, replace, or corrupt auto-created ROM/recomp profiles.
5. **Deleted ROM / recomp cleanup**
   - When a profile carries a `sourceFilePath` (e.g., ROM or recomp executable path), `pruneMissingAutoCreatedProfiles(profiles, fileExists)` removes uncustomized `auto-rom` / `auto-recomp` profiles whose source file no longer exists on disk and returns their `bannerPath` values so existing banner garbage collection cleans them up.
   - Profiles with `userCustomized: true` or without a `sourceFilePath` are **never** auto-deleted.

## Artwork Pipeline (Offline-First)

All downloaded or imported banners reuse the existing `companion/src/main/game-library-scanner.ts` security guards:
- Saved inside `userData/game-banners` and verified by `isCanonicalBannerPathInDir()`
- Restricted to `ALLOWED_BANNER_EXTENSIONS` (`.jpg`, `.jpeg`, `.png`, `.webp`)
- Size-capped to `MAX_BANNER_FILE_BYTES` (`10 MB`) with a `5 s` download timeout

Resolution priority (Steps 2 & 3):
1. **Local `.exe` icon / local file** (100% offline, via `ProcessIconDataUrlResolver.cs` or user-picked `bannerPath`)
2. **Libretro Thumbnails** (`thumbnails.libretro.com`, opt-in, free, no API key — retro ROM covers)
3. **SteamGridDB** (opt-in, user-supplied API key stored locally — recomps & modern games)
4. **Default fallback** if no artwork matches

## Implementation Phases

### Phase 1 — Settings, Catalog Guard & Pure Profile Factory ✅
- `companion/src/shared/types.ts`: added `GameProfileSourceKind`, optional `sourceKind` / `sourceFilePath` on `GameProfile`, and `autoCreateEmulatorProfiles: boolean`.
- `companion/src/main/settings-store.ts`: default `autoCreateEmulatorProfiles: false`, normalize/persist `sourceKind` & `sourceFilePath` in `normalizeGameProfiles()`, preserve setting across bridge reset.
- `companion/src/main/preset-catalog-updater.ts`: skip `sourceKind === 'auto-rom' | 'auto-recomp'` inside `reconcileAutoDetectedProfiles()`.
- `companion/src/main/auto-profile-factory.ts`: pure helpers (`isBareEmulatorTitle`, `shouldAutoCreateEmulatorProfile`, `createAutoEmulatorProfile`, `pruneMissingAutoCreatedProfiles`).
- `companion/src/main/auto-profile-factory.test.ts`: unit tests covering menu filtering, deduplication, catalog update protection, and deleted-ROM cleanup.

### Phase 2 — `game-artwork-resolver.ts` ✅
- Added `companion/src/main/game-artwork-resolver.ts` (strictly offline-first): local cache lookup → opt-in `Libretro Thumbnails` → opt-in `SteamGridDB` (Bearer API key), reusing `game-library-scanner.ts` guards (`isCanonicalBannerPathInDir`, `ALLOWED_BANNER_EXTENSIONS`, `MAX_BANNER_FILE_BYTES`, `5 s` timeout).
- Added mocked unit tests in `companion/src/main/game-artwork-resolver.test.ts`.

### Phase 3 — Main/Preload IPC & Foreground Wiring ✅
- Wired `autoCreateEmulatorProfiles` into `BridgeService` foreground detection (`shouldAutoCreateEmulatorProfile` → `createAutoEmulatorProfile` → immediate `candidates` dispatch).
- Exposed `bridge:setAutoCreateEmulatorProfiles` and `bridge:resolveGameArtwork` IPC handlers in `main.ts` and `preload.ts`.
- UI toggles / SteamGridDB API key input / "Find Banner" button can now consume those IPC endpoints directly in `GameProfilesPage` / Settings.
