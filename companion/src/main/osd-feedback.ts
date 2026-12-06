import type { OsdFeedbackEvent, VisualFeedbackMode } from '../shared/types';

export const OSD_DEFAULT_DURATION_MS = 2200;
export const OSD_WINDOW_WIDTH = 300;
export const OSD_WINDOW_HEIGHT = 72;
const OSD_SCREEN_MARGIN = 18;

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OsdWindowOptions {
  width: number;
  height: number;
  x: number;
  y: number;
  frame: false;
  transparent: true;
  resizable: false;
  movable: false;
  minimizable: false;
  maximizable: false;
  closable: false;
  focusable: false;
  skipTaskbar: true;
  alwaysOnTop: true;
  show: false;
  hasShadow: false;
  webPreferences: {
    contextIsolation: true;
    nodeIntegration: false;
    sandbox: true;
  };
}

export interface OsdWindowHandle {
  isDestroyed(): boolean;
  setBounds(bounds: { x: number; y: number; width: number; height: number }): void;
  setAlwaysOnTop(flag: boolean, level?: 'screen-saver'): void;
  setIgnoreMouseEvents(ignore: boolean): void;
  loadURL(url: string): Promise<void> | void;
  showInactive(): void;
  hide(): void;
  destroy(): void;
}

export interface TrayFeedbackNotification {
  title: string;
  body: string;
  silent: boolean;
}

export function normalizeVisualFeedbackMode(value: unknown): VisualFeedbackMode {
  switch (value) {
    case 'osd':
    case 'tray':
    case 'both':
    case 'off':
      return value;
    default:
      return 'osd';
  }
}

export function createOsdWindowOptions(workArea: DisplayWorkArea): OsdWindowOptions {
  const x = Math.round(workArea.x + Math.max(0, workArea.width - OSD_WINDOW_WIDTH - OSD_SCREEN_MARGIN));
  const y = Math.round(workArea.y + OSD_SCREEN_MARGIN);
  return {
    width: OSD_WINDOW_WIDTH,
    height: OSD_WINDOW_HEIGHT,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOsdHtml(event: OsdFeedbackEvent): string {
  const accentColor = event.accent === 'competitive' ? '#38bdf8' : '#818cf8';
  const title = escapeHtml(event.title);
  const subtitle = escapeHtml(event.subtitle);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; background: transparent; overflow: hidden; font-family: "Segoe UI", system-ui, sans-serif; user-select: none; }
  .pill {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    height: 100%;
    padding: 12px 16px;
    border-radius: 12px;
    background: rgba(15, 18, 28, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #f8fafc;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: ${accentColor};
    flex-shrink: 0;
  }
  .copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .subtitle { font-size: 11px; color: rgba(226, 232, 240, 0.82); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
  <div class="pill" role="status" aria-live="polite">
    <span class="dot" aria-hidden="true"></span>
    <div class="copy">
      <div class="title">${title}</div>
      <div class="subtitle">${subtitle}</div>
    </div>
  </div>
</body>
</html>`;
}

export function dispatchVisualFeedback(
  mode: VisualFeedbackMode,
  event: OsdFeedbackEvent,
  handlers: {
    showOsd: (event: OsdFeedbackEvent) => void;
    showTrayNotification: (notification: TrayFeedbackNotification) => void;
  }
): void {
  if (mode === 'off') {
    return;
  }
  if (mode === 'osd' || mode === 'both') {
    handlers.showOsd(event);
  }
  if (mode === 'tray' || mode === 'both') {
    handlers.showTrayNotification({
      title: event.title,
      body: event.subtitle,
      silent: true
    });
  }
}

export interface OsdFeedbackCoordinatorDeps {
  createWindow: (options: OsdWindowOptions) => OsdWindowHandle;
  getWorkArea: () => DisplayWorkArea;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export class OsdFeedbackCoordinator {
  private window: OsdWindowHandle | null = null;
  private hideTimer: unknown = null;

  constructor(private readonly deps: OsdFeedbackCoordinatorDeps) {}

  show(event: OsdFeedbackEvent): void {
    const workArea = this.deps.getWorkArea();
    const options = createOsdWindowOptions(workArea);

    if (!this.window || this.window.isDestroyed()) {
      this.window = this.deps.createWindow(options);
      this.window.setAlwaysOnTop(true, 'screen-saver');
      this.window.setIgnoreMouseEvents(true);
    } else {
      this.window.setBounds({
        x: options.x,
        y: options.y,
        width: options.width,
        height: options.height
      });
    }

    const html = renderOsdHtml(event);
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
    void this.window.loadURL(dataUrl);
    this.window.showInactive();

    const clearTimer = this.deps.clearTimer ?? ((handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>));
    const setTimer = this.deps.setTimer ?? ((callback, ms) => globalThis.setTimeout(callback, ms));
    if (this.hideTimer !== null) {
      clearTimer(this.hideTimer);
    }
    const duration = Math.max(800, event.durationMs ?? OSD_DEFAULT_DURATION_MS);
    this.hideTimer = setTimer(() => {
      this.hideTimer = null;
      if (this.window && !this.window.isDestroyed()) {
        this.window.hide();
      }
    }, duration);
  }

  dispose(): void {
    const clearTimer = this.deps.clearTimer ?? ((handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>));
    if (this.hideTimer !== null) {
      clearTimer(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy();
    }
    this.window = null;
  }
}
