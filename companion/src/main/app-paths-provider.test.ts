import { describe, expect, it } from 'vitest';
import { AppPathsProvider, isTempArchivePath, redactLocalPaths } from './app-paths-provider';

describe('AppPathsProvider', () => {
  it('selects portable mode when portable.flag exists next to the executable', () => {
    const provider = new AppPathsProvider({
      execPath: 'D:\\PortableApps\\DS5_Bridge\\DS5 Bridge.exe',
      appDataPath: 'C:\\Users\\Alice\\AppData\\Roaming',
      tempDir: 'C:\\Users\\Alice\\AppData\\Local\\Temp',
      existsSync: (target) => target.endsWith('portable.flag'),
      canWriteDir: () => true
    });

    expect(provider.mode).toBe('portable');
    expect(provider.dataDir).toBe('D:\\PortableApps\\DS5_Bridge\\data');
    expect(provider.settingsFile).toBe('D:\\PortableApps\\DS5_Bridge\\data\\settings.json');
    expect(provider.backupsDir).toBe('D:\\PortableApps\\DS5_Bridge\\data\\backups');
    expect(provider.logsDir).toBe('D:\\PortableApps\\DS5_Bridge\\data\\logs');
    expect(provider.runningFromTempArchive).toBe(false);
    expect(provider.writeAccessOk).toBe(true);
  });

  it('selects standard %AppData% mode when neither portable.flag nor ./data exists', () => {
    const provider = new AppPathsProvider({
      execPath: 'C:\\Program Files\\DS5 Bridge\\DS5 Bridge.exe',
      appDataPath: 'C:\\Users\\Alice\\AppData\\Roaming',
      tempDir: 'C:\\Users\\Alice\\AppData\\Local\\Temp',
      existsSync: () => false,
      canWriteDir: () => true
    });

    expect(provider.mode).toBe('standard');
    expect(provider.dataDir).toBe('C:\\Users\\Alice\\AppData\\Roaming\\DS5 Bridge');
  });

  it('detects execution from an unextracted zip temp directory and marks writeAccessOk false', () => {
    const provider = new AppPathsProvider({
      execPath: 'C:\\Users\\Alice\\AppData\\Local\\Temp\\Temp1_DS5_Bridge.zip\\DS5 Bridge.exe',
      appDataPath: 'C:\\Users\\Alice\\AppData\\Roaming',
      tempDir: 'C:\\Users\\Alice\\AppData\\Local\\Temp',
      existsSync: () => false,
      canWriteDir: () => true
    });

    expect(provider.runningFromTempArchive).toBe(true);
    expect(provider.writeAccessOk).toBe(false);
    expect(isTempArchivePath('C:\\Temp\\7zO1234\\DS5 Bridge.exe')).toBe(true);
  });

  it('redacts Windows, UNC, and POSIX user/temp paths cleanly', () => {
    const raw = 'Failed reading C:\\Users\\ExampleUser\\AppData\\Roaming\\DS5 Bridge\\settings.json, \\\\NAS\\Share\\rom.iso and /home/example/roms/game.iso';
    const redacted = redactLocalPaths(raw);
    expect(redacted).not.toContain('ExampleUser');
    expect(redacted).not.toContain('example');
    expect(redacted).not.toContain('NAS');
    expect(redacted).toContain('<USER_DIR>');
    expect(redacted).toContain('<UNC_PATH>');
  });
});
