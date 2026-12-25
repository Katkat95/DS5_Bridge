import { describe, expect, it } from 'vitest';
import type { GameProfile } from '../shared/types';
import {
  createAutoEmulatorProfile,
  pruneMissingAutoCreatedProfiles,
  shouldAutoCreateEmulatorProfile
} from './auto-profile-factory';
import { reconcileAutoDetectedProfiles } from './preset-catalog-updater';

describe('auto-profile-factory', () => {
  it('only creates emulator ROM profiles when opt-in is enabled and title is a real game', () => {
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: false,
        executableName: 'rpcs3.exe',
        queryTitle: "Demon's Souls",
        existingProfiles: []
      })
    ).toBe(false);

    // Bare emulator menus must never spawn profiles.
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: true,
        executableName: 'RetroArch.exe',
        queryTitle: 'RetroArch',
        existingProfiles: []
      })
    ).toBe(false);
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: true,
        executableName: 'rpcs3.exe',
        queryTitle: 'RPCS3 0.0.34',
        existingProfiles: []
      })
    ).toBe(false);

    // Arbitrary non-emulator apps must be ignored.
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: true,
        executableName: 'chrome.exe',
        queryTitle: 'YouTube',
        existingProfiles: []
      })
    ).toBe(false);

    // Valid ROM title passes.
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: true,
        executableName: 'shadPS4.exe',
        queryTitle: 'Bloodborne',
        existingProfiles: []
      })
    ).toBe(true);
  });

  it('prevents duplicate profiles using normalized title matching', () => {
    const existing = createAutoEmulatorProfile({
      executableName: 'rpcs3.exe',
      title: "Demon's Souls"
    });
    expect(
      shouldAutoCreateEmulatorProfile({
        enabled: true,
        executableName: 'rpcs3.exe',
        queryTitle: "demon's souls",
        existingProfiles: [existing]
      })
    ).toBe(false);
  });

  it('protects auto-rom and auto-recomp profiles during Update Game Presets Catalog reconciliation', () => {
    const autoRom = createAutoEmulatorProfile({
      executableName: 'rpcs3.exe',
      title: 'Unique Uncatalogued Test ROM',
      sourceKind: 'auto-rom'
    });
    const autoRecomp = createAutoEmulatorProfile({
      executableName: 'longshot.exe',
      title: 'Longshot Recomp',
      sourceKind: 'auto-recomp'
    });

    const result = reconcileAutoDetectedProfiles([autoRom, autoRecomp]);
    expect(result.upgradedCount).toBe(0);
    expect(result.profiles[0]).toBe(autoRom);
    expect(result.profiles[1]).toBe(autoRecomp);
  });

  it('prunes uncustomized auto-created profiles when their ROM/recomp file is deleted', () => {
    const deletedRom = createAutoEmulatorProfile({
      executableName: 'pcsx2-qt.exe',
      title: 'Shadow of the Colossus',
      sourceFilePath: 'E:\\ROMs\\PS2\\sotc.iso',
      bannerPath: 'C:\\banners\\sotc.jpg'
    });
    const customizedRom: GameProfile = {
      ...createAutoEmulatorProfile({
        executableName: 'pcsx2-qt.exe',
        title: 'ICO',
        sourceFilePath: 'E:\\ROMs\\PS2\\ico.iso'
      }),
      userCustomized: true
    };
    const noSourcePath = createAutoEmulatorProfile({
      executableName: 'dolphin.exe',
      title: 'Wind Waker'
    });

    const result = pruneMissingAutoCreatedProfiles(
      [deletedRom, customizedRom, noSourcePath],
      () => false
    );

    expect(result.removedProfileIds).toEqual([deletedRom.id]);
    expect(result.removedBannerPaths).toEqual(['C:\\banners\\sotc.jpg']);
    expect(result.profiles.map((p) => p.id)).toEqual([customizedRom.id, noSourcePath.id]);
  });
});
