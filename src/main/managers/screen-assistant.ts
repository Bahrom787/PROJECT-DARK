/**
 * The AI Screen Assistant (Aether 2.4) as the system sees it: a global shortcut, a small window
 * of its own above every program (also above full-screen ones), and one picture of a monitor for
 * each press. What happens with the picture is decided in ../screen/screen-flow.ts.
 *
 * The window is an ordinary, visible one. It is not hidden from screen recording or screen
 * sharing (no setContentProtection), keeps its own name and can be seen by anyone who sees the
 * screen; the assistant is for studying and everyday work, not for getting past rules. What
 * another program protects from capture stays black in the picture.
 *
 * It does not need the browser window: it works while that one is minimised, behind another
 * program or on another monitor, and, when the user turns it on, after it was closed.
 */
import { app, BrowserWindow, dialog, globalShortcut, screen, session, shell, systemPreferences, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { HudDragSession, hudBounds, translationTarget, type HudDragPhase } from '@shared/hud';
import type { Translator } from '@shared/i18n';
import {
  SCREEN_DETAIL_PIXELS,
  PressFilter,
  globalAccelerator,
  parsePermissions,
  windowDisplay,
  type ScreenAiSettings,
  type ScreenDisplay,
  type ScreenInfo,
  type ScreenPermission,
  type ScreenState,
} from '@shared/screen-ai';
import { effectiveKeybindings, type Settings } from '@shared/settings';
import type { Rect } from '@shared/types';
import { SCREEN_URL } from '@shared/url';
import type { AiManager } from '../ai/ai-manager';
import type { AppDatabase } from '../db/database';
import { PRELOAD_INTERNAL, debugLog } from '../paths';
import { CaptureError, PictureStore, pictureBytes, pictureFileName, preparePicture, takePicture } from '../screen/picture';
import { ScreenFlow } from '../screen/screen-flow';

/** Kept outside the settings, so no page, backup, theme file or sync can grant them. */
const PERMISSIONS_KEY = 'screenAi.permissions';
const KEEP_KEY = 'screenAi.keepScreenshots';

/** Time for the assistant's own window to leave the screen before a new picture. */
const HIDE_MS = 180;
/** The hidden window is closed after this, to give its memory back. */
const IDLE_CLOSE_MS = 5 * 60_000;
/** While an answer is written, the window is updated at most this often. */
const STREAM_MS = 60;

export interface ScreenAssistantDeps {
  db: AppDatabase;
  settings: () => Settings;
  save: (patch: Partial<ScreenAiSettings>) => void;
  ai: AiManager;
  translator: () => Translator;
  /** Restarts Aether after the usual questions about typed text and downloads. */
  restart: () => void;
  /** Opens Settings → AI Screen Assistant (or the connections) in the browser window. */
  openSettings: (section: 'screen-ai' | 'ai') => void;
}

export class ScreenAssistant {
  private window: BrowserWindow | null = null;
  private readonly flow: ScreenFlow;
  private readonly drag = new HudDragSession();
  private readonly pictures = new PictureStore(join(app.getPath('userData'), 'screen-assistant'));
  /** The keys registered with the system now. */
  private keys: string | null = null;
  private shortcut: ScreenInfo['shortcut'] = { registered: false, problem: 'off' };
  private suspended = false;
  private readonly presses = new PressFilter(() => {
    if (this.deps.settings().screenAi.enabled) void this.flow.toggle();
  });
  private idleTimer: NodeJS.Timeout | null = null;
  private streamTimer: NodeJS.Timeout | null = null;
  private lastSent = 0;
  /** The monitor the window was put on when it opened. */
  private shownOn: number | null = null;

  constructor(private readonly deps: ScreenAssistantDeps) {
    this.flow = new ScreenFlow({
      settings: () => this.deps.settings(),
      language: () => {
        const name = translationTarget(this.deps.translator().locale);
        return name === 'Uzbek' ? 'Uzbek (Latin script)' : name;
      },
      t: (text, vars) => this.deps.translator().t(text, vars),
      displays: () => this.displays(),
      cursorDisplay: () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id,
      mayCapture: () => this.access() !== 'needed',
      // Asking for a picture is what makes macOS show its question and list Aether in the settings.
      requestAccess: async () => {
        await takePicture({ id: -1, name: '', width: 16, height: 16, scale: 1, primary: false, workArea: { x: 0, y: 0, width: 16, height: 16 } }, 0).catch(() => undefined);
      },
      capture: (display) => this.capture(display),
      keep: async (picture) => {
        if (!this.keepsScreenshots()) return false;
        await this.pictures.save(picture);
        return true;
      },
      permissions: () => this.permissions(),
      allowAlways: (p) => this.deps.db.setJson(PERMISSIONS_KEY, [...this.permissions().filter((x) => x.providerId !== p.providerId || x.origin !== p.origin), p].slice(-50)),
      lastStatus: (id) => this.deps.ai.status(id),
      check: (id) => this.deps.ai.check(id),
      ask: (request, onEvent) => this.deps.ai.ask(request, onEvent),
      cancel: (id) => this.deps.ai.cancel(id),
      chooseModel: (providerId, model) => this.deps.save({ providerId, model }),
      changed: (state) => this.changed(state),
      newId: () => randomUUID(),
    });
  }

  // ---------------- the shortcut ----------------

  /** Registers the shortcut from Settings with the system, or lets go of it. */
  applyShortcut(): void {
    const settings = this.deps.settings();
    const wanted = settings.screenAi.enabled ? effectiveKeybindings(settings, process.platform)['ai.screen'] : null;
    const result = globalAccelerator(wanted, process.platform);
    const keys = result.ok && !this.suspended ? result.keys : null;
    if (keys !== this.keys) {
      if (this.keys) globalShortcut.unregister(this.keys);
      this.keys = null;
      if (keys) {
        try {
          if (globalShortcut.register(keys, () => this.pressed())) this.keys = keys;
        } catch (error) {
          debugLog('screen shortcut', String(error));
        }
      }
    }
    if (this.suspended) return;
    this.shortcut = result.ok ? { registered: this.keys !== null, problem: this.keys ? null : 'taken' } : { registered: false, problem: result.problem };
  }

  /** While a new shortcut is recorded in Settings, the old one must reach that page as keys. */
  suspend(on: boolean): void {
    if (this.suspended === on) return;
    this.suspended = on;
    this.applyShortcut();
  }

  /** The shortcut, from the system or (when the system kept it from us) from a browser window. */
  pressed(): void {
    if (this.deps.settings().screenAi.enabled) this.presses.press();
  }

  // ---------------- monitors and pictures ----------------

  private displays(): ScreenDisplay[] {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d) => ({
      id: d.id,
      name: d.label.slice(0, 120),
      width: d.bounds.width,
      height: d.bounds.height,
      scale: d.scaleFactor,
      primary: d.id === primary,
      workArea: { ...d.workArea },
    }));
  }

  private access(): ScreenInfo['access'] {
    if (process.platform !== 'darwin') return 'not-asked-by-system';
    return systemPreferences.getMediaAccessStatus('screen') === 'granted' ? 'granted' : 'needed';
  }

  private async capture(display: ScreenDisplay) {
    if (this.window?.isVisible()) {
      this.window.hide();
      await new Promise((r) => setTimeout(r, HIDE_MS));
    }
    const { t } = this.deps.translator();
    try {
      const image = await takePicture(display, screen.getAllDisplays().length);
      return preparePicture(image, SCREEN_DETAIL_PIXELS[this.deps.settings().screenAi.detail]);
    } catch (error) {
      debugLog('screen capture', String(error));
      if (error instanceof CaptureError && error.problem === 'not-found') {
        throw new Error(t('The system did not say which picture belongs to this monitor, so none was used.'), { cause: error });
      }
      throw new Error(t('The system gave no picture of the screen. Try again; if it keeps happening, check the screen recording permission.'), { cause: error });
    }
  }

  // ---------------- what the user allowed ----------------

  private permissions(): ScreenPermission[] {
    return parsePermissions(this.deps.db.getJson<unknown>(PERMISSIONS_KEY));
  }

  private keepsScreenshots(): boolean {
    return this.deps.db.getJson<unknown>(KEEP_KEY) === true;
  }

  async info(): Promise<ScreenInfo> {
    return {
      shortcut: this.shortcut,
      displays: this.displays().map(({ id, name, width, height, primary }) => ({ id, name, width, height, primary })),
      access: this.access(),
      permissions: this.permissions(),
      keepScreenshots: this.keepsScreenshots(),
      saved: await this.pictures.usage(),
    };
  }

  revoke(providerId: string, origin: string): void {
    this.deps.db.setJson(
      PERMISSIONS_KEY,
      this.permissions().filter((p) => p.providerId !== providerId || p.origin !== origin),
    );
  }

  setKeep(keep: boolean): void {
    this.deps.db.setJson(KEEP_KEY, keep);
  }

  clearSaved(): Promise<number> {
    return this.pictures.clear();
  }

  async openSavedFolder(): Promise<void> {
    await shell.openPath(this.pictures.folder);
  }

  /** macOS: the page of System Settings where screen recording is allowed. */
  async openAccessSettings(): Promise<void> {
    if (process.platform === 'darwin') await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  }

  /** macOS applies the permission only to a program started after it was given. */
  restart(): void {
    this.deps.restart();
  }

  // ---------------- what the window asks for ----------------

  isScreen(contents: WebContents): boolean {
    return !!this.window && !this.window.isDestroyed() && this.window.webContents === contents;
  }

  state(): ScreenState {
    return this.flow.current();
  }

  get steps(): Pick<ScreenFlow, 'allow' | 'useModel' | 'setMode' | 'ask' | 'retry' | 'stop' | 'close' | 'currentPicture'> {
    return this.flow;
  }

  async newPicture(displayId: number | null): Promise<void> {
    await this.flow.open(displayId ?? undefined);
  }

  /** Saves this picture where the user says, once. */
  async savePicture(): Promise<boolean> {
    const picture = this.flow.currentPicture();
    const win = this.window;
    if (!picture || !win) return false;
    const { t } = this.deps.translator();
    const { bytes, type } = pictureBytes(picture);
    const result = await dialog.showSaveDialog(win, {
      title: t('Save the picture of the screen'),
      defaultPath: pictureFileName(new Date(), type),
      filters: [{ name: type.toUpperCase(), extensions: [type] }],
    });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, bytes);
    return true;
  }

  openSettings(section: 'screen-ai' | 'ai'): void {
    this.deps.openSettings(section);
  }

  /** Moving by the top bar and resizing by the corner, inside the monitor the window is on. */
  dragTo(kind: 'move' | 'resize', phase: HudDragPhase, x: number, y: number): void {
    const patch = this.drag.step(kind, phase, x, y, this.area(), this.deps.settings().screenAi, false);
    if (patch) {
      const { offsetX, offsetY, width, height } = patch;
      this.deps.save({
        ...(offsetX !== undefined ? { offsetX } : {}),
        ...(offsetY !== undefined ? { offsetY } : {}),
        ...(width !== undefined ? { width } : {}),
        ...(height !== undefined ? { height } : {}),
      });
    }
    this.place();
  }

  // ---------------- the window ----------------

  /** Settings changed: the shortcut, the place or the look. */
  settingsChanged(): void {
    this.applyShortcut();
    if (!this.deps.settings().screenAi.enabled && this.flow.isOpen) this.flow.close();
    if (this.window?.isVisible()) this.place();
  }

  private area(): Rect | null {
    const displays = this.displays();
    return (displays.find((d) => d.id === this.shownOn) ?? displays.find((d) => d.primary) ?? displays[0])?.workArea ?? null;
  }

  private place(): void {
    const area = this.area();
    if (!this.window || this.window.isDestroyed() || !area) return;
    this.window.setBounds(hudBounds(area, { ...this.deps.settings().screenAi, ...(this.drag.live ?? {}) }, false));
  }

  private changed(state: ScreenState): void {
    if (state.phase === 'closed') {
      this.drag.cancel();
      this.send(state);
      this.window?.hide();
      this.closeWhenIdle();
      return;
    }
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    const win = this.ensureWindow();
    if (!win.isVisible()) {
      const displays = this.displays();
      const captured = displays.find((d) => d.id === state.display?.id) ?? displays[0];
      this.shownOn = captured ? windowDisplay(displays, captured, this.deps.settings().screenAi.showOn).id : null;
      this.place();
      // Shown without taking the keyboard, so the program under it (and its full screen) goes on.
      win.showInactive();
      // Said again each time: a full-screen program may have pushed the window down meanwhile.
      win.setAlwaysOnTop(true, 'screen-saver');
      win.moveTop();
      // On a monitor with another scale the first placing can be measured with the old one.
      this.place();
    }
    this.send(state);
  }

  /** Sends the state to the window's page; while text streams in, not for every piece of it. */
  private send(state: ScreenState): void {
    const writing = state.turns.some((x) => x.status === 'writing');
    const wait = writing ? STREAM_MS - (Date.now() - this.lastSent) : 0;
    if (wait > 0) {
      this.streamTimer ??= setTimeout(() => {
        this.streamTimer = null;
        this.send(this.flow.current());
      }, wait);
      return;
    }
    if (this.streamTimer) clearTimeout(this.streamTimer);
    this.streamTimer = null;
    this.lastSent = Date.now();
    const wc = this.window && !this.window.isDestroyed() ? this.window.webContents : null;
    // Until the page has loaded it asks for the state itself (screen:state).
    if (wc && !wc.isLoading()) wc.send('aether-event:screen:state', state);
  }

  private ensureWindow(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) return this.window;
    const { t } = this.deps.translator();
    const isMac = process.platform === 'darwin';
    const win = new BrowserWindow({
      title: t('AI Screen Assistant'),
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      // Resized by its own corner handle: transparent windows have no system border to drag.
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      acceptFirstMouse: true,
      // A macOS panel can stand over another program's full screen without leaving it.
      ...(isMac ? { type: 'panel' } : {}),
      webPreferences: {
        preload: PRELOAD_INTERNAL,
        session: session.defaultSession,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        navigateOnDragDrop: false,
        spellcheck: false,
        devTools: !app.isPackaged,
      },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (event) => event.preventDefault());
    wc.on('will-attach-webview', (event) => event.preventDefault());
    wc.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape' && !input.control && !input.meta && !input.alt && !input.shift) {
        event.preventDefault();
        this.flow.close();
      }
    });
    wc.on('render-process-gone', () => {
      this.flow.close();
      if (!win.isDestroyed()) win.destroy();
    });
    // Changes that came while the page was loading.
    wc.on('did-finish-load', () => this.send(this.flow.current()));
    win.on('page-title-updated', (event) => event.preventDefault());
    win.on('closed', () => {
      if (this.window !== win) return;
      this.window = null;
      this.flow.close();
    });
    this.window = win;
    void wc.loadURL(SCREEN_URL).catch(() => undefined);
    return win;
  }

  private closeWhenIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.flow.isOpen) this.destroyWindow();
    }, IDLE_CLOSE_MS);
    this.idleTimer.unref?.();
  }

  private destroyWindow(): void {
    const win = this.window;
    this.window = null;
    if (win && !win.isDestroyed()) win.destroy();
  }

  destroy(): void {
    if (this.keys) globalShortcut.unregister(this.keys);
    this.keys = null;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.streamTimer) clearTimeout(this.streamTimer);
    this.presses.cancel();
    this.flow.close();
    this.destroyWindow();
  }
}
