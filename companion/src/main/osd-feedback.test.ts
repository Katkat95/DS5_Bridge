import { describe, expect, it, vi } from 'vitest';
import {
  OSD_WINDOW_HEIGHT,
  OSD_WINDOW_WIDTH,
  OsdFeedbackCoordinator,
  createOsdWindowOptions,
  dispatchVisualFeedback,
  normalizeVisualFeedbackMode,
  renderOsdHtml,
  type OsdWindowHandle
} from './osd-feedback';

describe('osd-feedback (task 184)', () => {
  it('builds non-focus-stealing OSD window options positioned at top-right', () => {
    const options = createOsdWindowOptions({ x: 0, y: 0, width: 1920, height: 1040 });
    expect(options.focusable).toBe(false);
    expect(options.skipTaskbar).toBe(true);
    expect(options.alwaysOnTop).toBe(true);
    expect(options.show).toBe(false);
    expect(options.width).toBe(OSD_WINDOW_WIDTH);
    expect(options.height).toBe(OSD_WINDOW_HEIGHT);
    expect(options.x).toBe(1920 - OSD_WINDOW_WIDTH - 18);
    expect(options.y).toBe(18);
  });

  it('escapes HTML in rendered OSD markup', () => {
    const html = renderOsdHtml({
      kind: 'profile-change',
      title: 'Profile <script>',
      subtitle: 'Game & "Test"',
      accent: 'competitive'
    });
    expect(html).toContain('Profile &lt;script&gt;');
    expect(html).toContain('Game &amp; &quot;Test&quot;');
    expect(html).not.toContain('<script>');
  });

  it('dispatches visual feedback according to VisualFeedbackMode', () => {
    const showOsd = vi.fn();
    const showTrayNotification = vi.fn();
    const event = {
      kind: 'competitive-mode' as const,
      title: 'Competitive Mode',
      subtitle: 'Fast Path Enabled',
      accent: 'competitive' as const
    };

    dispatchVisualFeedback('off', event, { showOsd, showTrayNotification });
    expect(showOsd).not.toHaveBeenCalled();
    expect(showTrayNotification).not.toHaveBeenCalled();

    dispatchVisualFeedback('osd', event, { showOsd, showTrayNotification });
    expect(showOsd).toHaveBeenCalledTimes(1);
    expect(showTrayNotification).not.toHaveBeenCalled();

    dispatchVisualFeedback('tray', event, { showOsd, showTrayNotification });
    expect(showTrayNotification).toHaveBeenCalledWith({
      title: 'Competitive Mode',
      body: 'Fast Path Enabled',
      silent: true
    });

    dispatchVisualFeedback('both', event, { showOsd, showTrayNotification });
    expect(showOsd).toHaveBeenCalledTimes(2);
    expect(showTrayNotification).toHaveBeenCalledTimes(2);
    expect(normalizeVisualFeedbackMode('invalid')).toBe('osd');
  });

  it('shows OSD via showInactive without stealing focus and auto-hides after duration', () => {
    vi.useFakeTimers();
    const handle: OsdWindowHandle = {
      isDestroyed: vi.fn(() => false),
      setBounds: vi.fn(),
      setAlwaysOnTop: vi.fn(),
      setIgnoreMouseEvents: vi.fn(),
      loadURL: vi.fn(),
      showInactive: vi.fn(),
      hide: vi.fn(),
      destroy: vi.fn()
    };

    const coordinator = new OsdFeedbackCoordinator({
      createWindow: () => handle,
      getWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 })
    });

    coordinator.show({
      kind: 'profile-change',
      title: 'Game Profile',
      subtitle: 'Apex Legends',
      durationMs: 1500
    });

    expect(handle.setAlwaysOnTop).toHaveBeenCalledWith(true, 'screen-saver');
    expect(handle.setIgnoreMouseEvents).toHaveBeenCalledWith(true);
    expect(handle.showInactive).toHaveBeenCalledTimes(1);
    expect(handle.hide).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    expect(handle.hide).toHaveBeenCalledTimes(1);

    coordinator.dispose();
    expect(handle.destroy).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
