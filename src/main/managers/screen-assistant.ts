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
 * It is off until the user turns it on (Settings → AI Screen Assistant): no shortcut, no window,
 * no picture. When it closes, its window and the page in it are destroyed, not just hidden, so no
 * copy of the picture stays behind there.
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
  type PictureEdit,
  type ReadLine,
  windowDisplay,
  type ScreenAiSettings,
  type ScreenDisplay,
  type ScreenInfo,
  type ScreenState,
} from '@shared/screen-ai';
import { effectiveKeybindings, type Settings } from '@shared/settings';
import type { Rect } from '@shared/types';
import { SCREEN_URL } from '@shared/url';
import type { AiManager } from '../ai/ai-manager';
import type { AppDatabase } from '../db/database';
import { PRELOAD_INTERNAL, debugLog } from '../paths';
import { readPicture } from '../screen/ocr';
import { CaptureError, PictureStore, editPicture, pictureFileName, pictureType, takePicture } from '../screen/picture';
import { ScreenFlow, pictureUrl, wipe } from '../screen/screen-flow';

/** Kept outside the settings, so no page, backup, theme file or sync can turn them on. */
const ACTIVE_KEY = 'screenAi.active';
/** Servers beta.1 could send to without asking. Every picture is asked about now. */
const OLD_PERMISSIONS_KEY = 'screenAi.permissions';
const KEEP_KEY = 'screenAi.keepScreenshots';

/** Time for the assistant's own window to leave the screen before a new picture. */
const HIDE_MS = 180;
/** While an answer is written, the window is updated at most this often. */
const STREAM_MS = 60;
/** While the user looks over the picture, the window takes up to this much of the monitor. */
const REVIEW = { share: 0.8, width: 1280, height: 900 };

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
  private readonly presses = new PressFilter(() => void this.flow.toggle());
  private streamTimer: NodeJS.Timeout | null = null;
  private lastSent = 0;
  /** The monitor the window was put on when it opened. */
  private shownOn: number | null = null;
  /** Stops the reading of text that is running. */
  private reading: AbortController | null = null;
  private readingOf = 0;
  private shownPhase: ScreenState['phase'] | null = null;

  constructor(private readonly deps: ScreenAssistantDeps) {
    if (this.deps.db.getJson<unknown>(OLD_PERMISSIONS_KEY)) this.deps.db.setJson(OLD_PERMISSIONS_KEY, null);
    this.flow = new ScreenFlow({
      active: () => this.active,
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
      edit: (picture, edit) => editPicture(picture, edit, SCREEN_DETAIL_PIXELS[this.deps.settings().screenAi.detail]),
      keep: async (picture) => {
        if (!this.keepsScreenshots()) return false;
        await this.pictures.save(picture);
        return true;
      },
      lastStatus: (id) => this.deps.ai.status(id),
      check: (id) => this.deps.ai.check(id),
      ask: (request, onEvent) => this.deps.ai.ask(request, onEvent),
      cancel: (id) => this.deps.ai.cancel(id),
      chooseModel: (providerId, model) => this.deps.save({ providerId, model }),
      changed: (state) => this.changed(state),
      newId: () => randomUUID(),
    });
  }

  // ---------------- on and off ----------------

  get active(): boolean {
    return this.deps.db.getJson<unknown>(ACTIVE_KEY) === true;
  }

  /** The user turns the assistant on or off. Off takes effect at once, also halfway a picture. */
  setActive(active: boolean): void {
    this.deps.db.setJson(ACTIVE_KEY, active);
    if (!active) {
      this.presses.cancel();
      this.flow.close();
    }
    this.applyShortcut();
  }

  // ---------------- the shortcut ----------------

  /** Registers the shortcut from Settings with the system, or lets go of it. */
  applyShortcut(): void {
    const settings = this.deps.settings();
    const wanted = this.active ? effectiveKeybindings(settings, process.platform)['ai.screen'] : null;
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
    if (this.active) this.presses.press();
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

  private async capture(display: ScreenDisplay): Promise<Buffer> {
    // The window starts loading now, unseen, so that it is there as soon as the picture is.
    const win = this.ensureWindow();
    if (win.isVisible()) {
      win.hide();
      await new Promise((r) => setTimeout(r, HIDE_MS));
    }
    const { t } = this.deps.translator();
    // Turned off during that moment: the flow drops this, but then nothing needs to be taken.
    if (!this.active) throw new Error('off');
    try {
      const image = await takePicture(display, screen.getAllDisplays().length);
      return image.toPNG();
    } catch (error) {
      debugLog('screen capture', String(error));
      if (error instanceof CaptureError && error.problem === 'not-found') {
        throw new Error(t('The system did not say which picture belongs to this monitor, so none was used.'), { cause: error });
      }
      throw new Error(t('The system gave no picture of the screen. Try again; if it keeps happening, check the screen recording permission.'), { cause: error });
    }
  }

  // ---------------- what the user allowed ----------------

  private keepsScreenshots(): boolean {
    return this.deps.db.getJson<unknown>(KEEP_KEY) === true;
  }

  async info(): Promise<ScreenInfo> {
    return {
      active: this.active,
      shortcut: this.shortcut,
      displays: this.displays().map(({ id, name, width, height, primary }) => ({ id, name, width, height, primary })),
      access: this.access(),
      keepScreenshots: this.keepsScreenshots(),
      saved: await this.pictures.usage(),
    };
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

  get steps(): Pick<ScreenFlow, 'useModel' | 'setMode' | 'canAsk' | 'ask' | 'retry' | 'stop' | 'close'> {
    return this.flow;
  }

  /** The picture for the window to show, as a data: URL. */
  picture(): string | null {
    const picture = this.flow.currentPicture();
    return picture ? pictureUrl(picture) : null;
  }

  async send(edit: PictureEdit, address: string, picture: number): Promise<void> {
    await this.flow.confirm(edit, address, picture);
  }

  /** Reads the text in the picture on this computer; nothing of it is sent or kept. */
  async readText(): Promise<ReadLine[]> {
    const picture = this.flow.currentPicture();
    this.reading?.abort();
    this.reading = new AbortController();
    this.readingOf = this.flow.current().picture;
    return picture ? readPicture(Buffer.from(picture), this.reading.signal) : [];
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
    // Its own copy: the picture is wiped if the assistant closes while the dialog is open.
    const bytes = Buffer.from(picture);
    const type = pictureType(bytes);
    const result = await dialog.showSaveDialog(win, {
      title: t('Save the picture of the screen'),
      defaultPath: pictureFileName(new Date(), type),
      filters: [{ name: type.toUpperCase(), extensions: [type] }],
    });
    try {
      // Closed or turned off while the dialog was open: that picture is gone.
      if (result.canceled || !result.filePath || this.flow.currentPicture() !== picture) return false;
      await writeFile(result.filePath, bytes);
      return true;
    } finally {
      wipe(bytes);
    }
  }

  openSettings(section: 'screen-ai' | 'ai'): void {
    this.deps.openSettings(section);
  }

  /** Moving by the top bar and resizing by the corner, inside the monitor the window is on. */
  dragTo(kind: 'move' | 'resize', phase: HudDragPhase, x: number, y: number): void {
    // Large and in the middle while the picture is looked over; only the small window is placed.
    if (this.reviewing) return this.drag.cancel();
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
    if (this.window?.isVisible()) this.place();
  }

  /** A connection, its key or the choice of it changed: what the user agreed to may not hold. */
  connectionChanged(keyOf?: string): void {
    this.flow.connectionChanged(keyOf);
  }

  private get reviewing(): boolean {
    return this.flow.current().phase === 'review';
  }

  private area(): Rect | null {
    const displays = this.displays();
    return (displays.find((d) => d.id === this.shownOn) ?? displays.find((d) => d.primary) ?? displays[0])?.workArea ?? null;
  }

  private place(): void {
    const area = this.area();
    if (!this.window || this.window.isDestroyed() || !area) return;
    if (this.reviewing) {
      const width = Math.round(Math.min(REVIEW.width, area.width * REVIEW.share));
      const height = Math.round(Math.min(REVIEW.height, area.height * REVIEW.share));
      this.window.setBounds({ x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2), width, height });
      return;
    }
    this.window.setBounds(hudBounds(area, { ...this.deps.settings().screenAi, ...(this.drag.live ?? {}) }, false));
  }

  private changed(state: ScreenState): void {
    // Text is read only while that picture is looked over.
    if (state.phase !== 'review' || state.picture !== this.readingOf) this.reading?.abort();
    if (state.phase === 'closed') {
      this.drag.cancel();
      this.shownPhase = null;
      this.destroyWindow();
      return;
    }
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
    } else if ((this.shownPhase === 'review') !== (state.phase === 'review')) this.place();
    this.shownPhase = state.phase;
    this.publish(state);
  }

  /** Sends the state to the window's page; while text streams in, not for every piece of it. */
  private publish(state: ScreenState): void {
    const writing = state.turns.some((x) => x.status === 'writing');
    const wait = writing ? STREAM_MS - (Date.now() - this.lastSent) : 0;
    if (wait > 0) {
      this.streamTimer ??= setTimeout(() => {
        this.streamTimer = null;
        this.publish(this.flow.current());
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
    wc.on('did-finish-load', () => this.publish(this.flow.current()));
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

  private destroyWindow(): void {
    if (this.streamTimer) clearTimeout(this.streamTimer);
    this.streamTimer = null;
    const win = this.window;
    this.window = null;
    if (win && !win.isDestroyed()) win.destroy();
  }

  destroy(): void {
    if (this.keys) globalShortcut.unregister(this.keys);
    this.keys = null;
    if (this.streamTimer) clearTimeout(this.streamTimer);
    this.presses.cancel();
    this.flow.close();
    this.destroyWindow();
  }
}
