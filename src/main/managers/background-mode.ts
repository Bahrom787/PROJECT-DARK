/**
 * Keeps Aether running after its window is closed, so the AI Screen Assistant's shortcut goes on
 * working. Off unless the user turns it on (Settings → AI Screen Assistant). An icon in the
 * notification area (Windows) or the menu bar (macOS) shows all the time that Aether is running,
 * opens the window again and quits.
 */
import { Menu, Tray, type BrowserWindow } from 'electron';
import type { Translator } from '@shared/i18n';
import { debugLog } from '../paths';
import { trayIcon } from '../screen/picture';
import { TRAY_COLOR, TRAY_COLOR_2X, TRAY_MONO, TRAY_MONO_2X } from '../screen/tray-icons';

export interface BackgroundModeDeps {
  window: () => BrowserWindow | null;
  enabled: () => boolean;
  /** The screen assistant, from the icon's menu. */
  ask: () => void;
  quit: () => void;
  translator: () => Translator;
}

export class BackgroundMode {
  private tray: Tray | null = null;
  /** Aether is closing for good (an update is being installed). */
  leaving = false;

  constructor(private readonly deps: BackgroundModeDeps) {}

  /** Closing the window only hides it. Never without the icon, or Aether could not be found again. */
  keepsRunning(): boolean {
    return !this.leaving && this.deps.enabled() && this.tray !== null;
  }

  /** The setting or the language changed. */
  update(): void {
    if (!this.deps.enabled()) {
      this.tray?.destroy();
      this.tray = null;
      return;
    }
    const { t } = this.deps.translator();
    if (!this.tray) {
      const isMac = process.platform === 'darwin';
      try {
        this.tray = new Tray(isMac ? trayIcon(TRAY_MONO, TRAY_MONO_2X, true) : trayIcon(TRAY_COLOR, TRAY_COLOR_2X, false));
        // On macOS a click opens the menu.
        if (!isMac) this.tray.on('click', () => this.showWindow());
      } catch (error) {
        debugLog('tray', String(error));
        return;
      }
    }
    this.tray.setToolTip('Aether Browser');
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: t('Open Aether'), click: () => this.showWindow() },
        // The menu must leave the screen first, or it would be in the picture.
        { label: t('Answer what is on the screen'), click: () => setTimeout(() => this.deps.ask(), 300) },
        { type: 'separator' },
        { label: t('Quit'), click: () => this.deps.quit() },
      ]),
    );
  }

  hideWindow(): void {
    const win = this.deps.window();
    if (!win) return;
    // Hiding a full-screen window on macOS would leave an empty black space behind.
    if (process.platform === 'darwin' && win.isFullScreen()) {
      win.once('leave-full-screen', () => win.hide());
      win.setFullScreen(false);
    } else win.hide();
  }

  /** Shows the window again if it is put away. */
  bringBack(): void {
    if (this.deps.window()?.isVisible() === false) this.showWindow();
  }

  showWindow(): void {
    const win = this.deps.window();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}
