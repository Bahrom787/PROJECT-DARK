/**
 * Tab Manager: owns one WebContentsView per awake tab and keeps the BrowserModel in sync
 * with what Chromium reports (title, favicon, navigation state, audio, crashes...).
 */
import { EventEmitter } from 'node:events';
import { type BrowserWindow, dialog, WebContentsView, type Input, type WebContents } from 'electron';
import type { CreateTabOptions } from '@shared/ipc';
import type { ConsoleEntry, Rect, TabState, ViewPlacement } from '@shared/types';
import { NEW_TAB_URL, isAllowedTabUrl, isExternalAppUrl, normalizeInput } from '@shared/url';
import { type BrowserModel, newTabState } from '../model';
import { PRELOAD_INTERNAL, debugLog } from '../paths';
import { mainTranslator } from '../i18n';
import type { HistoryManager } from './history-manager';
import type { SessionManager } from './session-manager';
import type { SettingsManager } from './settings-manager';

export interface TabManagerEvents {
  changed: [];
  input: [tabId: string, input: Input, event: Electron.Event];
  'context-menu': [tabId: string, params: Electron.ContextMenuParams];
  'html-fullscreen': [tabId: string, value: boolean];
  'external-link': [tabId: string, url: string, pageUrl: string];
  navigated: [tabId: string, url: string];
  closed: [tabId: string];
  /** The tab is about to stop being the visible one (used to keep its preview fresh). */
  hiding: [tabId: string];
  placed: [tabId: string, bounds: Rect];
}

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const NET_ABORTED = -3;
/** Chromium net errors about TLS outside the certificate range (-200…-299). */
const TLS_ERRORS = new Set([-107, -113, -117, -123, -125, -126, -128, -129, -134, -141, -148, -159, -167, -172]);

export function isTlsError(code: number): boolean {
  return (code <= -200 && code > -300) || TLS_ERRORS.has(code);
}

export function nextZoom(current: number, direction: 'in' | 'out'): number {
  if (direction === 'in') return ZOOM_STEPS.find((z) => z > current + 0.001) ?? (ZOOM_STEPS[ZOOM_STEPS.length - 1] as number);
  return [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001) ?? (ZOOM_STEPS[0] as number);
}

/**
 * What the address bar shows for a URL. HTTPS pages only reach a tab after Chromium accepted
 * their certificate (Aether never overrides certificate errors), so "secure" is earned.
 * Plain HTTP to this computer is "local": not encrypted, but it never leaves the machine.
 */
export function securityOf(url: string): TabState['security'] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'insecure';
  }
  switch (parsed.protocol) {
    case 'https:':
      return 'secure';
    case 'http:':
      return isLoopbackHost(parsed.hostname) ? 'local' : 'insecure';
    case 'file:':
      return 'file';
    case 'aether:':
      return 'internal';
    case 'about:':
      return url === 'about:blank' ? 'internal' : 'insecure';
    case 'view-source:':
    case 'chrome:':
    case 'devtools:':
      return 'internal';
    default:
      return 'insecure';
  }
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127(\.\d{1,3}){3}$/.test(host);
}

type NavHistory = { entries: { url: string; title: string }[]; index: number };

/** Security state after a navigation: an error page keeps the state of the failure it reports. */
export function securityAfterNavigation(url: string, previous: TabState['security'], hasError: boolean): TabState['security'] {
  if (url.startsWith('aether://error') && hasError) return previous;
  return securityOf(url);
}

const CONSOLE_LIMIT = 200;

export class TabManager extends EventEmitter<TabManagerEvents> {
  readonly views = new Map<string, WebContentsView>();
  private window: BrowserWindow | null = null;
  private placements = new Map<string, ViewPlacement>();
  private closing = new Set<string>();
  private overlayOpen = false;
  /** History to restore when a sleeping tab wakes up. */
  private pendingHistory = new Map<string, NavHistory>();
  /**
   * The last known back/forward list of every live page, refreshed on each navigation. Once a
   * WebContents is destroyed its history can no longer be read, so closing, sleeping and
   * crash recovery rely on this copy.
   */
  private lastHistory = new Map<string, NavHistory>();
  /** Tabs with an "is not responding" dialog on screen, so a hung page shows only one. */
  private unresponsive = new Set<string>();
  /** Console errors and warnings of each page since its last navigation, for Dev Studio. */
  private consoleLogs = new Map<string, ConsoleEntry[]>();
  /** Waits for the end of a sleep request: true once the page closed, false if it stayed. */
  private sleepWaiters = new Map<string, (slept: boolean) => void>();
  /** Set by the controller: whether a page has a download running or paused. */
  downloadsFrom: (webContentsId: number) => boolean = () => false;
  /** Set by the controller: whether a page was given the camera, microphone or screen (a call). */
  capturingFrom: (webContentsId: number) => boolean = () => false;

  constructor(
    readonly model: BrowserModel,
    private readonly sessions: SessionManager,
    private readonly history: HistoryManager,
    private readonly settings: SettingsManager,
  ) {
    super();
  }

  attachWindow(window: BrowserWindow): void {
    this.window = window;
  }

  setPendingHistory(tabId: string, history: { entries: { url: string; title: string }[]; index: number }): void {
    this.pendingHistory.set(tabId, history);
  }

  private changed(): void {
    this.emit('changed');
  }

  resolveInput(input: string): string {
    const s = this.settings.get().search;
    return normalizeInput(input, s.engine, s.customTemplate);
  }

  // ---------------- lifecycle ----------------

  /**
   * `extra` is for the main process only: restoring a saved set opens its background tabs
   * asleep with their titles, so a set of fifty tabs does not load fifty pages at once.
   */
  create(options: CreateTabOptions = {}, extra: { title?: string; sleeping?: boolean } = {}): TabState {
    const workspaceId =
      options.workspaceId && this.model.workspaces.some((w) => w.id === options.workspaceId)
        ? options.workspaceId
        : this.model.activeWorkspaceId;
    const ws = this.model.workspaces.find((w) => w.id === workspaceId);
    // A workspace can open its own page in new tabs instead of the start page.
    let url = options.url ? this.resolveInput(options.url) : (ws?.startPage ?? NEW_TAB_URL);
    if (!isAllowedTabUrl(url)) url = NEW_TAB_URL;
    const { t } = mainTranslator(this.settings.get());
    const tab = newTabState({
      workspaceId,
      profileId: ws?.profileId ?? 'default',
      url,
      title: url === NEW_TAB_URL ? t('New Tab') : (extra.title || url),
      pinned: options.pinned ?? false,
      security: securityOf(url),
    });
    this.model.addTab(tab, options.afterTabId);
    if (options.activate !== false) {
      this.activate(tab.id);
    } else if (extra.sleeping) {
      tab.sleeping = true;
    } else {
      // Background tabs start loading right away, like in other browsers.
      this.ensureView(tab);
    }
    this.changed();
    return tab;
  }

  activate(tabId: string): void {
    const previous = this.model.activeTab();
    if (previous && previous.id !== tabId) this.emit('hiding', previous.id);
    const tab = this.model.activate(tabId);
    if (!tab) return;
    this.ensureView(tab);
    this.changed();
  }

  /** Creates the WebContentsView for a tab that does not have a live page yet. */
  ensureView(tab: TabState): WebContentsView {
    const existing = this.views.get(tab.id);
    if (existing && !existing.webContents.isDestroyed()) return existing;

    const view = new WebContentsView({
      webPreferences: {
        preload: PRELOAD_INTERNAL,
        session: this.sessions.get(tab.profileId),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        plugins: true, // Chromium's built-in PDF viewer
        spellcheck: true,
        safeDialogs: true,
        backgroundThrottling: true,
        navigateOnDragDrop: false,
        autoplayPolicy: 'document-user-activation-required',
      },
    });
    view.setBackgroundColor('#ffffffff');
    view.setVisible(false);
    this.views.set(tab.id, view);
    this.window?.contentView.addChildView(view);
    this.wire(tab.id, view);
    // A new WebContents starts unmuted; carry the tab's choice over (waking up, crash recovery).
    if (tab.muted) view.webContents.setAudioMuted(true);

    tab.sleeping = false;
    tab.crashed = false;
    const pending = this.pendingHistory.get(tab.id);
    this.pendingHistory.delete(tab.id);
    if (pending && pending.entries.length > 0) {
      this.lastHistory.set(tab.id, pending);
      void view.webContents.navigationHistory
        .restore({ entries: pending.entries, index: Math.min(pending.index, pending.entries.length - 1) })
        .catch(() => undefined);
    } else {
      void view.webContents.loadURL(tab.url).catch(() => undefined);
    }
    if (tab.zoom !== 1) view.webContents.setZoomFactor(tab.zoom);
    this.applyPlacement(tab.id);
    return view;
  }

  private wire(tabId: string, view: WebContentsView): void {
    const wc = view.webContents;
    const update = (patch: Partial<TabState>) => {
      const tab = this.model.getTab(tabId);
      if (!tab) return;
      Object.assign(tab, patch);
      this.changed();
    };
    const navState = () => ({
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
    });
    const remember = () => {
      // Only the current view of the tab may update its history (an old view can still be
      // shutting down after crash recovery).
      if (this.views.get(tabId) !== view || wc.isDestroyed()) return;
      const history = readHistory(wc);
      if (history.entries.length) this.lastHistory.set(tabId, history);
    };

    wc.setWindowOpenHandler((details) => {
      if (!isAllowedTabUrl(details.url) || details.url.startsWith('aether://')) return { action: 'deny' };
      // Real popups (OAuth, payment windows) keep window.opener; they get a hardened child window.
      if (details.disposition === 'new-window' && details.features) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            webPreferences: {
              session: wc.session,
              sandbox: true,
              contextIsolation: true,
              nodeIntegration: false,
              webSecurity: true,
            },
          },
        };
      }
      const tab = this.model.getTab(tabId);
      this.create({
        url: details.url,
        workspaceId: tab?.workspaceId,
        afterTabId: tabId,
        activate: details.disposition !== 'background-tab',
      });
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, url) => {
      if (!isAllowedTabUrl(url)) {
        event.preventDefault();
        // A link to another application: ask before opening it there (see PermissionManager).
        if (isExternalAppUrl(url)) this.emit('external-link', tabId, url, wc.getURL());
      }
      // Web pages may never navigate themselves into privileged internal pages.
      const current = wc.getURL();
      if (url.startsWith('aether://') && current && !current.startsWith('aether://')) event.preventDefault();
    });
    wc.on('will-redirect', (event, url) => {
      if (!isAllowedTabUrl(url) || url.startsWith('aether://')) event.preventDefault();
    });

    wc.on('did-start-loading', () => update({ loading: true }));
    wc.on('did-stop-loading', () => {
      remember();
      update({ loading: false, ...navState() });
    });
    wc.on('did-navigate', (_e, url) => {
      const tab = this.model.getTab(tabId);
      const onErrorPage = url.startsWith('aether://error');
      const error = onErrorPage ? tab?.error ?? null : null;
      remember();
      update({ url, security: securityAfterNavigation(url, tab?.security ?? 'internal', !!error), error, find: null, ...navState() });
      // Chromium keeps zoom per site; reflect what the page really uses now.
      if (tab) tab.zoom = Math.round(wc.getZoomFactor() * 100) / 100;
      this.history.recordVisit(url, wc.getTitle(), tab?.profileId);
      this.emit('navigated', tabId, url);
    });
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame) return;
      remember();
      update({ url, ...navState() });
      this.history.recordVisit(url, wc.getTitle(), this.model.getTab(tabId)?.profileId);
    });
    wc.on('page-title-updated', (_e, title) => {
      remember();
      update({ title });
      this.history.updateTitle(wc.getURL(), title, this.model.getTab(tabId)?.profileId);
    });
    wc.on('page-favicon-updated', (_e, favicons) => {
      const icon = favicons.find((f) => /^(https?:|data:image\/)/.test(f)) ?? null;
      update({ favicon: icon });
    });
    wc.on('console-message', (event) => {
      if (event.level !== 'warning' && event.level !== 'error') return;
      debugLog('console', tabId, event.level, event.message);
      const list = this.consoleLogs.get(tabId) ?? [];
      list.push({ level: event.level, message: event.message.slice(0, 4000), source: String(event.sourceId ?? '').slice(0, 500), line: event.lineNumber ?? 0, at: Date.now() });
      if (list.length > CONSOLE_LIMIT) list.splice(0, list.length - CONSOLE_LIMIT);
      this.consoleLogs.set(tabId, list);
    });
    wc.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) {
        this.consoleLogs.delete(tabId);
        if (this.model.getTab(tabId)?.mediaAt) update({ mediaPlaying: false, mediaAt: null });
      }
    });
    wc.on('media-started-playing', () => update({ mediaPlaying: true, mediaAt: Date.now() }));
    wc.on('media-paused', () => update({ mediaPlaying: false }));
    wc.on('did-finish-load', () => {
      debugLog('loaded', tabId, wc.getURL());
      this.watchTyping(wc);
    });
    wc.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
      debugLog('fail', tabId, code, description, url, isMainFrame);
      if (!isMainFrame || code === NET_ABORTED) return;
      update({ loading: false, error: { code, description, url }, security: isTlsError(code) ? 'error' : securityOf(url) });
      const params = new URLSearchParams({ code: String(code), description, url });
      void wc.loadURL(`aether://error/?${params.toString()}`).catch(() => undefined);
    });
    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit' || this.views.get(tabId) !== view) return;
      update({ crashed: true, loading: false, audible: false, mediaPlaying: false });
    });
    wc.on('responsive', () => this.unresponsive.delete(tabId));
    wc.on('unresponsive', () => {
      const win = this.window;
      if (!win || this.unresponsive.has(tabId)) return;
      this.unresponsive.add(tabId);
      const tab = this.model.getTab(tabId);
      const { t } = mainTranslator(this.settings.get());
      void dialog
        .showMessageBox(win, {
          type: 'warning',
          message: t('"{title}" is not responding', { title: tab?.title || t('This page') }),
          detail: t('You can wait for it or close the page.'),
          buttons: [t('Wait'), t('Close page')],
          cancelId: 0,
          defaultId: 0,
        })
        .then(({ response }) => {
          this.unresponsive.delete(tabId);
          if (response === 1) this.forceClose(tabId);
        });
    });
    wc.on('audio-state-changed', (event) => update({ audible: event.audible }));
    wc.on('found-in-page', (_e, result) => {
      if (result.finalUpdate) update({ find: { activeMatchOrdinal: result.activeMatchOrdinal, matches: result.matches } });
    });
    wc.on('enter-html-full-screen', () => {
      update({ htmlFullscreen: true });
      this.emit('html-fullscreen', tabId, true);
    });
    wc.on('leave-html-full-screen', () => {
      update({ htmlFullscreen: false });
      this.emit('html-fullscreen', tabId, false);
    });
    wc.on('zoom-changed', (_e, direction) => this.zoom(tabId, direction === 'in' ? 'in' : 'out'));
    wc.on('context-menu', (_e, params) => this.emit('context-menu', tabId, params));
    wc.on('before-input-event', (event, input) => this.emit('input', tabId, input, event));
    wc.on('focus', () => {
      const split = this.model.splitOf(tabId);
      if (split && split.focusedTabId !== tabId) {
        split.focusedTabId = tabId;
        this.model.activeTabs[split.workspaceId] = tabId;
        this.changed();
      }
    });
    wc.on('will-prevent-unload', (event) => {
      // Only reached when closing or sleeping a page that has a beforeunload handler.
      if (!this.closing.has(tabId)) {
        // Sleeping: keep the page, it may hold unsaved data.
        this.sleepWaiters.get(tabId)?.(false);
        return;
      }
      const win = this.window;
      const { t } = mainTranslator(this.settings.get());
      const choice = win
        ? dialog.showMessageBoxSync(win, {
            type: 'question',
            buttons: [t('Leave'), t('Stay')],
            defaultId: 1,
            cancelId: 1,
            message: t('Leave site?'),
            detail: t('Changes you made may not be saved.'),
          })
        : 0;
      if (choice === 0) event.preventDefault();
      else this.closing.delete(tabId);
    });
    wc.once('destroyed', () => this.onDestroyed(tabId, view));
  }

  private onDestroyed(tabId: string, view: WebContentsView): void {
    this.sleepWaiters.get(tabId)?.(true);
    if (this.window && !this.window.isDestroyed()) this.window.contentView.removeChildView(view);
    // A view replaced by a newer one (crash recovery, reload of a sleeping tab) says nothing
    // about the tab any more: ignore it so the new page keeps running.
    if (this.views.get(tabId) !== view) return;
    this.views.delete(tabId);
    this.unresponsive.delete(tabId);
    if (this.closing.has(tabId)) {
      this.closing.delete(tabId);
      this.finalizeClose(tabId);
      return;
    }
    const tab = this.model.getTab(tabId);
    if (!tab) {
      // Closed together with its workspace: nothing left to keep.
      this.lastHistory.delete(tabId);
      this.pendingHistory.delete(tabId);
      this.placements.delete(tabId);
      this.consoleLogs.delete(tabId);
      return;
    }
    // Asleep: keep the back/forward list so the page comes back where it was.
    const history = this.lastHistory.get(tabId);
    if (history) this.pendingHistory.set(tabId, history);
    tab.sleeping = true;
    tab.loading = false;
    tab.audible = false;
    tab.mediaPlaying = false;
    tab.mediaAt = null;
    this.consoleLogs.delete(tabId);
    // The user switched to the tab while it was going to sleep: wake it straight away.
    if (this.model.visibleTabIds().includes(tabId)) this.ensureView(tab);
    this.changed();
  }

  private snapshotHistory(tabId: string): NavHistory | null {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      const live = readHistory(view.webContents);
      if (live.entries.length) return live;
    }
    return this.pendingHistory.get(tabId) ?? this.lastHistory.get(tabId) ?? null;
  }

  historyOf(tabId: string): NavHistory | null {
    return this.snapshotHistory(tabId);
  }

  /** Closes a tab. Resolves once the page was asked to close (or the user chose to keep it). */
  close(tabId: string): Promise<void> {
    const tab = this.model.getTab(tabId);
    if (!tab) return Promise.resolve();
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed() || tab.crashed) {
      // A crashed page's WebContents still exists: drop the view so it does not stay behind.
      if (view) {
        this.views.delete(tabId);
        if (this.window && !this.window.isDestroyed()) this.window.contentView.removeChildView(view);
        if (!view.webContents.isDestroyed()) view.webContents.close();
      }
      this.finalizeClose(tabId);
      return Promise.resolve();
    }
    if (this.closing.has(tabId)) return Promise.resolve();
    this.closing.add(tabId);
    // Text typed into a form the page does not guard with beforeunload: ask before it is lost.
    return this.unsavedInput(tabId).then((unsaved) => {
      if (view.webContents.isDestroyed()) return;
      if (unsaved && !this.confirmDiscard([tabId])) {
        this.closing.delete(tabId);
        return;
      }
      const history = this.snapshotHistory(tabId);
      if (history) this.lastHistory.set(tabId, history);
      // Gives the page a chance to warn about unsaved changes (beforeunload). After the user
      // agreed above, the page is not asked again.
      if (unsaved) view.webContents.close();
      else view.webContents.close({ waitForBeforeUnload: true });
    });
  }

  /** Asks whether to close tabs whose pages hold typed text. True to close them. */
  confirmDiscard(tabIds: string[]): boolean {
    const win = this.window;
    if (!win || win.isDestroyed() || !tabIds.length) return true;
    const { t, tp } = mainTranslator(this.settings.get());
    const titles = tabIds
      .map((id) => this.model.getTab(id)?.title || this.model.getTab(id)?.url || '')
      .filter(Boolean)
      .slice(0, 5)
      .map((title) => `• ${title.slice(0, 80)}`)
      .join('\n');
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: [t('Close anyway'), t('Keep open')],
      defaultId: 1,
      cancelId: 1,
      message: tp(tabIds.length, '{n} tab has text you typed that has not been sent.', '{n} tabs have text you typed that has not been sent.'),
      detail: `${titles}\n\n${t('If you close them, the text is lost.')}`,
    });
    return choice === 0;
  }

  /** Tabs whose page stopped responding and has not recovered. */
  unresponsiveIds(): string[] {
    return [...this.unresponsive];
  }

  /** Closes a tab without waiting for its page (used for pages that stopped responding). */
  forceClose(tabId: string): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      this.closing.add(tabId);
      view.webContents.close();
    } else this.finalizeClose(tabId);
  }

  private finalizeClose(tabId: string): void {
    const tab = this.model.getTab(tabId);
    if (!tab) return;
    const history = this.snapshotHistory(tabId) ?? undefined;
    this.closing.delete(tabId);
    this.pendingHistory.delete(tabId);
    this.lastHistory.delete(tabId);
    this.unresponsive.delete(tabId);
    this.consoleLogs.delete(tabId);
    const wsId = tab.workspaceId;
    const nextActive = this.model.removeTab(tabId, history);
    this.placements.delete(tabId);
    this.emit('closed', tabId);
    if (nextActive) this.activate(nextActive);
    else if (wsId === this.model.activeWorkspaceId) this.create({ workspaceId: wsId });
    this.changed();
  }

  reopenClosed(at = 0): string | null {
    const entry = this.model.popClosed(at);
    if (!entry) return null;
    const ws = this.model.workspaces.find((w) => w.id === entry.workspaceId);
    const tab = newTabState({
      workspaceId: entry.workspaceId,
      profileId: ws?.profileId ?? 'default',
      url: entry.url,
      title: entry.title,
      pinned: entry.pinned,
      muted: entry.muted ?? false,
      zoom: entry.zoom ?? 1,
      security: securityOf(entry.url),
    });
    this.model.addTab(tab);
    this.model.moveTab(tab.id, entry.index);
    if (entry.groupId && this.model.groups.some((g) => g.id === entry.groupId)) this.model.setGroup(tab.id, entry.groupId);
    if (entry.history.length) this.pendingHistory.set(tab.id, { entries: entry.history, index: entry.historyIndex });
    this.activate(tab.id);
    return tab.id;
  }

  /**
   * Whether a page holds text the user typed and has not sent: a text field or text area whose
   * value differs from the one the page gave it, or text typed into an editable area. Read in an
   * isolated world so the page cannot change the answer; only true or false leaves the page, and
   * password fields are never read.
   */
  async unsavedInput(tabId: string): Promise<boolean> {
    const wc = this.views.get(tabId)?.webContents;
    if (!wc || wc.isDestroyed() || wc.isLoading() && !wc.getURL()) return false;
    const code = `(() => {
      const textTypes = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'number']);
      for (const el of document.querySelectorAll('textarea, input')) {
        if (el.disabled || el.readOnly) continue;
        if (el.tagName === 'INPUT' && !textTypes.has((el.getAttribute('type') || '').toLowerCase())) continue;
        if (el.value.trim() && el.value !== el.defaultValue) return true;
      }
      return Boolean(window.__aetherTyped);
    })()`;
    try {
      const result: unknown = await Promise.race([
        wc.executeJavaScriptInIsolatedWorld(1999, [{ code }]),
        new Promise((resolve) => setTimeout(() => resolve(false), 800)),
      ]);
      return result === true;
    } catch {
      return false;
    }
  }

  /**
   * Whether the page shows or plays a live camera, microphone or screen stream: a video call.
   * Asked in an isolated world; only true or false leaves the page.
   */
  async inCall(tabId: string): Promise<boolean> {
    const wc = this.views.get(tabId)?.webContents;
    if (!wc || wc.isDestroyed()) return false;
    const code = `(() => {
      for (const el of document.querySelectorAll('video, audio')) {
        const stream = el.srcObject;
        if (stream && typeof stream.getTracks === 'function' && stream.getTracks().some((t) => t.readyState === 'live')) return true;
      }
      return false;
    })()`;
    try {
      const result: unknown = await Promise.race([
        wc.executeJavaScriptInIsolatedWorld(1999, [{ code }]),
        new Promise((resolve) => setTimeout(() => resolve(false), 800)),
      ]);
      return result === true;
    } catch {
      return false;
    }
  }

  /** Keeps a tab awake (or lets it sleep again) until it closes. */
  setKeepAwake(tabId: string, keep: boolean): void {
    const tab = this.model.getTab(tabId);
    if (!tab) return;
    tab.keepAwake = keep || undefined;
    this.changed();
  }

  /** Marks, in the isolated world, that the user typed into an editable area of the page. */
  private watchTyping(wc: WebContents): void {
    const code = `(() => {
      if (window.__aetherTypingWatch) return;
      window.__aetherTypingWatch = true;
      document.addEventListener('input', (e) => {
        const t = e.target;
        if (t && t.isContentEditable) window.__aetherTyped = true;
      }, true);
      document.addEventListener('submit', () => { window.__aetherTyped = false; }, true);
    })()`;
    void wc.executeJavaScriptInIsolatedWorld(1999, [{ code }]).catch(() => undefined);
  }

  /** Why a tab cannot sleep now, or null when it can. */
  sleepBlocker(tabId: string): 'missing' | 'playing' | 'visible' | 'downloading' | 'devtools' | 'call' | null {
    const tab = this.model.getTab(tabId);
    const view = this.views.get(tabId);
    if (!tab || !view || view.webContents.isDestroyed()) return 'missing';
    const wc = view.webContents;
    if (tab.audible || tab.mediaPlaying || wc.isCurrentlyAudible()) return 'playing';
    if (wc.isDevToolsOpened()) return 'devtools';
    if (this.downloadsFrom(wc.id)) return 'downloading';
    if (this.capturingFrom(wc.id)) return 'call';
    if (this.model.visibleTabIds().includes(tabId)) return 'visible';
    return null;
  }

  /**
   * Puts a tab to sleep. Refuses when the page is playing audio or video, downloading, visible,
   * holds text the user typed, shows a live camera or microphone stream (a call), or its own beforeunload handler asks to stay. Resolves to true
   * only once the page has really closed.
   */
  async sleep(tabId: string): Promise<boolean> {
    if (this.sleepBlocker(tabId)) return false;
    if (await this.unsavedInput(tabId)) return false;
    if (await this.inCall(tabId)) return false;
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed() || this.sleepBlocker(tabId)) return false;
    const history = this.snapshotHistory(tabId);
    if (history) this.lastHistory.set(tabId, history);
    const done = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => finish(false), 5_000);
      const finish = (slept: boolean) => {
        clearTimeout(timer);
        this.sleepWaiters.delete(tabId);
        resolve(slept);
      };
      this.sleepWaiters.set(tabId, finish);
    });
    // waitForBeforeUnload: pages with unsaved changes cancel the close and stay awake.
    view.webContents.close({ waitForBeforeUnload: true });
    return done;
  }

  /**
   * Awake tabs among the given ones that hold text the user typed, for one warning before
   * closing them together (quitting, removing a workspace).
   */
  async tabsWithUnsavedInput(tabIds: string[]): Promise<string[]> {
    const found = await Promise.all(tabIds.map(async (id) => ((await this.unsavedInput(id)) ? id : null)));
    return found.filter((id): id is string => id !== null);
  }

  /**
   * Moves a tab, possibly into another workspace. When that workspace uses another profile,
   * the page is reopened in the new profile's Chromium session (with its back/forward list),
   * so cookies and storage of the two profiles never mix in one tab. Returns true when the
   * profile changed.
   */
  move(tabId: string, toIndex: number, workspaceId?: string): boolean {
    const source = this.model.getTab(tabId)?.workspaceId;
    this.model.moveTab(tabId, toIndex, workspaceId);
    const changed = this.rebindProfile(tabId);
    // The tab left the workspace on screen: show the tab that took its place (waking it if it
    // was asleep), or a new tab when none is left.
    if (source && source !== this.model.getTab(tabId)?.workspaceId && source === this.model.activeWorkspaceId) {
      const next = this.model.activeTabs[source];
      if (next) this.activate(next);
      else this.create({ workspaceId: source });
    }
    this.changed();
    return changed;
  }

  /**
   * Cleans up tabs that the model already removed with their workspace: closes live pages and
   * forgets the per-tab state of sleeping ones, which have no page to report its end.
   */
  disposeRemoved(tabIds: string[]): void {
    for (const tabId of tabIds) {
      const view = this.views.get(tabId);
      if (view && !view.webContents.isDestroyed()) view.webContents.close();
      else this.views.delete(tabId);
      this.pendingHistory.delete(tabId);
      this.lastHistory.delete(tabId);
      this.placements.delete(tabId);
      this.consoleLogs.delete(tabId);
      this.unresponsive.delete(tabId);
      this.closing.delete(tabId);
      this.emit('closed', tabId);
    }
  }

  /** Moves every tab of a workspace to the workspace's current profile (after the profile changed). */
  rebindWorkspace(workspaceId: string): void {
    let changed = false;
    for (const tab of this.model.tabsOf(workspaceId)) changed = this.rebindProfile(tab.id) || changed;
    if (changed) this.changed();
  }

  private rebindProfile(tabId: string): boolean {
    const tab = this.model.getTab(tabId);
    if (!tab) return false;
    const ws = this.model.workspaces.find((w) => w.id === tab.workspaceId);
    const target = ws?.profileId ?? tab.profileId;
    if (target === tab.profileId) return false;
    const history = this.snapshotHistory(tabId);
    const view = this.views.get(tabId);
    if (view) {
      this.views.delete(tabId);
      this.window?.contentView.removeChildView(view);
      if (!view.webContents.isDestroyed()) view.webContents.close();
    }
    tab.profileId = target;
    tab.sleeping = true;
    tab.loading = false;
    tab.audible = false;
    if (history?.entries.length) this.pendingHistory.set(tabId, history);
    if (this.model.visibleTabIds().includes(tabId)) this.ensureView(tab);
    return true;
  }

  closeOthers(tabId: string): void {
    const tab = this.model.getTab(tabId);
    if (!tab) return;
    for (const other of this.model.tabsOf(tab.workspaceId)) {
      if (other.id !== tabId && !other.pinned) this.close(other.id);
    }
  }

  duplicate(tabId: string): string | null {
    const tab = this.model.getTab(tabId);
    if (!tab) return null;
    const history = this.snapshotHistory(tabId);
    const copy = newTabState({
      workspaceId: tab.workspaceId,
      profileId: tab.profileId,
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      security: tab.security,
      muted: tab.muted,
      zoom: tab.zoom,
    });
    this.model.addTab(copy, tabId);
    if (history) this.pendingHistory.set(copy.id, history);
    this.activate(copy.id);
    return copy.id;
  }

  // ---------------- navigation ----------------

  webContentsOf(tabId: string): WebContents | null {
    const view = this.views.get(tabId);
    return view && !view.webContents.isDestroyed() ? view.webContents : null;
  }

  navigate(tabId: string | null, input: string, allowInternal = true): void {
    const id = tabId ?? this.model.activeTab()?.id;
    let url = this.resolveInput(input);
    if (!isAllowedTabUrl(url) || (!allowInternal && url.startsWith('aether://'))) url = this.resolveInput(`"${input}"`);
    if (!id) {
      this.create({ url });
      return;
    }
    const tab = this.model.getTab(id);
    if (!tab) return;
    tab.url = url;
    tab.error = null;
    tab.crashed = false;
    const wc = this.webContentsOf(id);
    if (wc) void wc.loadURL(url).catch(() => undefined);
    else {
      this.pendingHistory.delete(id);
      this.ensureView(tab);
    }
    this.changed();
  }

  back(tabId: string): void {
    const wc = this.webContentsOf(tabId);
    if (wc?.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  }

  forward(tabId: string): void {
    const wc = this.webContentsOf(tabId);
    if (wc?.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  }

  goToIndex(tabId: string, index: number): void {
    this.webContentsOf(tabId)?.navigationHistory.goToIndex(index);
  }

  reload(tabId: string, ignoreCache: boolean): void {
    const tab = this.model.getTab(tabId);
    if (!tab) return;
    const wc = this.webContentsOf(tabId);
    if (!wc || tab.crashed) {
      // Crashed or sleeping tabs are recreated with their back/forward list.
      const history = this.snapshotHistory(tabId);
      if (history?.entries.length) this.pendingHistory.set(tabId, history);
      const view = this.views.get(tabId);
      if (view) {
        // Forget the old view first: its 'destroyed' event must not touch the new one.
        this.views.delete(tabId);
        this.window?.contentView.removeChildView(view);
        if (!view.webContents.isDestroyed()) view.webContents.close();
      }
      tab.crashed = false;
      this.ensureView(tab);
      this.changed();
      return;
    }
    const errorUrl = tab.error?.url;
    if (wc.getURL().startsWith('aether://error') && errorUrl) {
      void wc.loadURL(errorUrl).catch(() => undefined);
      return;
    }
    if (ignoreCache) wc.reloadIgnoringCache();
    else wc.reload();
  }

  stop(tabId: string): void {
    this.webContentsOf(tabId)?.stop();
  }

  zoom(tabId: string, action: 'in' | 'out' | 'reset' | number): void {
    const tab = this.model.getTab(tabId);
    const wc = this.webContentsOf(tabId);
    if (!tab || !wc) return;
    const value =
      typeof action === 'number' ? Math.min(5, Math.max(0.25, action)) : action === 'reset' ? 1 : nextZoom(wc.getZoomFactor(), action);
    wc.setZoomFactor(value);
    tab.zoom = value;
    this.changed();
  }

  setMuted(tabId: string, muted: boolean): void {
    const tab = this.model.getTab(tabId);
    if (!tab) return;
    tab.muted = muted;
    this.webContentsOf(tabId)?.setAudioMuted(muted);
    this.changed();
  }

  find(tabId: string, text: string, options: { forward: boolean; findNext: boolean; matchCase: boolean }): void {
    const wc = this.webContentsOf(tabId);
    if (!wc) return;
    if (!text) {
      wc.stopFindInPage('clearSelection');
      const tab = this.model.getTab(tabId);
      if (tab) tab.find = null;
      this.changed();
      return;
    }
    wc.findInPage(text.slice(0, 500), options);
  }

  stopFind(tabId: string): void {
    this.webContentsOf(tabId)?.stopFindInPage('keepSelection');
    const tab = this.model.getTab(tabId);
    if (tab) tab.find = null;
    this.changed();
  }

  toggleDevTools(tabId: string): void {
    const wc = this.webContentsOf(tabId);
    if (!wc) return;
    if (wc.isDevToolsOpened()) wc.closeDevTools();
    else wc.openDevTools({ mode: 'detach', activate: true });
  }

  // ---------------- layout ----------------

  /** Applies the content rectangles measured by the UI. Views not listed are hidden. */
  layout(placements: ViewPlacement[]): void {
    debugLog('layout', JSON.stringify(placements));
    this.placements = new Map(placements.map((p) => [p.tabId, p]));
    for (const id of this.views.keys()) this.applyPlacement(id);
  }

  /** The page area: the smallest rectangle around the tabs on screen, or null when none shows. */
  pageArea(): { x: number; y: number; width: number; height: number } | null {
    let area: { x1: number; y1: number; x2: number; y2: number } | null = null;
    for (const [id, p] of this.placements) {
      if (!this.views.has(id) || p.bounds.width <= 0 || p.bounds.height <= 0) continue;
      const b = roundRect(p.bounds);
      area = area
        ? { x1: Math.min(area.x1, b.x), y1: Math.min(area.y1, b.y), x2: Math.max(area.x2, b.x + b.width), y2: Math.max(area.y2, b.y + b.height) }
        : { x1: b.x, y1: b.y, x2: b.x + b.width, y2: b.y + b.height };
    }
    return area ? { x: area.x1, y: area.y1, width: area.x2 - area.x1, height: area.y2 - area.y1 } : null;
  }

  /** Where a tab's page sits in the window, while it is on screen. */
  boundsOf(tabId: string): { x: number; y: number; width: number; height: number } | null {
    const p = this.placements.get(tabId);
    return p && p.bounds.width > 0 && p.bounds.height > 0 ? roundRect(p.bounds) : null;
  }

  setOverlay(open: boolean): void {
    debugLog('overlay', open);
    this.overlayOpen = open;
    for (const id of this.views.keys()) this.applyPlacement(id);
  }

  private applyPlacement(tabId: string): void {
    const view = this.views.get(tabId);
    if (!view) return;
    const placement = this.placements.get(tabId);
    const tab = this.model.getTab(tabId);
    const visible = !!placement && !this.overlayOpen && !!tab && !tab.crashed && placement.bounds.width > 0 && placement.bounds.height > 0;
    if (visible && placement) {
      view.setBounds(roundRect(placement.bounds));
      view.setBorderRadius(Math.max(0, Math.round(placement.radius)));
      if (tab.emulation?.fit) this.emit('placed', tabId, roundRect(placement.bounds));
    }
    view.setVisible(visible);
  }

  /** Console errors and warnings of the page since it was last loaded. */
  consoleEntries(tabId: string): ConsoleEntry[] {
    return [...(this.consoleLogs.get(tabId) ?? [])];
  }

  clearConsole(tabId: string): void {
    this.consoleLogs.delete(tabId);
  }

  focusActive(): void {
    const active = this.model.activeTab();
    if (active) this.webContentsOf(active.id)?.focus();
  }

  /**
   * Leaves a page's own fullscreen (requestFullscreen) in every tab that is in it. Runs in an
   * isolated world so the page cannot replace document.exitFullscreen.
   */
  exitPageFullscreen(): void {
    let changed = false;
    for (const tab of this.model.tabs) {
      if (!tab.htmlFullscreen) continue;
      const wc = this.views.get(tab.id)?.webContents;
      if (wc && !wc.isDestroyed()) {
        void wc.executeJavaScriptInIsolatedWorld(1999, [{ code: 'document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : null' }]).catch(() => undefined);
      }
      tab.htmlFullscreen = false;
      this.emit('html-fullscreen', tab.id, false);
      changed = true;
    }
    if (changed) this.changed();
  }

  destroyAll(): void {
    const views = [...this.views.values()];
    this.views.clear();
    for (const view of views) {
      if (!view.webContents.isDestroyed()) view.webContents.close();
    }
    this.lastHistory.clear();
    this.pendingHistory.clear();
  }

  /** For diagnostics and tests: how many maps still hold state for tabs that no longer exist. */
  leakedEntries(): number {
    const ids = new Set(this.model.tabs.map((t) => t.id));
    let leaked = 0;
    for (const map of [this.views, this.placements, this.pendingHistory, this.lastHistory, this.consoleLogs]) {
      for (const id of map.keys()) if (!ids.has(id)) leaked++;
    }
    return leaked;
  }
}

function readHistory(wc: WebContents): NavHistory {
  const all = wc.navigationHistory.getAllEntries();
  const active = wc.navigationHistory.getActiveIndex();
  const entries: NavHistory['entries'] = [];
  let index = 0;
  all.forEach((e, i) => {
    if (!isAllowedTabUrl(e.url)) return;
    if (i <= active) index = entries.length;
    entries.push({ url: e.url, title: e.title });
  });
  return { entries, index };
}

function roundRect(r: Rect): Rect {
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.max(0, Math.round(r.width)), height: Math.max(0, Math.round(r.height)) };
}
