// Electron entry point, ported from Kitsune Input. Enable Node's on-disk compile
// cache before the main process modules load, so later launches reuse their
// compiled code instead of recompiling it. Keep this file free of local imports
// so nothing loads before the cache is on.
import path from 'node:path';
import nodeModule from 'node:module';
import { app } from 'electron';

const COMPILE_CACHE_FLUSH_DELAY_MS = 30_000;

let compileCacheEnabled = false;
try {
  // Node keys entries by file content, so a new build never reuses stale code.
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- keep top-level imports minimal before cache init.
  const fs = require('node:fs') as typeof import('node:fs');
  const execDir = path.dirname(path.resolve(process.execPath));
  const isPortable = fs.existsSync(path.join(execDir, 'portable.flag'))
    || fs.existsSync(path.join(execDir, 'data'));
  const cacheBaseDir = isPortable ? path.join(execDir, 'data') : app.getPath('userData');
  const result = nodeModule.enableCompileCache?.(path.join(cacheBaseDir, 'Compile Cache'));
  compileCacheEnabled = result?.status === nodeModule.constants?.compileCacheStatus?.ENABLED
    || result?.status === nodeModule.constants?.compileCacheStatus?.ALREADY_ENABLED;
} catch {
  // The cache is only an optimization; start normally without it.
}

// Disable GPU acceleration and unused Chromium background features to reduce
// idle RAM/VRAM footprint alongside full-screen games.
try {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch(
    'disable-features',
    'MediaRouter,AutofillServerCommunication,SpareRendererForSitePerProcess'
  );
} catch {
  // Optional optimization; continue normally if Electron switches are unavailable.
}

// eslint-disable-next-line @typescript-eslint/no-require-imports -- must load after the cache is enabled.
require('./main');

if (compileCacheEnabled) {
  // Persist entries once startup and deferred modules have compiled rather than
  // relying only on a clean process exit to write them.
  void app.whenReady().then(() => {
    setTimeout(() => {
      try { nodeModule.flushCompileCache?.(); } catch { /* optional */ }
    }, COMPILE_CACHE_FLUSH_DELAY_MS).unref();
  });
}
