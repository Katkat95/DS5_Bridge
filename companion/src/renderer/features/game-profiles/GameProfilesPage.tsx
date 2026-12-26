import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconCheck,
  IconDeviceGamepad2,
  IconDownload,
  IconEdit,
  IconFolderOpen,
  IconPlus,
  IconRadar,
  IconRefresh,
  IconTrash,
  IconX
} from '@tabler/icons-react';
import {
  GAME_PROFILE_TEMPLATES,
  createGameProfileFromPreset,
  getActiveGamePresetCatalog,
  matchGamePresetById,
  searchActiveGamePresets,
  type GamePresetDefinition
} from '@shared/game-presets';
import type { HostPersonaMode, PollingRateMode } from '@shared/protocol';
import type { BridgeSnapshot, GameProfile, GameProfileSupportTier, PresetCatalogSource } from '@shared/types';
import './game-profiles.css';

function catalogSourceLabel(source: PresetCatalogSource): string {
  if (source === 'cache-up-to-date') return 'Cache Up to Date';
  if (source === 'update-available') return 'Update Available';
  return 'Embedded';
}

function resolveSupportTier(profile: GameProfile): GameProfileSupportTier | null {
  return profile.supportTier ?? matchGamePresetById(profile.presetId)?.supportTier ?? null;
}

function supportTierLabel(tier: GameProfileSupportTier): string {
  return tier === 'native' ? 'DualSense Native' : 'Genre Calibrated';
}

function profileSourceLabel(profile: GameProfile): string | null {
  if (profile.sourceKind === 'auto-rom') return 'Auto ROM';
  if (profile.sourceKind === 'auto-recomp') return 'Auto Recomp';
  if (profile.sourceKind === 'manual') return 'Manual';
  return null;
}

function isDualSenseNativeConfig(profile: GameProfile): boolean {
  return (
    profile.hostPersonaMode === 'dualsense'
    && !profile.quietMode
    && profile.speakerVolumePercent === 85
    && profile.triggerEffectIntensityPercent === 100
    && resolveSupportTier(profile) === 'native'
  );
}

export interface GameProfilesPageProps {
  readonly active: boolean;
  readonly snapshot: BridgeSnapshot;
  readonly busy: boolean;
}

function createDraftFromSettings(snapshot: BridgeSnapshot): GameProfile {
  const s = snapshot.settings;
  return {
    id: `game-custom-${Date.now().toString(36)}`,
    name: 'New Game Profile',
    presetId: null,
    steamAppId: null,
    executableName: null,
    bannerPath: null,
    autoDetected: false,
    userCustomized: true,
    lightbarColor: s.lightbarColor,
    lightbarBrightnessPercent: s.lightbarBrightnessPercent,
    speakerVolumePercent: s.speakerVolumePercent,
    quietMode: false,
    hapticsGainPercent: s.hapticsGainPercent,
    triggerEffectIntensityPercent: s.triggerEffectIntensityPercent,
    leftStickRadialDeadzonePercent: s.leftStickRadialDeadzonePercent,
    rightStickRadialDeadzonePercent: s.rightStickRadialDeadzonePercent,
    pollingRateMode: s.pollingRateMode,
    hostPersonaMode: null
  };
}

function hasCalibrationChanges(original: GameProfile | null, edited: GameProfile): boolean {
  if (!original) return true;
  return (
    original.lightbarColor !== edited.lightbarColor
    || original.lightbarBrightnessPercent !== edited.lightbarBrightnessPercent
    || original.speakerVolumePercent !== edited.speakerVolumePercent
    || original.quietMode !== edited.quietMode
    || original.hapticsGainPercent !== edited.hapticsGainPercent
    || original.triggerEffectIntensityPercent !== edited.triggerEffectIntensityPercent
    || original.leftStickRadialDeadzonePercent !== edited.leftStickRadialDeadzonePercent
    || original.rightStickRadialDeadzonePercent !== edited.rightStickRadialDeadzonePercent
    || original.pollingRateMode !== edited.pollingRateMode
    || original.hostPersonaMode !== edited.hostPersonaMode
    || Boolean(original.competitiveFastPath) !== Boolean(edited.competitiveFastPath)
    || (original.targetControllerType ?? 'any') !== (edited.targetControllerType ?? 'any')
  );
}

export function GameProfilesPage({ active, snapshot, busy }: GameProfilesPageProps) {
  const { gameProfiles, activeGameProfileId, gameAutoDetectEnabled, presetCatalogAutoCheckEnabled } = snapshot.settings;
  const catalogStatus = snapshot.presetCatalogStatus ?? null;
  const activeCatalog = getActiveGamePresetCatalog();
  const learnedExe = snapshot.diagnostics.learnedGameExecutable ?? null;
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [presetSearch, setPresetSearch] = useState('');
  const presetPickerRef = useRef<HTMLDivElement | null>(null);
  const { items: visibleCatalog, totalCount: filteredCatalogCount } = useMemo(
    () => (presetMenuOpen ? searchActiveGamePresets(presetSearch, 50) : { items: [], totalCount: 0 }),
    [presetMenuOpen, presetSearch, activeCatalog]
  );
  const [scanning, setScanning] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [catalogUpdateMessage, setCatalogUpdateMessage] = useState<string | null>(null);
  const [scanningDrives, setScanningDrives] = useState(false);
  const [profileDriveScanning, setProfileDriveScanning] = useState(false);
  const [profileDriveMessage, setProfileDriveMessage] = useState<string | null>(null);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState<GameProfile | null>(null);
  const [editingBaseline, setEditingBaseline] = useState<GameProfile | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'installed' | 'native' | 'calibrated' | 'customized'>('all');
  const [testingFeedback, setTestingFeedback] = useState(false);
  const [testFeedbackMessage, setTestFeedbackMessage] = useState<string | null>(null);
  const [bannerUrls, setBannerUrls] = useState<Record<string, string>>({});
  const bannerCacheByPathRef = useRef<Map<string, string>>(new Map());
  const autoScannedRef = useRef(false);

  useEffect(() => {
    if (!scanMessage || scanning || scanningDrives) {
      return;
    }
    const timer = window.setTimeout(() => {
      setScanMessage(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [scanMessage, scanning, scanningDrives]);

  useEffect(() => {
    if (!active || autoScannedRef.current || scanning || scanningDrives) {
      return;
    }
    if (!snapshot.settings.gameInitialScanDone || gameProfiles.length === 0) {
      autoScannedRef.current = true;
      void handleScanSteam();
    }
  }, [active, snapshot.settings.gameInitialScanDone, gameProfiles.length, scanning, scanningDrives]);

  const bannerCacheKey = useMemo(
    () => gameProfiles
      .filter((profile) => Boolean(profile.bannerPath))
      .map((profile) => `${profile.id}:${profile.bannerPath ?? ''}`)
      .join('\n'),
    [gameProfiles]
  );

  useEffect(() => {
    if (!presetMenuOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPresetMenuOpen(false);
      }
    }
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (presetPickerRef.current && target && !presetPickerRef.current.contains(target)) {
        setPresetMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [presetMenuOpen]);

  useEffect(() => {
    if (!editingProfile) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setEditingProfile(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingProfile]);

  useEffect(() => {
    let cancelled = false;
    async function loadBanners() {
      const next: Record<string, string> = {};
      const missing: GameProfile[] = [];
      for (const profile of gameProfiles) {
        if (!profile.bannerPath) continue;
        const cached = bannerCacheByPathRef.current.get(profile.bannerPath);
        if (cached) {
          next[profile.id] = cached;
        } else {
          missing.push(profile);
        }
      }
      if (missing.length > 0) {
        const fetched = await Promise.all(
          missing.map(async (profile) => {
            const pathKey = profile.bannerPath!;
            const dataUrl = await window.bridge.getGameBannerDataUrl(pathKey);
            return { id: profile.id, pathKey, dataUrl };
          })
        );
        for (const entry of fetched) {
          if (entry.dataUrl) {
            bannerCacheByPathRef.current.set(entry.pathKey, entry.dataUrl);
            next[entry.id] = entry.dataUrl;
          }
        }
      }
      if (!cancelled) {
        setBannerUrls(next);
      }
    }
    void loadBanners();
    return () => {
      cancelled = true;
    };
  }, [bannerCacheKey]);

  async function handleCheckCatalogUpdates() {
    setCheckingUpdates(true);
    setCatalogUpdateMessage(null);
    try {
      const status = await window.bridge.checkPresetCatalogUpdates();
      if (status.lastError) {
        setCatalogUpdateMessage(status.lastError);
      } else if (status.source === 'cache-up-to-date') {
        setCatalogUpdateMessage(`Catalog v${status.activeVersion} is up to date (${status.presetCount} profiles).`);
      } else {
        setCatalogUpdateMessage(`No newer catalog available (v${status.activeVersion}).`);
      }
    } catch (error) {
      setCatalogUpdateMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setCheckingUpdates(false);
    }
  }

  async function handleScanSteam() {
    setScanning(true);
    setScanMessage(null);
    try {
      const result = await window.bridge.scanInstalledGames();
      setScanMessage(
        result.addedCount > 0
          ? `Added ${result.addedCount} game profile(s) from Steam.`
          : `Steam scan complete (${result.totalDetected} catalog game(s) found).`
      );
    } catch (error) {
      setScanMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setScanning(false);
    }
  }

  async function handleScanAllDrives() {
    setScanningDrives(true);
    setScanMessage('Scanning drives…');
    try {
      const result = await window.bridge.scanAllDrivesForGames();
      const driveCount = result.scannedDrives?.length ?? 0;
      setScanMessage(
        result.addedCount > 0
          ? `Added ${result.addedCount} game profile(s) across ${driveCount} drive(s).`
          : `Drive scan complete (${result.totalDetected} game(s) matched across ${driveCount} drive(s)).`
      );
    } catch (error) {
      setScanMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setScanningDrives(false);
    }
  }

  async function handleScanProfileDrives() {
    if (!editingProfile) return;
    setProfileDriveScanning(true);
    setProfileDriveMessage('Scanning drives…');
    try {
      const result = await window.bridge.scanAllDrivesForGames({
        id: editingProfile.id,
        name: editingProfile.name,
        executableName: editingProfile.executableName,
        steamAppId: editingProfile.steamAppId,
        presetId: editingProfile.presetId
      });
      if (result.matchedExecutable) {
        setEditingProfile((prev) => (prev ? {
          ...prev,
          executableName: result.matchedExecutable ?? prev.executableName,
          bannerPath: result.matchedBannerPath ?? prev.bannerPath
        } : null));
        setProfileDriveMessage(`Found ${result.matchedExecutable}.`);
      } else {
        setProfileDriveMessage('No matching executable found on mounted drives.');
      }
    } catch (error) {
      setProfileDriveMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setProfileDriveScanning(false);
    }
  }

  async function handleImportPreset(preset: GamePresetDefinition) {
    setPresetMenuOpen(false);
    setPresetSearch('');
    const existing = gameProfiles.find((p) => p.presetId === preset.presetId);
    const profile = createGameProfileFromPreset(preset, {
      id: existing ? `${preset.presetId}-${Date.now().toString(36)}` : undefined
    });
    await window.bridge.upsertGameProfile(profile);
  }

  async function handleSaveEditor() {
    if (!editingProfile) return;
    const calibrationModified = hasCalibrationChanges(editingBaseline, editingProfile);
    const nextUserCustomized = Boolean(
      editingProfile.userCustomized
      || !editingProfile.autoDetected
      || calibrationModified
    );
    await window.bridge.upsertGameProfile({
      ...editingProfile,
      userCustomized: nextUserCustomized,
      name: editingProfile.name.trim() || 'Game Profile',
      executableName: editingProfile.executableName?.trim() || null,
      steamAppId: editingProfile.steamAppId?.trim() || null
    });
    setEditingProfile(null);
    setEditingBaseline(null);
  }

  async function handleBrowseExe() {
    if (!editingProfile) return;
    const exe = await window.bridge.browseGameExecutable();
    if (exe) {
      setEditingProfile({ ...editingProfile, executableName: exe });
    }
  }

  async function handleBrowseBanner() {
    if (!editingProfile) return;
    const bannerPath = await window.bridge.browseGameBanner(editingProfile.id);
    if (bannerPath) {
      setEditingProfile({ ...editingProfile, bannerPath });
    }
  }

  function handleCaptureCurrent() {
    if (!editingProfile) return;
    const s = snapshot.settings;
    setEditingProfile({
      ...editingProfile,
      lightbarColor: s.lightbarColor,
      lightbarBrightnessPercent: s.lightbarBrightnessPercent,
      speakerVolumePercent: s.speakerVolumePercent,
      hapticsGainPercent: s.hapticsGainPercent,
      triggerEffectIntensityPercent: s.triggerEffectIntensityPercent,
      leftStickRadialDeadzonePercent: s.leftStickRadialDeadzonePercent,
      rightStickRadialDeadzonePercent: s.rightStickRadialDeadzonePercent,
      pollingRateMode: s.pollingRateMode
    });
  }

  function handleSwitchToDualSenseNative() {
    if (!editingProfile) return;
    setEditingProfile({
      ...editingProfile,
      supportTier: 'native',
      hostPersonaMode: 'dualsense',
      quietMode: false,
      speakerVolumePercent: 85,
      triggerEffectIntensityPercent: 100
    });
  }

  function canResetToCatalog(profile: GameProfile): boolean {
    return Boolean(profile.userCustomized && profile.presetId && matchGamePresetById(profile.presetId));
  }

  async function handleResetToCatalog(profile: GameProfile) {
    const preset = matchGamePresetById(profile.presetId);
    if (!preset) return;
    const resetProfile: GameProfile = {
      ...createGameProfileFromPreset(preset, {
        id: profile.id,
        autoDetected: profile.autoDetected,
        bannerPath: profile.bannerPath
      }),
      executableName: profile.executableName,
      steamAppId: profile.steamAppId,
      userCustomized: false
    };
    await window.bridge.upsertGameProfile(resetProfile);
    if (editingProfile?.id === profile.id) {
      setEditingBaseline({ ...resetProfile });
      setEditingProfile({ ...resetProfile });
    }
  }

  async function handleTestProfileFeedback() {
    if (!editingProfile) return;
    setTestingFeedback(true);
    setTestFeedbackMessage(null);
    try {
      await window.bridge.testProfileFeedback(
        editingProfile.hapticsGainPercent,
        editingProfile.triggerEffectIntensityPercent
      );
      setTestFeedbackMessage('Test signal sent.');
    } catch (error) {
      setTestFeedbackMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setTestingFeedback(false);
    }
  }

  function matchesStatusFilter(profile: GameProfile): boolean {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'installed') return Boolean(profile.executableName || profile.autoDetected);
    if (statusFilter === 'native') return resolveSupportTier(profile) === 'native';
    if (statusFilter === 'calibrated') return resolveSupportTier(profile) === 'calibrated';
    return Boolean(profile.userCustomized);
  }

  const activeWithoutExe = activeGameProfileId
    ? gameProfiles.find((p) => p.id === activeGameProfileId && !p.executableName)
    : undefined;
  const heroProfile = activeGameProfileId
    ? gameProfiles.find((p) => p.id === activeGameProfileId) ?? null
    : null;
  const heroIsActive = Boolean(heroProfile && activeGameProfileId === heroProfile.id);
  const heroBannerUrl = heroProfile ? bannerUrls[heroProfile.id] : undefined;
  const gridProfiles = (heroProfile
    ? gameProfiles.filter((p) => p.id !== heroProfile.id)
    : gameProfiles).filter(matchesStatusFilter);

  return (
    <div
      className={`control-page game-profiles-page ${active ? 'active' : ''}`}
      role="tabpanel"
      id="control-panel-games"
      aria-labelledby="control-tab-games"
      aria-hidden={!active}
    >
      <div className="feature-heading">
        <div>
          <h2>Game Profiles</h2>
          <p>Automatically switch controller settings when a game launches.</p>
        </div>
        <div className="game-profiles-toolbar">
          <div className="game-profiles-toolbar-group">
            <button
              type="button"
              className="heading-action game-profiles-primary-action"
              disabled={busy || scanning || scanningDrives}
              onClick={() => void handleScanSteam()}
            >
              <IconRefresh size={15} />
              {scanning ? 'Scanning…' : 'Scan Installed Games'}
            </button>

            <button
              type="button"
              className="heading-action"
              disabled={busy || scanning || scanningDrives}
              onClick={() => void handleScanAllDrives()}
            >
              <IconRefresh size={15} />
              {scanningDrives ? 'Scanning drives…' : 'Scan All Drives'}
            </button>
          </div>

          <div className="game-profiles-toolbar-group">
            <div className="game-profiles-preset-picker" ref={presetPickerRef}>
              <button
                type="button"
                className="heading-action"
                aria-expanded={presetMenuOpen}
                aria-haspopup="menu"
                disabled={busy}
                onClick={() => setPresetMenuOpen((open) => !open)}
              >
                <IconDownload size={15} />
                Import Preset
              </button>
              {presetMenuOpen ? (
                <div className="game-profiles-preset-menu" role="menu">
                  <input
                    type="search"
                    className="game-profiles-preset-search"
                    value={presetSearch}
                    onChange={(event) => setPresetSearch(event.target.value)}
                    placeholder="Search catalog…"
                    aria-label="Search game preset catalog"
                  />
                  <span className="game-profiles-preset-group-label">Game Catalog</span>
                  {visibleCatalog.map((preset) => (
                    <button
                      key={preset.presetId}
                      type="button"
                      className="game-profiles-preset-item"
                      onClick={() => void handleImportPreset(preset)}
                    >
                      <span>{preset.name}</span>
                      <span className="game-profile-swatch game-profiles-preset-swatch" style={{ background: preset.lightbarColor }} />
                    </button>
                  ))}
                  {filteredCatalogCount === 0 ? (
                    <span className="game-profiles-preset-empty">No matching presets</span>
                  ) : null}
                  {filteredCatalogCount > 50 ? (
                    <span className="game-profiles-preset-empty">Refine search to see more presets</span>
                  ) : null}
                  <span className="game-profiles-preset-group-label">Templates</span>
                  {GAME_PROFILE_TEMPLATES.map((preset) => (
                    <button
                      key={preset.presetId}
                      type="button"
                      className="game-profiles-preset-item"
                      onClick={() => void handleImportPreset(preset)}
                    >
                      <span>{preset.name}</span>
                      <span className="game-profile-swatch game-profiles-preset-swatch" style={{ background: preset.lightbarColor }} />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="heading-action game-profiles-primary-action"
              disabled={busy}
              onClick={() => {
                const draft = createDraftFromSettings(snapshot);
                setEditingBaseline(null);
                setEditingProfile(draft);
              }}
            >
              <IconPlus size={15} />
              New Profile
            </button>

            <button
              type="button"
              aria-pressed={gameAutoDetectEnabled}
              className={`heading-action game-profiles-autodetect-btn ${gameAutoDetectEnabled ? 'active' : ''}`}
              title="Auto-detect running games"
              onClick={() => void window.bridge.setGameAutoDetectEnabled(!gameAutoDetectEnabled)}
            >
              <span className={`game-profiles-autodetect-led ${gameAutoDetectEnabled ? 'on' : ''}`} aria-hidden="true" />
              <IconRadar size={15} />
              {gameAutoDetectEnabled ? 'Auto-detect: On' : 'Auto-detect: Off'}
            </button>
          </div>
        </div>
      </div>

      {catalogStatus ? (
        <div className="game-profiles-catalog-bar">
          <div className="game-profiles-catalog-info">
            <span className="game-profiles-catalog-version">
              {`Catalog v${catalogStatus.activeVersion} · ${catalogStatus.presetCount} profiles`}
            </span>
            <span className={`game-profile-badge ${catalogStatus.source}`}>
              {catalogSourceLabel(catalogStatus.source)}
            </span>
            {catalogUpdateMessage ?? catalogStatus.lastError ? (
              <span className="game-profiles-catalog-feedback">
                {catalogUpdateMessage ?? catalogStatus.lastError}
              </span>
            ) : null}
          </div>
          <div className="game-profiles-catalog-actions">
            <label className="game-profiles-catalog-autocheck">
              <input
                type="checkbox"
                checked={presetCatalogAutoCheckEnabled}
                onChange={(e) => void window.bridge.setPresetCatalogAutoCheckEnabled(e.target.checked)}
              />
              <span>Auto-check at startup</span>
            </label>
            <button
              type="button"
              className="heading-action"
              disabled={busy || checkingUpdates || catalogStatus.checking}
              onClick={() => void handleCheckCatalogUpdates()}
            >
              <IconRefresh size={14} />
              {checkingUpdates || catalogStatus.checking ? 'Checking…' : 'Check for Updates'}
            </button>
          </div>
        </div>
      ) : null}

      {scanMessage ? (
        <div className="game-profiles-banner-notice" role="status">
          <span>{scanMessage}</span>
          <button
            type="button"
            className="game-profiles-notice-close"
            aria-label="Close"
            onClick={() => setScanMessage(null)}
          >
            <IconX size={14} />
          </button>
        </div>
      ) : null}

      {activeWithoutExe && learnedExe ? (
        <div className="game-profiles-banner-notice" role="status">
          <span>{`Detected ${learnedExe} while ${activeWithoutExe.name} is active.`}</span>
          <button
            type="button"
            className="heading-action"
            onClick={() => void window.bridge.linkExecutableToActiveGameProfile(learnedExe)}
          >
            Link Executable
          </button>
        </div>
      ) : null}

      {gameProfiles.length === 0 ? (
        <div className="game-profile-empty">
          <IconDeviceGamepad2 size={32} />
          <p>No game profiles yet. Scan your Steam library or import a preset to get started.</p>
        </div>
      ) : (
        <>
          {heroProfile ? (
            <section className={`game-profile-hero ${heroIsActive ? 'active' : ''}`} aria-label={heroProfile.name}>
              {heroBannerUrl ? (
                <img className="game-profile-hero-bg" src={heroBannerUrl} alt="" aria-hidden="true" />
              ) : (
                <div
                  className="game-profile-hero-bg"
                  style={{
                    background: `linear-gradient(120deg, ${heroProfile.lightbarColor}55, #0A0A0C 75%)`
                  }}
                  aria-hidden="true"
                />
              )}
              <div className="game-profile-hero-scrim" aria-hidden="true" />
              <div className="game-profile-hero-content">
                <div className="game-profile-hero-top">
                  {heroIsActive ? <span className="game-profile-badge active">Active</span> : null}
                  {heroProfile.autoDetected ? <span className="game-profile-badge">Auto Detected</span> : null}
                  {(() => {
                    const tier = resolveSupportTier(heroProfile);
                    return tier ? (
                      <span className={`game-profile-badge ${tier}`}>{supportTierLabel(tier)}</span>
                    ) : null;
                  })()}
                  {heroProfile.competitiveFastPath ? <span className="game-profile-badge">Competitive Fast-Path</span> : null}
                  {heroProfile.targetControllerType && heroProfile.targetControllerType !== 'any' ? (
                    <span className="game-profile-badge">
                      {heroProfile.targetControllerType === 'dualsense-edge' ? 'DualSense Edge' : 'DualSense'}
                    </span>
                  ) : null}
                  {(() => {
                    const sourceLabel = profileSourceLabel(heroProfile);
                    return sourceLabel ? (
                      <span className="game-profile-badge">{sourceLabel}</span>
                    ) : null;
                  })()}
                  {heroProfile.userCustomized ? <span className="game-profile-badge">Customized</span> : null}
                </div>
                <div className="game-profile-hero-title-row">
                  <h3>{heroProfile.name}</h3>
                  <span
                    className="game-profiles-preset-swatch"
                    style={{
                      background: heroProfile.lightbarColor,
                      boxShadow: `0 0 10px ${heroProfile.lightbarColor}99`
                    }}
                    aria-hidden="true"
                  />
                </div>
                <div className="game-profile-exe">
                  {heroProfile.executableName ?? 'No executable linked'}
                </div>
                <div className="game-profile-meta">
                  <span>{heroProfile.quietMode ? 'Audio Off' : `Speaker ${heroProfile.speakerVolumePercent}%`}</span>
                  <span>{`Haptics ${heroProfile.hapticsGainPercent}%`}</span>
                  <span>{`${heroProfile.pollingRateMode} Hz`}</span>
                </div>
                <div className="game-profile-hero-actions">
                  <button
                    type="button"
                    className={`heading-action game-profile-activate-btn ${heroIsActive ? 'active' : ''}`}
                    disabled={busy}
                    onClick={() => void window.bridge.applyGameProfile(heroIsActive ? null : heroProfile.id)}
                  >
                    <IconCheck size={14} />
                    {heroIsActive ? 'Restore Default' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="heading-action"
                    onClick={() => {
                      setEditingBaseline({ ...heroProfile });
                      setEditingProfile({ ...heroProfile });
                    }}
                  >
                    <IconEdit size={14} />
                    Edit
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          <div className="game-profiles-filter-bar" role="group" aria-label="Filter game profiles">
            {(
              [
                ['all', 'All'],
                ['installed', 'Installed'],
                ['native', 'DualSense Native'],
                ['calibrated', 'Genre Calibrated'],
                ['customized', 'Customized']
              ] as const
            ).map(([filterKey, label]) => (
              <button
                key={filterKey}
                type="button"
                className={`game-profiles-filter-pill ${statusFilter === filterKey ? 'active' : ''}`}
                aria-pressed={statusFilter === filterKey}
                onClick={() => setStatusFilter(filterKey)}
              >
                {label}
              </button>
            ))}
          </div>

          {gridProfiles.length > 0 ? (
            <div className="game-profiles-grid">
            {gridProfiles.map((profile) => {
            const isActive = activeGameProfileId === profile.id;
            const bannerUrl = bannerUrls[profile.id];
            return (
              <article key={profile.id} className={`game-profile-card ${isActive ? 'active' : ''}`}>
                <div className="game-profile-banner">
                  {bannerUrl ? (
                    <img src={bannerUrl} alt={profile.name} />
                  ) : (
                    <div
                      className="game-profile-banner-fallback"
                      style={{
                        background: `linear-gradient(135deg, ${profile.lightbarColor}66, #0f172a 80%)`
                      }}
                    >
                      {profile.name}
                    </div>
                  )}
                  <div className="game-profile-badges">
                    {isActive ? <span className="game-profile-badge active">Active</span> : null}
                    {profile.autoDetected ? <span className="game-profile-badge">Auto Detected</span> : null}
                    {(() => {
                      const tier = resolveSupportTier(profile);
                      return tier ? (
                        <span className={`game-profile-badge ${tier}`}>{supportTierLabel(tier)}</span>
                      ) : null;
                    })()}
                    {profile.competitiveFastPath ? <span className="game-profile-badge">Competitive Fast-Path</span> : null}
                    {profile.targetControllerType && profile.targetControllerType !== 'any' ? (
                      <span className="game-profile-badge">
                        {profile.targetControllerType === 'dualsense-edge' ? 'DualSense Edge' : 'DualSense'}
                      </span>
                    ) : null}
                    {(() => {
                      const sourceLabel = profileSourceLabel(profile);
                      return sourceLabel ? (
                        <span className="game-profile-badge">{sourceLabel}</span>
                      ) : null;
                    })()}
                    {profile.userCustomized ? <span className="game-profile-badge">Customized</span> : null}
                  </div>
                </div>

                <div className="game-profile-body">
                  <div className="game-profile-title-row">
                    <h3>{profile.name}</h3>
                    <span
                      className="game-profiles-preset-swatch"
                      style={{
                        background: profile.lightbarColor,
                        boxShadow: `0 0 8px ${profile.lightbarColor}88`
                      }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="game-profile-exe">
                    {profile.executableName ?? 'No executable linked'}
                  </div>
                  <div className="game-profile-meta">
                    <span>{profile.quietMode ? 'Audio Off' : `Speaker ${profile.speakerVolumePercent}%`}</span>
                    <span>{`Haptics ${profile.hapticsGainPercent}%`}</span>
                    <span>{`${profile.pollingRateMode} Hz`}</span>
                  </div>
                  <div className="game-profile-actions">
                    <button
                      type="button"
                      className={`heading-action game-profile-activate-btn ${isActive ? 'active' : ''}`}
                      disabled={busy}
                      onClick={() => void window.bridge.applyGameProfile(isActive ? null : profile.id)}
                    >
                      <IconCheck size={14} />
                      {isActive ? 'Restore Default' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      className="heading-action game-profile-icon-btn"
                      aria-label={`Edit ${profile.name}`}
                      onClick={() => {
                        setEditingBaseline({ ...profile });
                        setEditingProfile({ ...profile });
                      }}
                    >
                      <IconEdit size={14} />
                    </button>
                    {canResetToCatalog(profile) ? (
                      <button
                        type="button"
                        className="heading-action game-profile-icon-btn"
                        aria-label={`Reset ${profile.name} to catalog`}
                        title="Reset to Catalog"
                        onClick={() => void handleResetToCatalog(profile)}
                      >
                        <IconRefresh size={14} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="heading-action danger game-profile-icon-btn"
                      aria-label={`Delete ${profile.name}`}
                      onClick={() => void window.bridge.deleteGameProfile(profile.id)}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
            </div>
          ) : statusFilter !== 'all' ? (
            <div className="game-profile-empty">
              <p>No profiles match the selected filter.</p>
            </div>
          ) : null}
        </>
      )}

      {editingProfile ? (
        <div className="game-profile-editor-backdrop" role="dialog" aria-modal="true" aria-label="Edit Game Profile">
          <div className="game-profile-editor-modal">
            <div className="game-profile-title-row">
              <div className="game-profile-editor-heading">
                <h3>Edit Game Profile</h3>
                {(() => {
                  const tier = resolveSupportTier(editingProfile);
                  return tier ? (
                    <span className={`game-profile-badge ${tier}`}>{supportTierLabel(tier)}</span>
                  ) : null;
                })()}
              </div>
              <div className="game-profile-editor-heading">
                <button
                  type="button"
                  className="heading-action"
                  disabled={isDualSenseNativeConfig(editingProfile)}
                  onClick={handleSwitchToDualSenseNative}
                >
                  Switch to DualSense Native
                </button>
                <button type="button" className="heading-action" onClick={handleCaptureCurrent}>
                  Capture Current Settings
                </button>
              </div>
            </div>

            <div className="game-profile-editor-grid">
              <label className="game-profile-field">
                <span>Game Name</span>
                <input
                  type="text"
                  value={editingProfile.name}
                  onChange={(e) => setEditingProfile({ ...editingProfile, name: e.target.value })}
                />
              </label>

              <label className="game-profile-field">
                <span>Steam AppID</span>
                <input
                  type="text"
                  placeholder="e.g. 3321460"
                  value={editingProfile.steamAppId ?? ''}
                  onChange={(e) => setEditingProfile({ ...editingProfile, steamAppId: e.target.value || null })}
                />
              </label>

              <label className="game-profile-field full">
                <span>Executable (.exe)</span>
                <div className="game-profile-inline-row">
                  <input
                    type="text"
                    placeholder="e.g. CrimsonDesert.exe"
                    value={editingProfile.executableName ?? ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, executableName: e.target.value || null })}
                  />
                  <button type="button" className="heading-action" onClick={() => void handleBrowseExe()}>
                    <IconFolderOpen size={14} />
                    Browse
                  </button>
                  <button
                    type="button"
                    className="heading-action"
                    disabled={profileDriveScanning}
                    onClick={() => void handleScanProfileDrives()}
                  >
                    <IconRefresh size={14} />
                    {profileDriveScanning ? 'Scanning drives…' : 'Scan All Drives'}
                  </button>
                </div>
                {profileDriveMessage ? (
                  <span className="game-profile-exe">{profileDriveMessage}</span>
                ) : null}
              </label>

              <label className="game-profile-field full">
                <span>Banner Image</span>
                <div className="game-profile-inline-row">
                  <input
                    type="text"
                    placeholder="Auto-fetched from Steam or custom image"
                    value={editingProfile.bannerPath ?? ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, bannerPath: e.target.value || null })}
                  />
                  <button type="button" className="heading-action" onClick={() => void handleBrowseBanner()}>
                    <IconFolderOpen size={14} />
                    Browse Image
                  </button>
                </div>
              </label>

              <label className="game-profile-field">
                <span>{`Lightbar Color (${editingProfile.lightbarColor})`}</span>
                <input
                  type="color"
                  value={editingProfile.lightbarColor}
                  onChange={(e) => setEditingProfile({ ...editingProfile, lightbarColor: e.target.value })}
                />
              </label>

              <label className="game-profile-field">
                <span>{`Lightbar Brightness (${editingProfile.lightbarBrightnessPercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingProfile.lightbarBrightnessPercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, lightbarBrightnessPercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>{`Speaker Volume (${editingProfile.speakerVolumePercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingProfile.speakerVolumePercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, speakerVolumePercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>{`Haptics Gain (${editingProfile.hapticsGainPercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={editingProfile.hapticsGainPercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, hapticsGainPercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>{`Adaptive Triggers (${editingProfile.triggerEffectIntensityPercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingProfile.triggerEffectIntensityPercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, triggerEffectIntensityPercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>Polling Rate</span>
                <select
                  value={editingProfile.pollingRateMode}
                  onChange={(e) => setEditingProfile({ ...editingProfile, pollingRateMode: e.target.value as PollingRateMode })}
                >
                  <option value="250">250 Hz</option>
                  <option value="500">500 Hz</option>
                  <option value="1000">1000 Hz</option>
                </select>
              </label>

              <label className="game-profile-field">
                <span>Controller</span>
                <select
                  value={editingProfile.targetControllerType ?? 'any'}
                  onChange={(e) => setEditingProfile({
                    ...editingProfile,
                    targetControllerType: e.target.value as 'any' | 'dualsense' | 'dualsense-edge'
                  })}
                >
                  <option value="any">Any</option>
                  <option value="dualsense">DualSense</option>
                  <option value="dualsense-edge">DualSense Edge</option>
                </select>
              </label>

              <label className="game-profile-field">
                <span>{`Left Stick Deadzone (${editingProfile.leftStickRadialDeadzonePercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={editingProfile.leftStickRadialDeadzonePercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, leftStickRadialDeadzonePercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>{`Right Stick Deadzone (${editingProfile.rightStickRadialDeadzonePercent}%)`}</span>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={editingProfile.rightStickRadialDeadzonePercent}
                  onChange={(e) => setEditingProfile({ ...editingProfile, rightStickRadialDeadzonePercent: Number(e.target.value) })}
                />
              </label>

              <label className="game-profile-field">
                <span>Host Controller</span>
                <select
                  value={editingProfile.hostPersonaMode ?? ''}
                  onChange={(e) => setEditingProfile({
                    ...editingProfile,
                    hostPersonaMode: (e.target.value || null) as HostPersonaMode | null
                  })}
                >
                  <option value="">Keep current</option>
                  <option value="dualsense">DualSense</option>
                  <option value="dualsense-edge">DualSense Edge</option>
                  <option value="ds4">DualShock 4</option>
                  <option value="xbox">Xbox 360</option>
                </select>
                {editingProfile.hostPersonaMode ? (
                  <span className="game-profile-persona-warning">
                    Changing host controller briefly reconnects USB (1–2 s).
                  </span>
                ) : null}
              </label>

              <label className="game-profile-field">
                <span>Audio Off (Quiet Mode)</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editingProfile.quietMode}
                  className={`switch ${editingProfile.quietMode ? 'on' : ''}`}
                  onClick={() => setEditingProfile({ ...editingProfile, quietMode: !editingProfile.quietMode })}
                />
              </label>

              <label className="game-profile-field">
                <span>Competitive Fast-Path</span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Competitive Fast-Path"
                  aria-checked={Boolean(editingProfile.competitiveFastPath)}
                  className={`switch ${editingProfile.competitiveFastPath ? 'on' : ''}`}
                  onClick={() => setEditingProfile({
                    ...editingProfile,
                    competitiveFastPath: !editingProfile.competitiveFastPath
                  })}
                />
              </label>
            </div>

            {testFeedbackMessage ? (
              <div className="game-profile-test-status" role="status">{testFeedbackMessage}</div>
            ) : null}

            <div className="game-profile-actions">
              <button
                type="button"
                className="heading-action"
                disabled={!snapshot.status?.controllerConnected || testingFeedback}
                onClick={() => void handleTestProfileFeedback()}
              >
                {testingFeedback ? 'Testing…' : 'Test Triggers & Haptics'}
              </button>
              {canResetToCatalog(editingProfile) ? (
                <button
                  type="button"
                  className="heading-action"
                  onClick={() => void handleResetToCatalog(editingProfile)}
                >
                  <IconRefresh size={14} />
                  Reset to Catalog
                </button>
              ) : null}
              <button
                type="button"
                className="heading-action"
                onClick={() => {
                  setProfileDriveMessage(null);
                  setTestFeedbackMessage(null);
                  setEditingProfile(null);
                }}
              >
                Cancel
              </button>
              <button type="button" className="heading-action" onClick={() => void handleSaveEditor()}>
                Save Profile
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
