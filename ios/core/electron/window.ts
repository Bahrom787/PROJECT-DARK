/** Electron's BrowserWindow: the app's one window, and the screen assistant's sheet above it. */
import { EventEmitter } from '../events';
import { host } from '../host';
import { PreventableEvent, WebContents, type WebContentsView } from './web-contents';
import type { Session } from './session';
import { screenArea } from './screen';

type Rect = { x: number; y: number; width: number; height: number };

const windows: BrowserWindow[] = [];

export class BrowserWindow extends EventEmitter {
  readonly webContents: WebContents;
  private readonly main: boolean;
  private destroyed = false;
  private fullScreen = false;
  private visible = false;

  constructor(options: { webPreferences?: { session?: Session } } = {}) {
    super();
    this.main = windows.length === 0;
    this.webContents = new WebContents(this.main ? 'ui' : 'window', options.webPreferences);
    windows.push(this);
  }

  readonly contentView = {
    addChildView: (view: WebContentsView): void => view.raise(),
    removeChildView: (): void => {},
  };

  isDestroyed(): boolean {
    return this.destroyed;
  }
  isVisible(): boolean {
    return this.visible;
  }
  isFocused(): boolean {
    return this.main ? appActive() : this.visible;
  }
  isFullScreen(): boolean {
    return this.fullScreen;
  }
  isMaximized(): boolean {
    return true;
  }
  isMinimized(): boolean {
    return false;
  }
  getBounds(): Rect {
    return screenArea();
  }
  getContentBounds(): Rect {
    return screenArea();
  }
  /** On a phone this hides the status bar and dims the home indicator. */
  setFullScreen(on: boolean): void {
    if (this.fullScreen === on) return;
    this.fullScreen = on;
    host.post('window.fullScreen', { on });
    this.emit(on ? 'enter-full-screen' : 'leave-full-screen');
  }
  show(): void {
    this.setShown(true);
    if (this.main) this.emit('focus');
  }
  showInactive(): void {
    this.setShown(true);
  }
  hide(): void {
    this.setShown(false);
  }
  private setShown(visible: boolean): void {
    this.visible = visible;
    if (!this.main && !this.destroyed) host.post('window.show', { id: this.webContents.id, visible });
  }
  focus(): void {}
  close(): void {
    const event = new PreventableEvent();
    this.emit('close', event);
    if (!event.defaultPrevented) this.destroy();
  }
  destroy(): void {
    if (this.destroyed || this.main) return;
    this.destroyed = true;
    windows.splice(windows.indexOf(this), 1);
    this.webContents.destroy();
    this.emit('closed');
  }
  loadURL(url: string): Promise<void> {
    return this.webContents.loadURL(url);
  }
  loadFile(path: string): Promise<void> {
    return this.webContents.loadFile(path);
  }
  // Where and how a desktop system draws a window; iOS decides all of it.
  setBounds(): void {}
  minimize(): void {}
  maximize(): void {}
  unmaximize(): void {}
  restore(): void {}
  moveTop(): void {}
  setAlwaysOnTop(): void {}
  setVisibleOnAllWorkspaces(): void {}
  setProgressBar(): void {}
  setVibrancy(): void {}
  setWindowButtonVisibility(): void {}
  setBackgroundMaterial(): void {}
  setTitleBarOverlay(): void {}

  static getAllWindows(): BrowserWindow[] {
    return [...windows];
  }
  static fromWebContents(contents: WebContents): BrowserWindow | null {
    return windows.find((w) => w.webContents === contents) ?? null;
  }
}

let active = true;
const appActive = () => active;
host.on<{ active: boolean }>('app.active', (state) => {
  active = state.active;
  windows[0]?.emit(active ? 'focus' : 'blur');
});
