/**
 * Electron's WebContents and WebContentsView over WKWebView (ios/Aether/Web/PageView.swift).
 * Swift reports what happens in a page; the last known state is kept here, because the callers
 * ask for it without waiting.
 */
import { EventEmitter } from '../events';
import { host } from '../host';
import { captured, type NativeImage } from './image';
import { chromiumError } from './net-errors';
import { clearFindScript, findScript } from './find';
import { defaultHandler, type WindowOpenHandler } from './window-open';
import { session, type Session } from './session';

export interface NavEntry {
  url: string;
  title: string;
}
export type ViewKind = 'ui' | 'tab' | 'overlay' | 'window';
type Rect = { x: number; y: number; width: number; height: number };

/** An event object whose default can be prevented, as Electron hands to listeners. */
export class PreventableEvent {
  defaultPrevented = false;
  constructor(fields: Record<string, unknown> = {}) {
    Object.assign(this, fields);
  }
  preventDefault(): void {
    this.defaultPrevented = true;
  }
}

const live = new Map<number, WebContents>();
let nextId = 1;
let focused: WebContents | null = null;

/** Text shown as a page's source, with nothing of it running. */
function sourcePage(text: string): string {
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{margin:12px;font:12px/1.5 ui-monospace,monospace;color-scheme:light dark}pre{white-space:pre-wrap;word-break:break-word}</style><pre>${safe}</pre>`;
}

export class WebContents extends EventEmitter {
  readonly id = nextId++;
  readonly session: Session;
  private destroyed = false;
  private url = '';
  private title = '';
  private loading = false;
  private zoom = 1;
  private audible = false;
  private entries: NavEntry[] = [];
  private index = -1;
  /** Earlier pages WebKit could not take back (a list made on another device); opened by address. */
  private earlier: NavEntry[] = [];
  private openHandler: WindowOpenHandler = defaultHandler;
  private devTools = false;
  readonly mainFrame = { url: '' };

  constructor(
    readonly kind: ViewKind,
    preferences: { session?: Session } = {},
  ) {
    super();
    this.session = preferences.session ?? session.defaultSession;
    live.set(this.id, this);
    host.post('view.create', { id: this.id, kind, profile: this.session.profile });
  }

  // ---------------- state ----------------

  isDestroyed(): boolean {
    return this.destroyed;
  }
  getURL(): string {
    return this.url;
  }
  getTitle(): string {
    return this.title || this.url;
  }
  isLoading(): boolean {
    return this.loading;
  }
  isCurrentlyAudible(): boolean {
    return this.audible;
  }
  isFocused(): boolean {
    return focused === this;
  }
  getType(): string {
    return this.kind === 'ui' || this.kind === 'window' ? 'window' : 'browserView';
  }
  getUserAgent(): string {
    return '';
  }
  /** Pages run in WebKit's own processes, which iOS does not let an app look at. */
  getOSProcessId(): number {
    return -this.id;
  }

  // ---------------- moving between pages ----------------

  loadURL(url: string): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    this.earlier = [];
    this.loading = true;
    if (url.startsWith('view-source:')) return this.showSource(url);
    host.post('view.load', { id: this.id, url });
    return Promise.resolve();
  }
  loadFile(path: string): Promise<void> {
    return this.loadURL(path.endsWith('index.html') ? 'aether://ui/' : path);
  }
  private async showSource(url: string): Promise<void> {
    const response = await this.session.fetch(url.slice('view-source:'.length));
    host.post('view.html', { id: this.id, url, html: sourcePage(await response.text()) });
  }
  reload(): void {
    host.post('view.reload', { id: this.id, fresh: false });
  }
  reloadIgnoringCache(): void {
    host.post('view.reload', { id: this.id, fresh: true });
  }
  stop(): void {
    host.post('view.stop', { id: this.id });
  }

  readonly navigationHistory = {
    canGoBack: (): boolean => this.index > 0 || this.earlier.length > 0,
    canGoForward: (): boolean => this.index >= 0 && this.index < this.entries.length - 1,
    goBack: (): void => this.navigationHistory.goToIndex(this.earlier.length + this.index - 1),
    goForward: (): void => this.navigationHistory.goToIndex(this.earlier.length + this.index + 1),
    getAllEntries: (): NavEntry[] => [...this.earlier, ...this.entries],
    getActiveIndex: (): number => this.earlier.length + this.index,
    goToIndex: (to: number): void => {
      const own = to - this.earlier.length;
      if (own >= 0 && own < this.entries.length) {
        host.post('view.go', { id: this.id, by: own - this.index });
        return;
      }
      const entry = this.earlier[to];
      if (!entry) return;
      const before = this.earlier.slice(0, to);
      void this.loadURL(entry.url);
      this.earlier = before;
    },
    restore: ({ entries, index }: { entries: NavEntry[]; index: number }): Promise<void> => {
      const entry = entries[index];
      if (!entry) return Promise.resolve();
      this.url = entry.url;
      this.title = entry.title;
      this.entries = entries.map((e) => ({ url: e.url, title: e.title }));
      this.index = index;
      this.loading = true;
      return host.request<{ restored: boolean }>('view.restore', { id: this.id, entries: this.entries, index }).then(({ restored }) => {
        if (restored) return;
        this.earlier = entries.slice(0, index);
        this.entries = [entry];
        this.index = 0;
      });
    },
  };

  // ---------------- what the user and Aether do with the page ----------------

  focus(): void {
    host.post('view.focus', { id: this.id });
    this.setFocused();
  }
  setFocused(): void {
    if (focused === this) return;
    const before = focused;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the one page with the keyboard
    focused = this;
    before?.emit('blur');
    this.emit('focus');
  }
  getZoomFactor(): number {
    return this.zoom;
  }
  setZoomFactor(factor: number): void {
    this.zoom = factor;
    host.post('view.zoom', { id: this.id, factor });
  }
  setAudioMuted(muted: boolean): void {
    host.post('view.mute', { id: this.id, muted });
  }
  /** WebKit's inspector needs a Mac; Aether's own Dev Studio is what a phone can show. */
  isDevToolsOpened(): boolean {
    return this.devTools;
  }
  openDevTools(): void {
    host.post('ui.tell', { type: 'devtools' });
  }
  closeDevTools(): void {}
  inspectElement(): void {}
  send(channel: string, payload: unknown): void {
    if (!this.destroyed) host.post('view.send', { id: this.id, channel, payload: JSON.stringify(payload) ?? 'null' });
  }
  downloadURL(url: string): void {
    host.post('download.start', { profile: this.session.profile, view: this.id, url });
  }
  print(): void {
    host.post('view.print', { id: this.id });
  }
  copyImageAt(): void {
    host.post('view.copyImage', { id: this.id });
  }
  replaceMisspelling(): void {}

  private run<T>(world: string, code: string): Promise<T> {
    if (this.destroyed) return Promise.reject(new Error('The page was closed'));
    return host.request<string | null>('view.eval', { id: this.id, world, code: code.trim().replace(/;+$/, '') }).then((json) => (json === null ? null : JSON.parse(json)) as T);
  }
  executeJavaScript<T = unknown>(code: string): Promise<T> {
    return this.run<T>('page', code);
  }
  executeJavaScriptInIsolatedWorld<T = unknown>(world: number, scripts: { code: string }[]): Promise<T> {
    return this.run<T>(`aether-${world}`, scripts.map((s) => s.code).join('\n'));
  }
  insertCSS(css: string): Promise<string> {
    const key = `aether-css-${this.id}-${Math.random().toString(36).slice(2)}`;
    return this.run('aether-css', `(() => { const s = new CSSStyleSheet(); s.replaceSync(${JSON.stringify(css)}); (window.__css ??= {})[${JSON.stringify(key)}] = s; document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; })()`).then(() => key);
  }
  async removeInsertedCSS(key: string): Promise<void> {
    await this.run('aether-css', `(() => { const s = (window.__css ?? {})[${JSON.stringify(key)}]; document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== s); })()`);
  }

  findInPage(text: string, options: { forward: boolean; findNext: boolean; matchCase: boolean }): void {
    void this.run<{ matches: number; activeMatchOrdinal: number }>('aether-find', findScript(text, options)).then(
      (result) => this.emit('found-in-page', new PreventableEvent(), { ...result, finalUpdate: true }),
      () => this.emit('found-in-page', new PreventableEvent(), { matches: 0, activeMatchOrdinal: 0, finalUpdate: true }),
    );
  }
  stopFindInPage(): void {
    void this.run('aether-find', clearFindScript).catch(() => undefined);
  }

  async capturePage(rect?: Rect): Promise<NativeImage> {
    return captured(await host.request('view.capture', { id: this.id, ...(rect ? { rect } : {}) }));
  }
  enableDeviceEmulation(config: { viewSize: { width: number; height: number }; scale: number; screenPosition: string }): void {
    host.post('view.emulate', { id: this.id, ...config.viewSize, scale: config.scale, desktop: config.screenPosition === 'desktop' });
  }
  disableDeviceEmulation(): void {
    host.post('view.emulate', { id: this.id });
  }
  /** Only what the full page screenshot uses of the DevTools protocol. */
  readonly debugger = {
    isAttached: (): boolean => false,
    attach: (): void => {},
    detach: (): void => {},
    sendCommand: async (method: string): Promise<unknown> => {
      if (method === 'Page.getLayoutMetrics') return { contentSize: { width: 1, height: 1 } };
      if (method === 'Page.captureScreenshot') return { data: await host.request<string>('view.captureAll', { id: this.id }) };
      throw new Error(`Not available on iOS: ${method}`);
    },
  };

  setWindowOpenHandler(handler: WindowOpenHandler): void {
    this.openHandler = handler;
  }

  /**
   * Closes the page. WebKit does not ask a page before its view goes away, so its beforeunload
   * handlers are called here, as Chromium would.
   */
  close(options: { waitForBeforeUnload?: boolean } = {}): void {
    if (this.destroyed) return;
    if (!options.waitForBeforeUnload || !/^https?:/.test(this.url)) return this.destroy();
    const ask = this.run<boolean>('page', `(() => { const e = new Event('beforeunload', { cancelable: true }); let text; try { Object.defineProperty(e, 'returnValue', { get: () => text ?? '', set: (v) => { text = String(v); } }); } catch {} dispatchEvent(e); return e.defaultPrevented || !!text; })()`);
    void Promise.race([ask, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1000))]).then(
      (stay) => {
        if (this.destroyed) return;
        if (stay) {
          const event = new PreventableEvent();
          this.emit('will-prevent-unload', event);
          if (!event.defaultPrevented) return;
        }
        this.destroy();
      },
      () => this.destroy(),
    );
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    live.delete(this.id);
    if (focused === this) focused = null;
    host.post('view.close', { id: this.id });
    this.emit('destroyed', new PreventableEvent());
  }

  // ---------------- what Swift reports ----------------

  /** Whether the page may go to an address it (or a link in it) asked for. */
  mayNavigate(url: string, redirect: boolean): boolean {
    const event = new PreventableEvent();
    this.emit(redirect ? 'will-redirect' : 'will-navigate', event, url);
    return !event.defaultPrevented;
  }

  happened(e: PageEvent): void {
    if (e.entries) {
      this.entries = e.entries;
      this.index = e.index ?? 0;
    }
    const event = new PreventableEvent();
    switch (e.event) {
      case 'start':
        this.loading = true;
        this.emit('did-start-navigation', new PreventableEvent({ isMainFrame: true, isSameDocument: false, url: e.url }));
        this.emit('did-start-loading', event);
        break;
      case 'commit':
        this.setUrl(e.url);
        this.title = '';
        this.emit('did-navigate', event, this.url);
        break;
      case 'inPage':
        this.setUrl(e.url);
        this.emit('did-navigate-in-page', event, this.url, true);
        break;
      case 'finish':
        this.loading = false;
        this.emit('did-finish-load', event);
        this.emit('did-stop-loading', event);
        break;
      case 'fail': {
        this.loading = false;
        const error = chromiumError(e.code ?? 0);
        this.emit('did-fail-load', event, error.code, error.name, e.url || this.url, true);
        this.emit('did-stop-loading', event);
        break;
      }
      case 'title':
        if (!e.title || e.title === this.title) break;
        this.title = e.title;
        this.emit('page-title-updated', event, e.title);
        break;
      case 'favicon':
        this.emit('page-favicon-updated', event, e.icons ?? []);
        break;
      case 'media':
        this.emit(e.playing ? 'media-started-playing' : 'media-paused', event);
        if (this.audible !== !!e.audible) {
          this.audible = !!e.audible;
          this.emit('audio-state-changed', new PreventableEvent({ audible: this.audible }));
        }
        break;
      case 'console':
        this.emit('console-message', new PreventableEvent({ level: e.level, message: e.message ?? '', sourceId: e.source ?? '', lineNumber: e.line ?? 0 }));
        break;
      case 'fullscreen':
        this.emit(e.on ? 'enter-html-full-screen' : 'leave-html-full-screen', event);
        break;
      case 'crash':
        this.loading = false;
        this.audible = false;
        this.emit('render-process-gone', event, { reason: 'crashed', exitCode: 0 });
        break;
      case 'focus':
        this.setFocused();
        break;
      case 'open':
        this.openHandler({ url: e.url ?? '', disposition: e.background ? 'background-tab' : 'foreground-tab', features: '', frameName: '' });
        break;
      case 'closed':
        this.destroy();
        break;
    }
  }
  private setUrl(url: string | undefined): void {
    this.url = url ?? '';
    this.mainFrame.url = this.url;
  }
}

export interface PageEvent {
  id: number;
  event: string;
  url?: string;
  title?: string;
  code?: number;
  icons?: string[];
  entries?: NavEntry[];
  index?: number;
  playing?: boolean;
  audible?: boolean;
  level?: string;
  message?: string;
  source?: string;
  line?: number;
  on?: boolean;
  background?: boolean;
}

host.on<PageEvent>('view', (e) => live.get(e.id)?.happened(e));
host.on<{ id: number; request: number; url: string; redirect: boolean }>('view.policy', ({ id, request, url, redirect }) => host.post('view.decide', { request, allow: live.get(id)?.mayNavigate(url, redirect) ?? false }));
host.on<{ id: number; request: number; permission: string; url: string; mediaTypes: string[] }>('view.permission', ({ id, request, permission, url, mediaTypes }) => {
  const contents = live.get(id) ?? null;
  const answer = (allow: boolean) => host.post('view.decide', { request, allow });
  if (contents) contents.session.permissionRequest(contents, permission, answer, { requestingUrl: url, mediaTypes });
  else answer(false);
});

export const webContents = {
  getAllWebContents: (): WebContents[] => [...live.values()],
  fromId: (id: number): WebContents | undefined => live.get(id),
  fromFrame: (): undefined => undefined,
};

/** A page with a place on the screen. */
export class WebContentsView {
  readonly webContents: WebContents;
  private bounds: Rect = { x: 0, y: 0, width: 0, height: 0 };
  constructor(options: { webPreferences?: { session?: Session } } = {}) {
    // Aether's own pages over the page (the HUD) use the interface's session.
    const own = options.webPreferences?.session;
    this.webContents = new WebContents(own && own !== session.defaultSession ? 'tab' : 'overlay', options.webPreferences);
  }
  private tell(change: Record<string, unknown>): void {
    if (!this.webContents.isDestroyed()) host.post('view.place', { id: this.webContents.id, ...change });
  }
  setBounds(bounds: Rect): void {
    this.bounds = { ...bounds };
    this.tell({ bounds });
  }
  getBounds(): Rect {
    return { ...this.bounds };
  }
  setVisible(visible: boolean): void {
    this.tell({ visible });
  }
  setBorderRadius(radius: number): void {
    this.tell({ radius });
  }
  setBackgroundColor(color: string): void {
    this.tell({ color });
  }
  /** Shown above the views added before it. */
  raise(): void {
    this.tell({ raise: true });
  }
}

