/**
 * The Ambient AI HUD (Aether 2.2): a small assistant window over the page.
 *
 * Like the extensions panel, the HUD is a native view of its own (aether://hud) above the tab,
 * because nothing drawn in the browser UI's HTML can cover a web page. That keeps the page at
 * its size, in its tab and, while the HUD only shows an answer, with the keyboard: showing the
 * view never moves focus. The HUD's input takes the keyboard only when the user clicks it or
 * opens the HUD with its shortcut, and the HUD hands focus back to the page after sending.
 *
 * The view is hidden, not closed, when the HUD goes away, so an answer being written keeps
 * streaming and is there when it comes back.
 */
import { type BrowserWindow, type Input, type WebContents, WebContentsView, session } from 'electron';
import { draggedOffsets, hudBounds, hudLook, resizedSize, type HudSettings } from '@shared/hud';
import type { HudRequest, HudState } from '@shared/ipc';
import type { Rect } from '@shared/types';
import { HUD_URL } from '@shared/url';
import { PRELOAD_INTERNAL, debugLog } from '../paths';

export interface AiHudDeps {
  window: () => BrowserWindow | null;
  settings: () => HudSettings;
  /** Saves the HUD's own place and size. */
  save: (patch: Partial<HudSettings>) => void;
  /** Where the page the user is looking at sits in the window, or null when there is none. */
  pageArea: () => Rect | null;
  /** Gives the keyboard back to the page. */
  focusPage: () => void;
  /** Browser shortcuts typed while the HUD has focus. */
  input: (input: Input, event: Electron.Event) => void;
  /** The HUD was shown or hidden (for the toolbar button). */
  changed: (state: HudState) => void;
}

interface Drag {
  kind: 'move' | 'resize';
  x: number;
  y: number;
  start: Pick<HudSettings, 'anchor' | 'offsetX' | 'offsetY' | 'width' | 'height'>;
  area: Rect;
}

function validRect(r: Rect | null): r is Rect {
  return !!r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0;
}

export class AiHud {
  private view: WebContentsView | null = null;
  private visible = false;
  private fullscreen = false;
  /** True while a surface of the browser UI (the palette, a menu) covers the page area. */
  private covered = false;
  private drag: Drag | null = null;
  /** Size and place while dragging, before they are saved. */
  private live: Partial<HudSettings> | null = null;
  private pending: HudRequest | null = null;
  private ready = false;
  /** The HUD may have the keyboard: the user clicked it or used its shortcut. */
  private focusAllowed = false;
  /** A click or the shortcut just happened, so the focus that follows is the user's. */
  private focusOkUntil = 0;

  constructor(private readonly deps: AiHudDeps) {}

  isHud(contents: WebContents): boolean {
    return !!this.view && this.view.webContents === contents;
  }

  get webContents(): WebContents | null {
    const wc = this.view?.webContents;
    return wc && !wc.isDestroyed() ? wc : null;
  }

  state(): HudState {
    return { visible: this.visible, fullscreen: this.fullscreen };
  }

  hasFocus(): boolean {
    return !!this.webContents?.isFocused();
  }

  /**
   * Shows the HUD. With focus, the keyboard goes to its input (the user opened it to type);
   * without, the page keeps the keyboard and the HUD only shows.
   */
  show(focus: boolean): void {
    this.ensureView();
    const changed = !this.visible;
    this.visible = true;
    this.apply();
    if (focus) this.focusInput();
    if (changed) this.announce();
  }

  hide(): void {
    if (!this.visible) return;
    const hadFocus = this.hasFocus();
    this.visible = false;
    this.fullscreen = false;
    this.drag = null;
    this.focusAllowed = false;
    this.apply();
    // A hidden view would keep the keyboard; give it back to the page the user is on.
    if (hadFocus) this.deps.focusPage();
    this.announce();
  }

  toggle(focus: boolean): void {
    // The shortcut on a HUD that shows but has no keyboard moves the keyboard into it.
    if (this.visible && focus && !this.hasFocus()) return this.focusInput();
    if (this.visible) this.hide();
    else this.show(focus);
  }

  /** The user pressed the mouse in the HUD: the keyboard may go there now. */
  interacted(): void {
    this.focusOkUntil = Date.now() + 1500;
    if (this.hasFocus()) this.focusAllowed = true;
  }

  /** Work for the HUD (a context menu action, a moved chat). It opens without taking focus. */
  request(work: HudRequest): void {
    this.pending = work;
    this.show(false);
    if (this.ready) this.webContents?.send('aether-event:hud:request', true);
  }

  take(): HudRequest | null {
    this.ready = true;
    const work = this.pending;
    this.pending = null;
    return work;
  }

  setFullscreen(on: boolean): void {
    this.fullscreen = on;
    this.apply();
    this.announce();
  }

  setCovered(covered: boolean): void {
    this.covered = covered;
    this.apply();
  }

  /** The tab changed: an unpinned HUD steps aside, a pinned one follows to the new page. */
  tabChanged(): void {
    if (this.visible && !this.deps.settings().pinned && !this.hasFocus()) this.hide();
    else this.raise();
  }

  /** Puts the HUD back on top and in place after the page views were rearranged. */
  raise(): void {
    if (this.visible) this.apply();
  }

  /** The HUD's own handles: moving by the header, resizing by the corner. */
  dragTo(kind: 'move' | 'resize', phase: 'start' | 'move' | 'end', x: number, y: number): void {
    const area = this.deps.pageArea();
    if (phase === 'start') {
      if (!validRect(area) || this.fullscreen) return;
      const s = this.deps.settings();
      const bounds = hudBounds(area, s, false);
      this.drag = { kind, x, y, area, start: { anchor: s.anchor, offsetX: s.offsetX, offsetY: s.offsetY, width: bounds.width, height: bounds.height } };
      return;
    }
    const drag = this.drag;
    if (!drag || drag.kind !== kind) return;
    const dx = x - drag.x;
    const dy = y - drag.y;
    this.live =
      kind === 'move'
        ? draggedOffsets(drag.start, dx, dy, drag.area, { width: drag.start.width, height: drag.start.height })
        : resizedSize(drag.start, dx, dy, drag.area);
    this.apply();
    if (phase === 'end') {
      const patch = this.live;
      this.drag = null;
      this.live = null;
      if (patch) this.deps.save(patch);
    }
  }

  /** Where the HUD is now, in window pixels, or null when it is not on screen. */
  bounds(): Rect | null {
    const area = this.deps.pageArea();
    if (!this.visible || !validRect(area)) return null;
    return hudBounds(area, { ...this.deps.settings(), ...(this.live ?? {}) }, this.fullscreen);
  }

  destroy(): void {
    const view = this.view;
    this.view = null;
    this.ready = false;
    if (!view) return;
    const win = this.deps.window();
    if (win && !win.isDestroyed()) win.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
  }

  private focusInput(): void {
    const wc = this.webContents;
    if (!wc) return;
    this.focusOkUntil = Date.now() + 1500;
    wc.focus();
    wc.send('aether-event:hud:state', { ...this.state(), focusInput: true } satisfies HudState);
  }

  private announce(): void {
    const state = this.state();
    this.webContents?.send('aether-event:hud:state', state);
    this.deps.changed(state);
  }

  private ensureView(): void {
    const win = this.deps.window();
    if (!win || this.view) return;
    const view = new WebContentsView({
      webPreferences: {
        preload: PRELOAD_INTERNAL,
        // The browser UI's own session: the HUD is part of the browser, not of a profile.
        session: session.defaultSession,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        navigateOnDragDrop: false,
        // A hidden HUD still writes the answer it is streaming.
        backgroundThrottling: false,
      },
    });
    view.setBackgroundColor('#00000000');
    view.setVisible(false);
    const wc = view.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (event) => event.preventDefault());
    wc.on('will-attach-webview', (event) => event.preventDefault());
    wc.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape' && !input.control && !input.meta && !input.alt && !input.shift) {
        event.preventDefault();
        if (this.fullscreen) this.setFullscreen(false);
        else this.hide();
        return;
      }
      this.deps.input(input, event);
    });
    // Chromium can give a newly shown view the keyboard by itself (when it loads, for example),
    // and a page could try to focus itself. The HUD keeps it only after the user's click or its
    // shortcut; otherwise the keyboard goes straight back to the page the user was on.
    wc.on('before-mouse-event', (_event, mouse) => {
      if (mouse.type === 'mouseDown') this.focusOkUntil = Date.now() + 1500;
    });
    wc.on('focus', () => {
      if (this.focusAllowed) return;
      if (Date.now() <= this.focusOkUntil) {
        this.focusAllowed = true;
        return;
      }
      debugLog('hud took focus without a click; giving it back to the page unless one follows');
      // The HUD page reports a click (interacted) right after it; moving focus inside Chromium's
      // own focus change would be undone anyway, so this waits a moment.
      setTimeout(() => {
        if (!this.focusAllowed && Date.now() > this.focusOkUntil && this.hasFocus()) this.deps.focusPage();
      }, 150);
    });
    wc.on('blur', () => {
      // Another view of the window took the keyboard (not another app): the next focus is new.
      if (this.deps.window()?.isFocused()) this.focusAllowed = false;
    });
    wc.on('render-process-gone', () => {
      this.destroy();
      this.visible = false;
      this.announce();
    });
    win.contentView.addChildView(view);
    this.view = view;
    this.ready = false;
    void wc.loadURL(HUD_URL).catch(() => undefined);
  }

  private apply(): void {
    const win = this.deps.window();
    const view = this.view;
    if (!win || win.isDestroyed() || !view) return;
    const bounds = this.bounds();
    if (!bounds || this.covered || bounds.width <= 0 || bounds.height <= 0) {
      view.setVisible(false);
      return;
    }
    // Adding a child view again moves it to the top, above tabs created since.
    win.contentView.addChildView(view);
    view.setBounds(bounds);
    view.setBorderRadius(this.fullscreen ? 0 : hudLook(this.deps.settings()).radius);
    view.setVisible(true);
  }
}
