/**
 * Wires every manager together: owns the window, the IPC handlers, keyboard shortcuts,
 * session persistence and the state broadcast to the UI.
 */
import { CodeProjects } from './code-projects';
import { WeatherService } from './weather';
import { SyncManager } from './sync/sync-manager';
import type { SyncWorkspace } from '@shared/sync';
import { BENCHMARK_CATEGORIES } from '@shared/ai-benchmark';
import { isAllowedImageDataUrl, MAX_IMAGES } from '@shared/ai-images';
import { app, BrowserWindow, dialog, Menu, nativeTheme, powerMonitor, safeStorage, session, shell, type Input, type WebContents } from 'electron';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, extname, join } from 'node:path';
import type { CommandId } from '@shared/commands';
import { COMMAND_IDS, findCommandForInput, matchesAccelerator } from '@shared/commands';
import { GROUP_COLOR_VALUES as GROUP_COLORS } from '@shared/groups';
import { capturesTabPreviews } from '@shared/performance';
import type { BrowserSnapshot, SpacesExport, SplitMode, SuggestionItem, Workspace } from '@shared/types';
import { HUD_DRAG_PHASES, hudSelfPatchSchema } from '@shared/hud';
import { SCREEN_MODES, parseEdit } from '@shared/screen-ai';
import { appearanceExportSchema, parseParamsPatch, effectiveKeybindings, parseSettingsLenient, TAB_LAYOUTS, settingsSchema, type Settings } from '@shared/settings';
import type { AiChatMessage } from '@shared/ipc';
import {
  BACKUP_LIMITS,
  BACKUP_PARTS,
  SETTINGS_PARTS,
  applySettingsParts,
  backupFileName,
  bookmarksForImport,
  connectionsNeedingKey,
  createBackup,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  type BackupPartId,
  type BackupPreview,
  type BackupRestoreResult,
  type ParsedBackup,
} from '@shared/backup';
import { UI_MODES, type UiMode } from '@shared/fullscreen';
import { BROWSER_MODE_INFO, BROWSER_MODES, resetBrowserMode, switchBrowserMode, toggleGaming, type BrowserMode } from '@shared/browser-modes';
import { NEW_TAB_URL, buildSearchUrl, hostOf, isAllowedTabUrl, normalizeInput } from '@shared/url';
import { pinnableUrl, sameSite } from '@shared/quick-access';
import { fuzzyMatch } from '@shared/fuzzy';
import { AppDatabase } from './db/database';
import { Broadcaster } from './broadcaster';
import { BrowserModel, DEFAULT_PROFILE, type PersistedState } from './model';
import { HistoryManager } from './managers/history-manager';
import { BookmarkManager } from './managers/bookmark-manager';
import { PermissionStore } from './managers/permission-store';
import { PermissionManager } from './managers/permission-manager';
import { SettingsManager } from './managers/settings-manager';
import { DownloadManager } from './managers/download-manager';
import { SessionManager } from './managers/session-manager';
import { TabManager } from './managers/tab-manager';
import { FullscreenManager } from './managers/fullscreen-manager';
import { PerformanceManager } from './managers/performance-manager';
import { ExtensionManager } from './managers/extension-manager';
import { UpdateManager } from './managers/update-manager';
import { ExtensionPanel } from './managers/extension-panel';
import { AiHud } from './managers/ai-hud';
import { ScreenAssistant } from './managers/screen-assistant';
import { BackgroundMode } from './managers/background-mode';
import { applyNativeMaterial, applyTitleBarOverlay, createMainWindow } from './managers/window-manager';
import { AiManager } from './ai/ai-manager';
import { ShieldManager } from './shield/shield-manager';
import { ChatStore } from './ai/chat-store';
import { chatToMarkdown, chatToText, exportFileName, type ChatMessage } from '@shared/ai-chat';
import { PageTools } from './page-tools';
import { IpcRouter, bool, num, oneOf, str, strArray } from './ipc';
import { BOOKMARK_IMPORT_LIMITS, parseBookmarksHtml } from '@shared/bookmark-html';
import { showPageMenu, showTabMenu, type ContextMenuDeps } from './context-menu';
import { buildAppMenu } from './app-menu';
import { installProtocol, wallpaperDir } from './protocol';
import { debugLog } from './paths';
import { checkRendererSectionReplace, checkRendererSettingsPatch } from './settings-guard';
import { TabSetStore } from './tab-set-store';
import { parseSpacesExport, type ImportedSpace } from '@shared/spaces';
import { TAB_TEXT_LIMITS, findInText } from '@shared/tab-search';
import { ReaderManager } from './reader-manager';
import { BrowserBenchmark } from './benchmark';
import { portableState } from './portable';
import { mainTranslator } from './i18n';
import type { Translator } from '@shared/i18n';
import type { Locale } from '@shared/i18n';
import { formatDate } from '@shared/i18n/format';

const SESSION_KEY = 'session';
/** The settings as they were before the last restore from a backup, for "Undo restore". */
const BEFORE_RESTORE_KEY = 'backup.beforeRestore';
/** Today's date for a folder name: ISO in English as before, the language's own format otherwise. */
const localDate = (locale: Locale) => (locale === 'en' ? new Date().toLocaleDateString('en-CA') : formatDate(new Date(), locale));

/** Commands the main process carries out itself; all others are forwarded to the UI. */
const MAIN_COMMANDS = new Set<CommandId>([
  'tab.new',
  'tab.close',
  'tab.reopen',
  'tab.next',
  'tab.previous',
  'tab.duplicate',
  'tab.pin',
  'tab.mute',
  'tab.select1',
  'tab.select2',
  'tab.select3',
  'tab.select4',
  'tab.select5',
  'tab.select6',
  'tab.select7',
  'tab.select8',
  'tab.selectLast',
  'nav.back',
  'nav.forward',
  'nav.reload',
  'nav.hardReload',
  'nav.stop',
  'nav.home',
  'zoom.in',
  'zoom.out',
  'zoom.reset',
  'devtools.toggle',
  'page.print',
  'page.save',
  'page.viewSource',
  'page.screenshot',
  'bookmark.toggle',
  'bookmarksBar.toggle',
  'history.open',
  'downloads.open',
  'bookmarks.open',
  'settings.open',
  'studio.open',
  'ai.open',
  'ai.hud',
  'ai.screen',
  'math.open',
  'code.open',
  'reader.toggle',
  'workspace.next',
  'workspace.previous',
  'split.close',
  'fullscreen.window',
  'fullscreen.exit',
  'mode.standard',
  'mode.compact',
  'mode.immersive',
  'mode.pure',
  'mode.custom',
  'mode.gaming',
  'ui.reveal',
]);

/**
 * True when WebGL is drawn by the processor rather than the graphics card: a blocked driver,
 * a virtual machine, or hardware acceleration turned off. "auto" effects then avoid animation.
 */
function softwareGraphics(): boolean {
  try {
    const webgl = app.getGPUFeatureStatus().webgl;
    return !webgl || !webgl.startsWith('enabled');
  } catch {
    return false;
  }
}

export class AetherController {
  readonly db: AppDatabase;
  readonly broadcaster = new Broadcaster();
  readonly settings: SettingsManager;
  readonly model = new BrowserModel();
  readonly history: HistoryManager;
  readonly bookmarks: BookmarkManager;
  readonly permissionStore: PermissionStore;
  readonly permissions: PermissionManager;
  readonly downloads: DownloadManager;
  readonly updates: UpdateManager;
  readonly sessions: SessionManager;
  readonly tabs: TabManager;
  readonly fullscreen: FullscreenManager;
  readonly performance: PerformanceManager;
  readonly extensions: ExtensionManager;
  readonly extensionPanel: ExtensionPanel;
  readonly hud: AiHud;
  readonly screenAssistant: ScreenAssistant;
  readonly background: BackgroundMode;
  /** The tab on screen at the last state update (the HUD steps aside when it changes). */
  private lastActiveTabId: string | null = null;
  readonly ai: AiManager;
  readonly shield: ShieldManager;
  readonly benchmark: BrowserBenchmark;
  readonly chats: ChatStore;
  readonly reader: ReaderManager;
  readonly tabSets: TabSetStore;
  /** Hover previews of tabs, in memory only; dropped when the tab closes. */
  private readonly previews = new Map<string, { data: string; at: number }>();
  /** Counts views:overlay calls, so an open that finishes after a close is dropped. */
  private overlayRequest = 0;
  private readonly codeProjects = new CodeProjects();
  private readonly weather = new WeatherService();
  private sync!: SyncManager;
  private syncTimer: NodeJS.Timeout | null = null;
  /** The folder the user picked in the system dialog, the only one sync:setup accepts. */
  private pickedSyncFolder: string | null = null;
  readonly tools: PageTools;
  window: BrowserWindow | null = null;
  private stateTimer: NodeJS.Timeout | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private quitting = false;
  /** The user already agreed to quit while downloads were running. */
  private quitWithDownloadsConfirmed = false;
  /** The backup file the user opened for restoring, kept here so the page never sends it back. */
  private pendingBackup: { id: string; fileName: string; parsed: ParsedBackup } | null = null;

  constructor() {
    this.db = new AppDatabase(join(app.getPath('userData'), 'aether.db'));
    this.settings = new SettingsManager(this.db);
    this.history = new HistoryManager(this.db);
    this.bookmarks = new BookmarkManager(this.db, () => this.tr());
    this.permissionStore = new PermissionStore(this.db);
    this.permissions = new PermissionManager(this.permissionStore, this.broadcaster, (contents) => this.tabIdOf(contents));
    this.downloads = new DownloadManager(this.db, this.settings, this.broadcaster, () => this.window);
    this.downloads.retrySession = () => this.sessions.get(this.model.activeTab()?.profileId ?? 'default');
    this.updates = new UpdateManager((status) => this.broadcaster.toAll('update', status), () => this.tr());
    this.sessions = new SessionManager(this.settings, this.permissions, this.downloads);
    this.tabs = new TabManager(this.model, this.sessions, this.history, this.settings);
    this.tabs.downloadsFrom = (id) => this.downloads.hasActiveDownloadFrom(id);
    this.tabs.capturingFrom = (id) => this.permissions.captures.has(id);
    this.fullscreen = new FullscreenManager(
      this.settings,
      this.broadcaster,
      () => this.model.activeTab()?.url ?? null,
      () => this.tabs.exitPageFullscreen(),
    );
    this.performance = new PerformanceManager(this.tabs, this.downloads, this.settings);
    this.extensions = new ExtensionManager(this.sessions, this.settings);
    this.extensionPanel = new ExtensionPanel({
      window: () => this.window,
      session: () => {
        const ws = this.model.workspaces.find((w) => w.id === this.model.activeWorkspaceId);
        return this.sessions.get(this.model.activeTab()?.profileId ?? ws?.profileId ?? DEFAULT_PROFILE.id);
      },
      extension: (id) => this.extensions.get(id),
      openInTab: (url) => this.tabs.create({ url }),
      closed: () => this.broadcaster.toUi('ext:panelClosed', true),
      focusPage: () => {
        const tabId = this.targetTab();
        if (tabId) this.tabs.webContentsOf(tabId)?.focus();
      },
      input: (input, event) => this.onInput(null, input, event),
      translator: () => this.tr(),
    });
    this.hud = new AiHud({
      window: () => this.window,
      settings: () => this.settings.get().hud,
      save: (patch) => void this.settings.replaceSection('hud', { ...this.settings.get().hud, ...patch }),
      pageArea: () => this.tabs.pageArea(),
      focusPage: () => {
        const tabId = this.targetTab();
        if (tabId) this.tabs.webContentsOf(tabId)?.focus();
      },
      input: (input, event) => this.onInput(null, input, event),
      changed: (state) => this.broadcaster.toUi('hud:state', state),
    });
    this.ai = new AiManager(this.db, this.settings, this.broadcaster);
    this.screenAssistant = new ScreenAssistant({
      db: this.db,
      settings: () => this.settings.get(),
      save: (patch) => void this.settings.replaceSection('screenAi', { ...this.settings.get().screenAi, ...patch }),
      ai: this.ai,
      translator: () => this.tr(),
      restart: () => {
        void this.confirmCloseUnsaved().then((ok) => {
          if (!ok) return;
          if (!this.confirmQuitWithDownloads()) return this.resetCloseChecks();
          app.relaunch();
          app.quit();
        });
      },
      openSettings: (section) => {
        this.background.showWindow();
        this.openSettingsAt(section);
      },
    });
    this.background = new BackgroundMode({
      window: () => this.window,
      enabled: () => {
        return this.screenAssistant.active && this.settings.get().screenAi.background;
      },
      ask: () => this.screenAssistant.pressed(),
      quit: () => app.quit(),
      translator: () => this.tr(),
    });
    this.shield = new ShieldManager(this.db, this.settings, (counts) => {
      const byTab: Record<string, number> = {};
      for (const tab of this.model.tabs) {
        const id = this.tabs.webContentsOf(tab.id)?.id;
        if (id !== undefined && counts[id] !== undefined) byTab[tab.id] = counts[id];
      }
      this.broadcaster.toUi('shield:counts', byTab);
    });
    this.benchmark = new BrowserBenchmark({
      db: this.db,
      version: app.getVersion(),
      settings: this.settings,
      tabs: this.tabs,
      activeTabId: () => this.model.activeTab()?.id ?? null,
      workspacesWithTabs: () => {
        const active = this.model.activeWorkspaceId;
        return [active, ...this.model.workspaces.map((w) => w.id).filter((id) => id !== active)].filter((id) => this.model.tabsOf(id).length > 0);
      },
      activateWorkspace: (id) => this.activateWorkspace(id),
      flushState: () => this.sendState(),
      ui: () => (this.window && !this.window.isDestroyed() ? this.window.webContents : null),
      memoryKb: () => this.performance.totalMemoryKb(),
      startupMs: () => this.performance.startup(),
    });
    // Tabs writing an AI answer stay awake.
    this.performance.aiBusy = () => this.ai.busyWebContentsIds();
    this.chats = new ChatStore(this.db);
    this.reader = new ReaderManager(this.db, () => this.tr());
    this.tabSets = new TabSetStore(this.db, () => this.tr());
    this.tools = new PageTools(this.tabs, this.sessions, () => this.tr());
  }

  /** The interface language right now: menus, dialogs, notices and error text follow the setting. */
  private tr() {
    return mainTranslator(this.settings.get());
  }

  // ---------------- startup ----------------

  start(): void {
    // The UI (default session) needs aether://media for custom wallpapers.
    installProtocol(session.defaultSession);
    this.sessions.whenCreated((ses) => void this.extensions.loadInto(ses));
    this.sessions.whenCreated((ses) => this.shield.attach(ses));
    this.restoreSession();
    this.registerIpc();
    this.wireEvents();
    this.createWindow();
    this.screenAssistant.applyShortcut();
    this.background.update();
    this.performance.start();
    this.sync = this.createSync();
    // Sync shortly after start and every 5 minutes while it is set up.
    const syncSoon = () => {
      if (this.sync.status().configured) void this.sync.syncNow().then(() => this.scheduleState(), () => undefined);
    };
    setTimeout(syncSoon, 20_000).unref?.();
    this.syncTimer = setInterval(syncSoon, 5 * 60_000);
    this.installAppMenu();
  }

  /** On macOS the menu bar shows the application menu; elsewhere it opens from the "⋯" button. */
  private installAppMenu(): void {
    Menu.setApplicationMenu(process.platform === 'darwin' ? buildAppMenu((id) => this.runCommand(id), this.tr()) : null);
  }

  private restoreSession(): void {
    const saved = this.db.getJson<PersistedState>(SESSION_KEY);
    const restoreTabs = this.settings.get().startup.restoreSession;
    if (saved) {
      this.model.restore(saved, restoreTabs);
      if (restoreTabs) {
        for (const [tabId, history] of Object.entries(saved.tabHistory ?? {})) {
          if (this.model.getTab(tabId)) this.tabs.setPendingHistory(tabId, history);
        }
      }
    } else {
      // First run: name the starting workspace in the interface language.
      const { t } = this.tr();
      const first = this.model.workspaces[0];
      if (first) first.name = t('Personal');
    }
  }

  private createWindow(): void {
    const win = createMainWindow(this.db, this.settings.get());
    this.window = win;
    this.broadcaster.setUi(win.webContents);
    this.tabs.attachWindow(win);
    this.fullscreen.attach(win);
    win.webContents.on('before-input-event', (event, input) => this.onInput(null, input, event));
    const refresh = () => this.scheduleState();
    win.on('maximize', refresh);
    win.on('unmaximize', refresh);
    win.on('enter-full-screen', refresh);
    win.on('leave-full-screen', refresh);
    win.on('focus', refresh);
    win.on('blur', refresh);
    win.on('close', (event) => {
      // The user keeps Aether running for the screen assistant: closing only puts the window away.
      if (!this.quitting && this.background.keepsRunning()) {
        event.preventDefault();
        this.saveSession();
        this.background.hideWindow();
        return;
      }
      if (!this.unsavedConfirmed) {
        // Pages with text the user typed are asked about first (an async check), then the
        // window closes again with the answer.
        event.preventDefault();
        void this.confirmCloseUnsaved().then((ok) => {
          if (ok && !win.isDestroyed()) win.close();
        });
        return;
      }
      if (!this.confirmQuitWithDownloads()) {
        event.preventDefault();
        this.resetCloseChecks();
        return;
      }
      this.saveSession();
    });
    win.on('closed', () => {
      this.window = null;
      // Aether has one main window. Without it, site popups would keep a windowless app running
      // with tab pages (and their audio) alive, so close everything and quit.
      this.tabs.destroyAll();
      for (const other of BrowserWindow.getAllWindows()) if (!other.isDestroyed()) other.close();
      app.quit();
    });
    win.webContents.once('did-finish-load', () => {
      this.performance.markStartup();
      // Open the start page when the workspace has no tabs (first run or session not restored).
      if (!this.model.activeTab()) {
        const home = this.settings.get().startup.homepage;
        this.tabs.create({ url: home && isAllowedTabUrl(normalizeInput(home)) ? home : NEW_TAB_URL });
      } else {
        const active = this.model.activeTab();
        if (active) this.tabs.activate(active.id);
      }
      this.sendState();
    });
  }

  private wireEvents(): void {
    // "Auto" effects quality goes down a step on battery power.
    powerMonitor.on('on-battery', () => this.scheduleState());
    powerMonitor.on('on-ac', () => this.scheduleState());
    app.on('gpu-info-update', () => this.scheduleState());
    this.tabs.on('changed', () => this.scheduleState());
    this.tabs.on('input', (tabId, input, event) => this.onInput(tabId, input, event));
    this.tabs.on('context-menu', (tabId, params) => showPageMenu(this.menuDeps(), tabId, params));
    this.tabs.on('html-fullscreen', () => this.scheduleState());
    this.tabs.on('navigated', (tabId, url) => {
      if (this.model.activeTab()?.id === tabId) this.fullscreen.applySiteMode(url);
    });
    this.tabs.on('external-link', (tabId, url, pageUrl) => {
      const tab = this.model.getTab(tabId);
      const wc = this.tabs.webContentsOf(tabId);
      if (!tab || !wc) return;
      void this.permissions.requestExternal(tab.profileId, wc, pageUrl, url).then((granted) => {
        if (granted) void shell.openExternal(url).catch(() => undefined);
      });
    });
    this.tabs.on('closed', (tabId) => {
      this.permissions.cancelForTab(tabId);
      this.previews.delete(tabId);
    });
    this.tabs.on('navigated', (tabId) => {
      this.previews.delete(tabId);
      // A prompt belongs to the page that asked; on another page it would be answered for the wrong site.
      this.permissions.cancelForTab(tabId);
    });
    // The page is still on screen at this moment, so the picture is not empty.
    this.tabs.on('hiding', (tabId) => {
      // Eco mode skips the picture taken for the palette's tab previews.
      if (!capturesTabPreviews(this.settings.get().performance, powerMonitor.isOnBatteryPower())) return;
      void this.tools
        .thumbnail(tabId)
        .then((data) => {
          // The tab may have closed while the picture was taken.
          if (data && this.model.getTab(tabId)) this.previews.set(tabId, { data, at: Date.now() });
        })
        .catch(() => undefined);
    });
    this.settings.on('change', (next, prev) => {
      this.broadcaster.toAll('settings', next);
      if (this.window && next.appearance.nativeMaterial !== prev.appearance.nativeMaterial) applyNativeMaterial(this.window, next);
      // The menu bar is built once, so a new interface language needs a new menu.
      if (next.language !== prev.language) this.installAppMenu();
      if (next.hud !== prev.hud) this.hud.raise();
      if (next.screenAi !== prev.screenAi || next.keybindings !== prev.keybindings) this.screenAssistant.settingsChanged();
      // The connection, its address or the choice of it: consent to send ends with the old one.
      if (next.ai !== prev.ai || next.screenAi !== prev.screenAi) this.screenAssistant.connectionChanged();
      if (next.screenAi !== prev.screenAi || next.language !== prev.language) this.background.update();
    });
    nativeTheme.on('updated', () => this.broadcaster.toAll('system:theme', nativeTheme.shouldUseDarkColors));
  }

  private menuDeps(): ContextMenuDeps {
    return {
      tabs: this.tabs,
      settings: this.settings,
      broadcaster: this.broadcaster,
      tools: this.tools,
      window: () => this.window,
      bookmarkToggle: (url, title, tabId) => this.bookmarks.toggle(url, title, this.model.getTab(tabId)?.profileId ?? this.activeProfileId()),
      openReader: (tabId) =>
        void this.openReader(tabId).then((r) => {
          if (!r.ok) this.broadcaster.toUi('notice', { id: randomUUID(), kind: 'info', message: r.reason });
        }),
      hud: (action, text, tabId) => this.hud.request({ kind: 'action', action, text: text.slice(0, 200_000), tabId }),
    };
  }

  // ---------------- state ----------------

  snapshot(): BrowserSnapshot {
    const win = this.window;
    return {
      tabs: this.model.tabs,
      groups: this.model.groups,
      workspaces: this.model.workspaces,
      profiles: this.model.profiles,
      splits: this.model.splits,
      activeWorkspaceId: this.model.activeWorkspaceId,
      activeTabs: this.model.activeTabs,
      closedTabsCount: this.model.closed.length,
      window: {
        platform: process.platform,
        isFullScreen: Boolean(win && !win.isDestroyed() && win.isFullScreen()),
        isMaximized: Boolean(win && !win.isDestroyed() && win.isMaximized()),
        isFocused: Boolean(win && !win.isDestroyed() && win.isFocused()),
        onBattery: powerMonitor.isOnBatteryPower(),
        softwareGraphics: softwareGraphics(),
        systemLanguages: app.getPreferredSystemLanguages(),
        versions: {
          app: app.getVersion(),
          electron: process.versions.electron,
          chrome: process.versions.chrome,
          node: process.versions.node,
        },
      },
    };
  }

  private scheduleState(): void {
    if (!this.stateTimer) this.stateTimer = setTimeout(() => this.sendState(), 16);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveSession(), 1500);
  }

  private sendState(): void {
    if (this.stateTimer) clearTimeout(this.stateTimer);
    this.stateTimer = null;
    this.broadcaster.toAll('state', this.snapshot());
    const active = this.model.activeTab()?.id ?? null;
    if (active !== this.lastActiveTabId) {
      this.lastActiveTabId = active;
      this.hud.tabChanged();
    }
  }

  saveSession(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      this.db.setJson(SESSION_KEY, this.model.toPersisted((id) => this.tabs.historyOf(id)));
    } catch (error) {
      console.error('[session] save failed', error);
    }
  }

  /** The profile whose data a request may read or change: the requesting tab's, else the active one. */
  profileFor(sender: { kind: string; contents: WebContents }): string {
    if (sender.kind === 'internal') {
      const own = this.model.getTab(this.tabIdOf(sender.contents));
      if (own) return own.profileId;
    }
    return this.activeProfileId();
  }

  /** Finds the tab's article and shows it at aether://reader in the same tab. */
  async openReader(tabId: string): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
    const tab = this.model.getTab(tabId);
    const { t } = this.tr();
    if (!tab || tab.sleeping || tab.crashed) return { ok: false, reason: t('Open the page first.') };
    if (!/^https?:/.test(tab.url)) return { ok: false, reason: t('Reader mode works on web pages.') };
    let extracted;
    try {
      extracted = await this.tools.article(tabId);
    } catch (error) {
      debugLog('reader', String(error));
      return { ok: false, reason: t('The page could not be read. Try again once it has loaded.') };
    }
    if (extracted.result.error) debugLog('reader', extracted.result.error);
    const article = this.reader.add(tab.profileId, extracted.url, extracted.result);
    if (!article) return { ok: false, reason: t('No article was found on this page.') };
    this.tabs.navigate(tabId, `aether://reader/?id=${encodeURIComponent(article.id)}`, true);
    return { ok: true, id: article.id };
  }

  activeProfileId(): string {
    const ws = this.model.workspaces.find((w) => w.id === this.model.activeWorkspaceId);
    return this.model.activeTab()?.profileId ?? ws?.profileId ?? DEFAULT_PROFILE.id;
  }

  tabIdOf(contents: WebContents): string | null {
    for (const [id, view] of this.tabs.views) if (view.webContents === contents) return id;
    return null;
  }

  /** The part of the page right under the HUD, small and ready to blur (Liquid Glass). */
  private async hudBackdrop(): Promise<string | null> {
    const tabId = this.targetTab();
    const hud = this.hud.bounds();
    const page = tabId ? this.tabs.boundsOf(tabId) : null;
    if (!tabId || !hud || !page) return null;
    // The part of the page right under the HUD, in the page's own coordinates.
    const x = Math.max(0, hud.x - page.x);
    const y = Math.max(0, hud.y - page.y);
    const width = Math.min(hud.width, page.width - x);
    const height = Math.min(hud.height, page.height - y);
    if (width <= 0 || height <= 0) return null;
    return this.tools.backdrop(tabId, { x, y, width, height }).catch(() => null);
  }

  private targetTab(): string | null {
    const active = this.model.activeTab();
    if (!active) return null;
    const split = this.model.splitOf(active.id);
    return split ? split.focusedTabId : active.id;
  }

  // ---------------- shortcuts ----------------

  /** Tab whose settings page is recording a new shortcut: its keys are not treated as commands. */
  /** Settings pages that have recorded a shortcut, each watched once for being closed. */
  private readonly recorders = new WeakSet<WebContents>();
  private recordingTabId: string | null = null;

  private onInput(tabId: string | null, input: Input, event: Electron.Event): void {
    if (input.type !== 'keyDown') return;
    // Keys typed into pages are never logged, not even with AETHER_DEBUG: they can be passwords.
    if (tabId !== null && tabId === this.recordingTabId) return;
    if (input.key === 'Escape' && !input.control && !input.meta && !input.alt && !input.shift) {
      if (this.fullscreen.handleEscape()) event.preventDefault();
      return;
    }
    const settings = this.settings.get();
    const id = findCommandForInput(effectiveKeybindings(settings, process.platform), input, process.platform);
    if (!id) {
      // A fullscreen preset's own hotkey applies that preset (commands come first).
      const preset = settings.fullscreen.presets.find((p) => matchesAccelerator(p.hotkey, input, process.platform));
      if (preset) {
        event.preventDefault();
        this.fullscreen.setMode('custom', preset.id);
      }
      return;
    }
    debugLog('shortcut', tabId ?? 'ui', id);
    event.preventDefault();
    this.runCommand(id);
  }

  runCommand(id: CommandId): void {
    if (!MAIN_COMMANDS.has(id)) {
      // The extensions panel opens without taking the keyboard from the page.
      if (id !== 'extensions.panel') this.window?.webContents.focus();
      this.broadcaster.toUi('command', { id });
      return;
    }
    const tabId = this.targetTab();
    const wsTabs = this.model.tabsOf(this.model.activeWorkspaceId);
    const activeIndex = wsTabs.findIndex((t) => t.id === this.model.activeTab()?.id);
    const open = (url: string) => {
      const existing = wsTabs.find((t) => t.url.startsWith(url));
      if (existing) this.tabs.activate(existing.id);
      else this.tabs.create({ url });
    };
    switch (id) {
      case 'tab.new':
        this.tabs.create({});
        this.broadcaster.toUi('command', { id: 'address.focus' });
        this.window?.webContents.focus();
        break;
      case 'tab.close':
        if (tabId) this.tabs.close(tabId);
        break;
      case 'tab.reopen':
        this.tabs.reopenClosed();
        break;
      case 'tab.next':
      case 'tab.previous': {
        if (wsTabs.length < 2) break;
        const delta = id === 'tab.next' ? 1 : -1;
        const next = wsTabs[(activeIndex + delta + wsTabs.length) % wsTabs.length];
        if (next) this.tabs.activate(next.id);
        break;
      }
      case 'tab.selectLast': {
        const last = wsTabs[wsTabs.length - 1];
        if (last) this.tabs.activate(last.id);
        break;
      }
      case 'tab.duplicate':
        if (tabId) this.tabs.duplicate(tabId);
        break;
      case 'tab.pin':
        if (tabId) {
          this.model.setPinned(tabId, !this.model.getTab(tabId)?.pinned);
          this.scheduleState();
        }
        break;
      case 'tab.mute':
        if (tabId) this.tabs.setMuted(tabId, !this.model.getTab(tabId)?.muted);
        break;
      case 'nav.back':
        if (tabId) this.tabs.back(tabId);
        break;
      case 'nav.forward':
        if (tabId) this.tabs.forward(tabId);
        break;
      case 'nav.reload':
      case 'nav.hardReload':
        if (tabId) this.tabs.reload(tabId, id === 'nav.hardReload');
        break;
      case 'nav.stop':
        if (tabId) this.tabs.stop(tabId);
        break;
      case 'nav.home':
        this.tabs.navigate(tabId, this.settings.get().startup.homepage || NEW_TAB_URL);
        break;
      case 'zoom.in':
      case 'zoom.out':
      case 'zoom.reset':
        if (tabId) this.tabs.zoom(tabId, id === 'zoom.in' ? 'in' : id === 'zoom.out' ? 'out' : 'reset');
        break;
      case 'devtools.toggle':
        if (tabId) this.tabs.toggleDevTools(tabId);
        break;
      case 'page.print':
        if (tabId) this.tabs.webContentsOf(tabId)?.print();
        break;
      case 'page.save': {
        const wc = tabId ? this.tabs.webContentsOf(tabId) : null;
        if (wc && /^https?:/.test(wc.getURL())) wc.downloadURL(wc.getURL());
        break;
      }
      case 'page.viewSource': {
        const url = tabId ? this.tabs.webContentsOf(tabId)?.getURL() : null;
        if (url && /^https?:/.test(url)) this.tabs.create({ url: `view-source:${url}`, afterTabId: tabId ?? undefined });
        break;
      }
      case 'page.screenshot':
        if (tabId) void this.screenshot(tabId, false);
        break;
      case 'bookmark.toggle': {
        const wc = tabId ? this.tabs.webContentsOf(tabId) : null;
        if (wc) {
          const { t } = this.tr();
          const added = this.bookmarks.toggle(wc.getURL(), wc.getTitle(), this.model.getTab(tabId)?.profileId ?? this.activeProfileId());
          this.broadcaster.toUi('notice', { id: randomUUID(), kind: 'success', message: added ? t('Bookmark added') : t('Bookmark removed') });
        }
        break;
      }
      case 'bookmarksBar.toggle':
        this.settings.update({ layout: { bookmarksBarVisible: !this.settings.get().layout.bookmarksBarVisible } });
        break;
      case 'history.open':
        open('aether://history/');
        break;
      case 'downloads.open':
        open('aether://downloads/');
        break;
      case 'bookmarks.open':
        open('aether://bookmarks/');
        break;
      case 'settings.open':
        open('aether://settings/');
        break;
      case 'studio.open':
        open('aether://studio/');
        break;
      case 'ai.open':
        open('aether://ai/');
        break;
      case 'ai.hud':
        this.hud.toggle(this.settings.get().hud.focusOnShortcut);
        break;
      case 'ai.screen':
        if (this.screenAssistant.active) this.screenAssistant.pressed();
        else this.openSettingsAt('screen-ai');
        break;
      case 'math.open':
        open('aether://math/');
        break;
      case 'code.open':
        open('aether://code/');
        break;
      case 'reader.toggle': {
        const active = this.model.activeTab();
        if (!active) break;
        if (active.url.startsWith('aether://reader/')) {
          const article = this.reader.get(active.profileId, new URL(active.url).searchParams.get('id') ?? '');
          if (article) this.tabs.navigate(active.id, article.url, false);
          break;
        }
        void this.openReader(active.id).then((r) => {
          if (!r.ok) this.broadcaster.toUi('notice', { id: randomUUID(), kind: 'info', message: r.reason });
        });
        break;
      }
      case 'workspace.next':
      case 'workspace.previous': {
        const list = [...this.model.workspaces].sort((a, b) => a.order - b.order);
        const index = list.findIndex((w) => w.id === this.model.activeWorkspaceId);
        const next = list[(index + (id === 'workspace.next' ? 1 : -1) + list.length) % list.length];
        if (next) this.activateWorkspace(next.id);
        break;
      }
      case 'split.close': {
        const active = this.model.activeTab();
        const split = active ? this.model.splitOf(active.id) : undefined;
        if (split) {
          this.model.removeSplit(split.id);
          this.scheduleState();
        }
        break;
      }
      case 'fullscreen.window':
        this.fullscreen.setWindowFullScreen('toggle');
        break;
      case 'fullscreen.exit':
        this.fullscreen.exitEverything();
        break;
      case 'mode.standard':
      case 'mode.compact':
      case 'mode.immersive':
      case 'mode.pure':
      case 'mode.custom':
        this.setMode(id.slice(5) as UiMode);
        break;
      case 'ui.reveal':
        this.fullscreen.toggleReveal();
        break;
      case 'mode.gaming':
        this.setBrowserMode('toggle-gaming');
        break;
      default: {
        const match = /^tab\.select(\d)$/.exec(id);
        if (match) {
          const tab = wsTabs[Number(match[1]) - 1];
          if (tab) this.tabs.activate(tab.id);
        }
      }
    }
  }

  /** Opens one section of Settings, in the settings tab of this workspace if there is one. */
  private openSettingsAt(section: string): void {
    const url = `aether://settings/#${section}`;
    const existing = this.model.tabsOf(this.model.activeWorkspaceId).find((x) => x.url.startsWith('aether://settings/'));
    if (!existing) {
      this.tabs.create({ url });
      return;
    }
    this.tabs.activate(existing.id);
    this.tabs.navigate(existing.id, url, true);
  }

  /**
   * Switches the browser mode (Standard, Gaming...): the current look and performance settings
   * are kept for the mode being left and the new mode's own are loaded. Entering Gaming offers
   * to stop local AI answers being written; nothing is stopped without the user's click.
   */
  setBrowserMode(target: BrowserMode | 'toggle-gaming'): void {
    const before = this.settings.get();
    const next = target === 'toggle-gaming' ? toggleGaming(before) : switchBrowserMode(before, target);
    if (next === before) return;
    this.settings.replaceAll(next);
    const { t } = this.tr();
    const active = next.browserModes.active;
    const running = active === 'gaming' && next.browserModes.offerStopAi ? this.ai.runningLocal().length : 0;
    this.broadcaster.toUi(
      'notice',
      running > 0
        ? {
            id: randomUUID(),
            kind: 'warning',
            message: t('Gaming is on. A local AI model is still writing an answer and uses the processor and graphics memory.'),
            action: { id: 'stop-local-ai', label: t('Stop the answer') },
          }
        : { id: randomUUID(), kind: 'info', message: t('{mode} mode is on', { mode: t(BROWSER_MODE_INFO[active].title) }) },
    );
    // Limits of the new mode apply now rather than at the next timer check.
    setTimeout(() => void this.performance.tick(), 500);
  }

  /**
   * Opens a site pinned in Quick Access. "tab" switches to a tab that already shows it, else
   * opens one; "newTab" always opens one; "split" opens it beside the current tab; "workspace"
   * opens it in the workspace chosen for it (made the first time, named after the site).
   */
  private openQuick(id: string, how: 'tab' | 'newTab' | 'split' | 'workspace' | null): void {
    const settings = this.settings.get();
    const item = settings.quickAccess.items.find((i) => i.id === id);
    if (!item || pinnableUrl(item.url) === null) throw new Error('Unknown pinned site');
    const mode = how ?? item.open;
    if (mode === 'workspace') {
      let ws = this.model.workspaces.find((w) => w.id === item.workspaceId);
      if (!ws) {
        ws = this.model.createWorkspace({ name: item.title.slice(0, 60), icon: 'globe', color: item.color ?? '#7c9cff', profileId: 'default' });
        this.settings.replaceSection('quickAccess', {
          ...settings.quickAccess,
          items: settings.quickAccess.items.map((i) => (i.id === item.id ? { ...i, workspaceId: ws!.id } : i)),
        });
      }
      this.activateWorkspace(ws.id);
      const existing = this.model.tabsOf(ws.id).find((t) => sameSite(t.url, item.url));
      if (existing) this.tabs.activate(existing.id);
      else this.tabs.create({ url: item.url, workspaceId: ws.id });
      this.scheduleState();
      return;
    }
    const tabsHere = this.model.tabsOf(this.model.activeWorkspaceId);
    if (mode === 'tab') {
      const existing = tabsHere.find((t) => sameSite(t.url, item.url));
      if (existing) {
        this.tabs.activate(existing.id);
        return;
      }
    }
    const current = this.model.activeTab();
    const created = this.tabs.create({ url: item.url, ...(mode === 'split' && current ? { afterTabId: current.id } : {}) });
    if (mode === 'split' && current && current.id !== created.id && !this.model.splitOf(current.id)) {
      const split = this.model.createSplit([current.id, created.id], 'horizontal');
      if (split) for (const tabId of split.tabIds) {
        const t = this.model.getTab(tabId);
        if (t) this.tabs.ensureView(t);
      }
      this.scheduleState();
    }
  }

  private setMode(mode: UiMode, presetId?: string): void {
    this.fullscreen.setMode(mode, presetId);
    const active = this.model.activeTab();
    if (active && this.settings.get().fullscreen.rememberPerSite) this.fullscreen.rememberForSite(active.url);
  }

  /** Keeps the workspace's tabs (addresses, titles, pins) as a saved set. */
  private saveTabSet(workspaceId: string, archived: boolean): string {
    const { t } = this.tr();
    const ws = this.model.workspaces.find((w) => w.id === workspaceId);
    if (!ws) throw new Error(t('Workspace not found.'));
    const tabs = this.model
      .tabsOf(workspaceId)
      .filter((t) => t.url !== NEW_TAB_URL)
      .map((t) => ({ url: t.url, title: t.title, pinned: t.pinned }));
    if (!tabs.length && !archived) throw new Error(t('This workspace has no pages to save.'));
    return this.tabSets.add({ profileId: ws.profileId, name: ws.name, icon: ws.icon, color: ws.color, themeId: ws.themeId, tabs, archived });
  }

  /**
   * Opens a saved set as a new workspace in the set's own profile (the default profile if that
   * one was deleted), so its pages get the cookies of the profile they were saved from. An
   * archived set leaves the archive; a saved one stays for next time.
   */
  private restoreTabSet(id: string): string {
    const { t } = this.tr();
    const set = this.tabSets.get(id);
    if (!set) throw new Error(t('That saved set no longer exists.'));
    const profileId = this.model.profiles.some((p) => p.id === set.profileId) ? set.profileId : 'default';
    const ws = this.model.createWorkspace({ name: set.name, icon: set.icon || 'layers', color: set.color || '#7c9cff', profileId, themeId: set.themeId });
    const tabs = set.tabs.length ? set.tabs : [{ url: NEW_TAB_URL, title: t('New Tab'), pinned: false }];
    tabs.forEach((t, i) => this.tabs.create({ url: t.url, workspaceId: ws.id, activate: false, pinned: t.pinned }, { title: t.title, sleeping: i > 0 }));
    const first = this.model.tabsOf(ws.id)[0];
    if (first) this.model.activeTabs[ws.id] = first.id;
    this.activateWorkspace(ws.id);
    if (set.archived) this.tabSets.delete(id);
    this.scheduleState();
    return ws.id;
  }

  private exportSpaces(): string {
    const data: SpacesExport = {
      format: 'aether-spaces',
      version: 1,
      exportedAt: new Date().toISOString(),
      spaces: this.spacesForExport(),
    };
    return JSON.stringify(data, null, 2);
  }

  /** Open workspaces (in order) and saved sets, as a spaces export and a backup carry them. */
  private spacesForExport(): SpacesExport['spaces'] {
    const profileName = (id: string) => this.model.profiles.find((p) => p.id === id)?.name ?? 'Default';
    return [
      ...[...this.model.workspaces]
        .sort((a, b) => a.order - b.order)
        .map((w) => ({
          name: w.name,
          icon: w.icon,
          color: w.color,
          themeId: w.themeId,
          profileName: profileName(w.profileId),
          tabs: this.model
            .tabsOf(w.id)
            .filter((t) => t.url !== NEW_TAB_URL)
            .map((t) => ({ url: t.url, title: t.title, pinned: t.pinned })),
          archived: false,
        })),
      ...this.tabSets.list().map((t) => ({ name: t.name, icon: t.icon, color: t.color, themeId: t.themeId, profileName: profileName(t.profileId), tabs: t.tabs, archived: t.archived })),
    ];
  }

  /**
   * Adds the spaces of an export as saved sets (nothing open changes). A set goes to the
   * profile with the same name if there is one, otherwise to the default profile.
   */
  private importSpaces(json: string): number {
    let spaces: ReturnType<typeof parseSpacesExport>;
    try {
      spaces = parseSpacesExport(json);
    } catch (e) {
      throw new Error(this.tr().t(e instanceof Error ? e.message : String(e)), { cause: e });
    }
    return this.addSpacesAsSets(spaces);
  }

  private addSpacesAsSets(spaces: ImportedSpace[]): number {
    let added = 0;
    for (const sp of spaces) {
      const profile = this.model.profiles.find((p) => p.name === sp.profileName);
      this.tabSets.add({ profileId: profile?.id ?? 'default', name: sp.name, icon: sp.icon, color: sp.color, themeId: sp.themeId, tabs: sp.tabs, archived: sp.archived });
      added++;
    }
    return added;
  }

  // ---------------- backup ----------------

  /** Writes a backup of the chosen parts to a file the user picks. Keys are never read. */
  private async exportBackup(parts: BackupPartId[], profileId: string): Promise<boolean> {
    const { t } = this.tr();
    const file = createBackup(
      {
        settings: this.settings.get(),
        hasKey: (id) => this.ai.hasKey(id),
        spaces: this.spacesForExport(),
        bookmarks: this.bookmarks.list(profileId),
        appVersion: app.getVersion(),
      },
      parts,
    );
    const result = await dialog.showSaveDialog(this.window ?? undefined!, {
      title: t('Create backup'),
      defaultPath: backupFileName(),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, serializeBackup(file), 'utf8');
    return true;
  }

  /** Reads a backup the user picks and describes it. Nothing changes until restoreBackup(). */
  private async openBackup(): Promise<BackupPreview | null> {
    const { t } = this.tr();
    const result = await dialog.showOpenDialog(this.window ?? undefined!, {
      title: t('Restore from backup'),
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return null;
    const info = await stat(path);
    if (!info.isFile()) throw new Error(t('This file is not an Aether backup.'));
    if (info.size > BACKUP_LIMITS.bytes) throw new Error(t('The backup file is too large.'));
    let parsed: ParsedBackup;
    try {
      parsed = parseBackup(await readFile(path, 'utf8'));
    } catch (e) {
      throw new Error(t(e instanceof Error ? e.message : String(e)), { cause: e });
    }
    const { parts, counts } = summarizeBackup(parsed.file);
    if (!parts.length) throw new Error(t('This backup has nothing that can be restored.'));
    const id = randomUUID();
    const fileName = basename(path).slice(0, 200);
    this.pendingBackup = { id, fileName, parsed };
    return {
      id,
      fileName,
      createdAt: parsed.file.createdAt,
      appVersion: parsed.file.app.version,
      parts,
      counts,
      connectionsNeedingKey: connectionsNeedingKey(parsed.file, (pid) => this.ai.hasKey(pid)),
      damagedParts: parsed.damagedParts,
      droppedItems: parsed.droppedItems,
      ignoredSecretFields: parsed.ignoredSecretFields,
    };
  }

  /**
   * Applies the chosen parts of the opened backup. Nothing is deleted: themes, modes and
   * connections merge by id, workspaces become saved sets, bookmarks go into a new folder.
   * Settings that are replaced are saved first, so "Undo restore" can put them back.
   */
  private restoreBackup(id: string, parts: BackupPartId[], profileId: string): BackupRestoreResult {
    const { t, locale } = this.tr();
    const pending = this.pendingBackup;
    if (!pending || pending.id !== id) throw new Error(t('Open the backup file again.'));
    const file = pending.parsed.file;
    const present = new Set(summarizeBackup(file).parts);
    const chosen = parts.filter((p) => present.has(p));
    if (!chosen.length) throw new Error(t('Choose at least one part to restore.'));
    this.pendingBackup = null;

    const result: BackupRestoreResult = {
      applied: [],
      report: { settingsSections: 0, shortcuts: null, themes: null, aiModes: null, aiConnections: null },
      workspaces: 0,
      bookmarks: null,
      connectionsNeedingKey: [],
      undoAt: null,
      notes: [],
    };
    const settingsParts = chosen.filter((p) => SETTINGS_PARTS.includes(p));
    if (settingsParts.length) {
      const current = this.settings.get();
      const { next, report } = applySettingsParts(current, file, settingsParts);
      const at = Date.now();
      this.db.setJson(BEFORE_RESTORE_KEY, { at, settings: current });
      this.settings.replaceAll(next);
      result.report = report;
      result.undoAt = at;
      result.applied.push(...settingsParts);
      if (settingsParts.includes('aiConnections')) result.connectionsNeedingKey = connectionsNeedingKey(file, (pid) => this.ai.hasKey(pid));
    }
    if (chosen.includes('workspaces') && file.parts.workspaces) {
      try {
        result.workspaces = this.addSpacesAsSets(file.parts.workspaces.spaces);
      } catch (e) {
        result.notes.push(e instanceof Error ? e.message : String(e));
      }
      result.applied.push('workspaces');
      this.scheduleState();
    }
    if (chosen.includes('bookmarks') && file.parts.bookmarks) {
      const items = bookmarksForImport(file.parts.bookmarks.items, (root) => (root === 'bar' ? t('Bookmarks bar') : t('Other bookmarks')));
      const folderTitle = t('Restored {date}', { date: localDate(locale) });
      const added = items.length ? this.bookmarks.importItems(items, folderTitle, profileId).added : 0;
      result.bookmarks = { added, folderTitle };
      result.applied.push('bookmarks');
    }
    return result;
  }

  private backupUndoInfo(): { at: number } | null {
    const saved = this.db.getJson<{ at?: unknown }>(BEFORE_RESTORE_KEY);
    return saved && typeof saved.at === 'number' ? { at: saved.at } : null;
  }

  /** Puts back the settings from before the last restore. Added bookmarks and sets stay. */
  private undoRestore(): boolean {
    const saved = this.db.getJson<{ settings?: unknown }>(BEFORE_RESTORE_KEY);
    if (!saved) return false;
    this.settings.replaceAll(parseSettingsLenient(saved.settings ?? {}));
    this.db.run('DELETE FROM kv WHERE key = ?', BEFORE_RESTORE_KEY);
    return true;
  }

  private activateWorkspace(id: string): void {
    if (!this.model.workspaces.some((w) => w.id === id)) return;
    this.model.activeWorkspaceId = id;
    // A workspace whose tabs were all opened in the background has no active tab yet: show its
    // first tab rather than adding an empty one.
    const tabId = this.model.activeTabs[id] ?? this.model.tabsOf(id)[0]?.id;
    if (tabId) this.tabs.activate(tabId);
    else this.tabs.create({ workspaceId: id });
    this.scheduleState();
  }

  private async screenshot(tabId: string, fullPage: boolean) {
    const { t } = this.tr();
    try {
      const result = await this.tools.screenshot(tabId, fullPage);
      if (result) this.broadcaster.toUi('notice', { id: randomUUID(), kind: 'success', message: t('Screenshot saved to {path}', { path: result.path }) });
      return result;
    } catch (error) {
      this.broadcaster.toUi('notice', { id: randomUUID(), kind: 'error', message: t('Screenshot failed: {error}', { error: error instanceof Error ? error.message : String(error) }) });
      return null;
    }
  }

  // ---------------- omnibox ----------------

  suggest(text: string, profileId = this.activeProfileId()): SuggestionItem[] {
    const query = text.trim();
    if (!query) return [];
    const items: SuggestionItem[] = [];
    const s = this.settings.get().search;
    const resolved = normalizeInput(query, s.engine, s.customTemplate);
    const looksLikeUrl = !resolved.startsWith(buildSearchUrl(query, s.engine, s.customTemplate));
    if (looksLikeUrl) items.push({ kind: 'url', title: resolved, url: resolved });
    items.push({ kind: 'search', title: query, url: buildSearchUrl(query, s.engine, s.customTemplate) });
    const openTabs = this.model.tabs
      .map((t) => ({ t, score: Math.max(fuzzyMatch(query, t.title)?.score ?? -Infinity, fuzzyMatch(query, t.url)?.score ?? -Infinity) }))
      .filter((x) => x.score > -Infinity && x.t.id !== this.model.activeTab()?.id)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    for (const { t } of openTabs) items.push({ kind: 'tab', title: t.title, url: t.url, tabId: t.id });
    const lower = query.toLowerCase();
    const marks = this.bookmarks
      .list(profileId)
      .filter((b) => b.type === 'bookmark' && b.url && (b.title.toLowerCase().includes(lower) || b.url.toLowerCase().includes(lower)))
      .slice(0, 3);
    for (const b of marks) items.push({ kind: 'bookmark', title: b.title, url: b.url as string });
    const seen = new Set(items.map((i) => i.url));
    for (const h of this.history.suggest(query, 6, profileId)) {
      if (seen.has(h.url)) continue;
      seen.add(h.url);
      items.push({ kind: 'history', title: h.title || h.url, url: h.url });
    }
    return items.slice(0, 12);
  }

  // ---------------- IPC ----------------

  private registerIpc(): void {
    const router = new IpcRouter(
      (contents) => contents === this.window?.webContents,
      (contents) => this.tabIdOf(contents) !== null,
      (contents) => this.extensionPanel.isPanel(contents),
      (contents) => this.hud.isHud(contents),
      (contents) => this.screenAssistant.isScreen(contents),
    );
    const tab = (value: unknown) => str(value, 64);
    /** Text in the interface language at the moment it is shown. */
    const t: Translator['t'] = (text, vars) => this.tr().t(text, vars);
    /** Internal pages may only act on the tab they are displayed in. */
    const ownTab = (sender: { kind: string; contents: WebContents }, requested: string | null) =>
      sender.kind === 'internal' ? this.tabIdOf(sender.contents) : requested === null ? this.targetTab() : tab(requested);

    router.handle('state:get', () => this.snapshot());
    router.handle('settings:get', () => this.settings.get());
    // Only the browser UI may pick a download folder; no sender may edit the extension list.
    router.handle('settings:update', (sender, patch) => {
      checkRendererSettingsPatch(this.settings.get(), patch, { allowDownloadFolder: sender.kind === 'ui' });
      return this.settings.update(patch);
    });
    router.handle('settings:replaceSection', (sender, key, value) => {
      if (!(key in settingsSchema.shape)) throw new Error('Unknown settings section');
      // The HUD shows model output over any page; it only ever changes the AI connections.
      if (sender.kind === 'hud' && key !== 'ai') throw new Error(this.tr().t('Not allowed from the HUD'));
      checkRendererSectionReplace(this.settings.get(), key, value, { allowDownloadFolder: sender.kind === 'ui' });
      return this.settings.replaceSection(key, value);
    });
    router.handle('settings:reset', (_s, section) => {
      if (section !== undefined && !(section in settingsSchema.shape)) throw new Error('Unknown settings section');
      return this.settings.reset(section);
    });
    router.handle('settings:exportAppearance', () => this.exportAppearance());
    router.handle('settings:importAppearance', (_s, json) => this.importAppearance(str(json, 2_000_000)));
    router.handle('settings:exportToFile', async () => {
      const result = await dialog.showSaveDialog(this.window ?? undefined!, {
        title: t('Export appearance'),
        defaultPath: 'aether-theme.json',
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, this.exportAppearance(), 'utf8');
      return true;
    });
    router.handle('settings:importFromFile', async () => {
      const result = await dialog.showOpenDialog(this.window ?? undefined!, {
        title: t('Import appearance'),
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      const path = result.filePaths[0];
      if (result.canceled || !path) return null;
      return this.importAppearance(await readFile(path, 'utf8'));
    });
    router.handle('settings:systemDark', () => nativeTheme.shouldUseDarkColors);
    /** A non-empty list of known backup parts, each at most once. */
    const backupParts = (value: unknown): BackupPartId[] => {
      if (!Array.isArray(value) || value.length === 0 || value.length > BACKUP_PARTS.length) throw new TypeError('Expected a list of backup parts');
      return [...new Set(value.map((v) => oneOf(v, BACKUP_PARTS)))];
    };
    router.handle('backup:export', (s, parts) => this.exportBackup(backupParts(parts), this.profileFor(s)));
    router.handle('backup:open', () => this.openBackup());
    router.handle('backup:restore', (s, id, parts) => this.restoreBackup(str(id, 64), backupParts(parts), this.profileFor(s)));
    router.handle('backup:undoInfo', () => this.backupUndoInfo());
    router.handle('backup:undo', () => this.undoRestore());

    router.handle('tab:create', (sender, options) => {
      const url = options?.url === undefined ? undefined : str(options.url, 32_768);
      // TabManager.create only opens addresses allowed in tabs (isAllowedTabUrl). Internal pages
      // open next to themselves; the browser UI may say where.
      const created = this.tabs.create({
        url,
        workspaceId: options?.workspaceId === undefined ? undefined : str(options.workspaceId, 64),
        activate: options?.activate === undefined ? true : bool(options.activate),
        afterTabId: sender.kind === 'internal' ? (this.tabIdOf(sender.contents) ?? undefined) : options?.afterTabId === undefined ? undefined : str(options.afterTabId, 64),
        pinned: options?.pinned === undefined ? false : bool(options.pinned),
      });
      return created.id;
    });
    router.handle('tab:close', (_s, id) => this.tabs.close(tab(id)));
    router.handle('tab:closeOthers', (_s, id) => this.tabs.closeOthers(tab(id)));
    router.handle('tab:activate', (sender, id) => {
      if (sender.kind === 'internal') {
        // An internal page may switch to an existing tab only in its own workspace (e.g. "recent tabs").
        const own = this.model.getTab(this.tabIdOf(sender.contents));
        const target = this.model.getTab(tab(id));
        if (!own || !target || own.workspaceId !== target.workspaceId) return;
      }
      this.tabs.activate(tab(id));
    });
    router.handle('tab:navigate', (sender, id, input) => {
      const target = ownTab(sender, id);
      this.tabs.navigate(target, str(input, 32_768), true);
      if (sender.kind === 'ui' && target) this.tabs.webContentsOf(target)?.focus();
    });
    router.handle('tab:back', (_s, id) => this.tabs.back(tab(id)));
    router.handle('tab:forward', (_s, id) => this.tabs.forward(tab(id)));
    router.handle('tab:reload', (_s, id, ignoreCache) => this.tabs.reload(tab(id), bool(ignoreCache)));
    router.handle('tab:stop', (_s, id) => this.tabs.stop(tab(id)));
    router.handle('tab:duplicate', (_s, id) => this.tabs.duplicate(tab(id)));
    router.handle('tab:pin', (_s, id, pinned) => {
      this.model.setPinned(tab(id), bool(pinned));
      this.scheduleState();
    });
    router.handle('tab:mute', (_s, id, muted) => this.tabs.setMuted(tab(id), bool(muted)));
    router.handle('tab:move', (_s, id, toIndex, workspaceId) => {
      this.tabs.move(tab(id), num(toIndex, 0, 100_000), workspaceId === undefined ? undefined : str(workspaceId, 64));
    });
    router.handle('tab:reopenClosed', (_s, at) => this.tabs.reopenClosed(at === undefined ? 0 : num(at, 0, 100)));
    router.handle('tabs:recentlyClosed', () =>
      this.model
        .reopenable()
        .slice(0, 10)
        .map((c) => ({ title: c.title.slice(0, 300), url: c.url })),
    );
    router.handle('tab:setGroup', (_s, id, groupId) => {
      this.model.setGroup(tab(id), groupId === null ? null : str(groupId, 64));
      this.scheduleState();
    });
    router.handle('tab:zoom', (_s, id, action) =>
      this.tabs.zoom(tab(id), typeof action === 'number' ? num(action, 0.25, 5) : oneOf(action, ['in', 'out', 'reset'] as const)),
    );
    router.handle('tab:find', (_s, id, text, options) =>
      this.tabs.find(tab(id), str(text, 500), { forward: bool(options.forward), findNext: bool(options.findNext), matchCase: bool(options.matchCase) }),
    );
    router.handle('tab:stopFind', (_s, id) => this.tabs.stopFind(tab(id)));
    router.handle('tab:sleep', (_s, id) => this.tabs.sleep(tab(id)));
    router.handle('tab:devtools', (_s, id) => this.tabs.toggleDevTools(tab(id)));
    router.handle('tab:print', (_s, id) => this.tabs.webContentsOf(tab(id))?.print());
    router.handle('tab:screenshot', (_s, id, fullPage) => this.screenshot(tab(id), bool(fullPage)));
    router.handle('tab:history', (_s, id) => this.tabs.historyOf(tab(id)) ?? { entries: [], index: 0 });
    router.handle('tab:goToIndex', (_s, id, index) => this.tabs.goToIndex(tab(id), num(index, 0, 10_000)));

    router.handle('group:create', (_s, tabIds, name, color) => {
      const group = this.model.createGroup(strArray(tabIds), str(name, 80), color ? str(color, 32) : (GROUP_COLORS[this.model.groups.length % GROUP_COLORS.length] as string));
      this.scheduleState();
      return group?.id ?? '';
    });
    router.handle('group:update', (_s, id, patch) => {
      this.model.updateGroup(str(id, 64), {
        ...(patch.name !== undefined ? { name: str(patch.name, 80) } : {}),
        ...(patch.color !== undefined ? { color: str(patch.color, 32) } : {}),
        ...(patch.collapsed !== undefined ? { collapsed: bool(patch.collapsed) } : {}),
      });
      this.scheduleState();
    });
    router.handle('group:remove', (_s, id, closeTabs) => {
      for (const tabId of this.model.removeGroup(str(id, 64), bool(closeTabs))) this.tabs.close(tabId);
      this.scheduleState();
    });

    router.handle('workspace:create', (_s, data) => {
      const ws = this.model.createWorkspace({
        name: data.name ? str(data.name, 60) : t('Workspace'),
        icon: data.icon ? str(data.icon, 40) : 'layers',
        color: data.color ? str(data.color, 32) : '#7c9cff',
        profileId: data.profileId && this.model.profiles.some((p) => p.id === data.profileId) ? data.profileId : 'default',
        themeId: data.themeId ? str(data.themeId, 64) : null,
        ...this.workspaceChoices(data),
      });
      this.scheduleState();
      return ws.id;
    });
    router.handle('workspace:update', (_s, id, patch) => {
      const clean: Parameters<BrowserModel['updateWorkspace']>[1] = {};
      if (patch.name !== undefined) clean.name = str(patch.name, 60);
      if (patch.icon !== undefined) clean.icon = str(patch.icon, 40);
      if (patch.color !== undefined) clean.color = str(patch.color, 32);
      if (patch.themeId !== undefined) clean.themeId = patch.themeId === null ? null : str(patch.themeId, 64);
      // The profile select in Settings sent this before, but it was dropped here, so the choice never stuck.
      if (patch.profileId !== undefined) clean.profileId = str(patch.profileId, 64);
      Object.assign(clean, this.workspaceChoices(patch));
      const wsId = str(id, 64);
      this.model.updateWorkspace(wsId, clean);
      // Open tabs follow the new profile, so one workspace never mixes two profiles' cookies.
      if (clean.profileId !== undefined) this.tabs.rebindWorkspace(wsId);
      this.scheduleState();
    });
    // Chats switch the connection of the workspace they run in, when it has its own (no other field).
    router.handle('workspace:setAi', (_s, id, patch) => {
      const wsId = str(id, 64);
      const ws = this.model.workspaces.find((w) => w.id === wsId);
      if (!ws) return;
      const choices = this.workspaceChoices({ aiProviderId: patch.aiProviderId, aiMode: patch.aiMode });
      this.model.updateWorkspace(wsId, { ...(choices.aiProviderId !== undefined ? { aiProviderId: choices.aiProviderId } : {}), ...(choices.aiMode !== undefined ? { aiMode: choices.aiMode } : {}) });
      this.scheduleState();
    });
    router.handle('workspace:remove', async (_s, id) => {
      const wsId = str(id, 64);
      if (this.model.workspaces.length <= 1) throw new Error(t('At least one workspace is required.'));
      const unsaved = await this.tabs.tabsWithUnsavedInput(this.model.tabsOf(wsId).map((x) => x.id));
      if (unsaved.length && !this.tabs.confirmDiscard(unsaved)) return;
      const closed = this.model.removeWorkspace(wsId);
      this.tabs.disposeRemoved(closed);
      this.activateWorkspace(this.model.activeWorkspaceId);
    });
    router.handle('spaces:list', (_s, query) => this.tabSets.list(str(query ?? '', 200)));
    router.handle('spaces:saveTabs', (_s, id) => this.saveTabSet(str(id, 64), false));
    router.handle('spaces:archive', (_s, id) => {
      const wsId = str(id, 64);
      if (this.model.workspaces.length <= 1) throw new Error(t('Add another workspace before archiving this one.'));
      const setId = this.saveTabSet(wsId, true);
      const closed = this.model.removeWorkspace(wsId);
      this.tabs.disposeRemoved(closed);
      this.activateWorkspace(this.model.activeWorkspaceId);
      return setId;
    });
    router.handle('spaces:restore', (_s, id) => this.restoreTabSet(str(id, 64)));
    router.handle('spaces:rename', (_s, id, name) => this.tabSets.rename(str(id, 64), str(name, 60)));
    router.handle('spaces:delete', (_s, id) => this.tabSets.delete(str(id, 64)));
    router.handle('spaces:export', () => this.exportSpaces());
    router.handle('spaces:exportToFile', async () => {
      const json = this.exportSpaces();
      const result = await dialog.showSaveDialog(this.window ?? undefined!, {
        title: t('Export spaces'),
        defaultPath: `aether-spaces-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, json, 'utf8');
      return true;
    });
    router.handle('spaces:import', (_s, json) => this.importSpaces(str(json, 5_000_000)));
    router.handle('workspace:activate', (_s, id) => this.activateWorkspace(str(id, 64)));
    router.handle('quick:open', (_s, id, how) => this.openQuick(str(id, 64), how === undefined || how === null ? null : oneOf(how, ['tab', 'newTab', 'split', 'workspace'] as const)));
    router.handle('workspace:reorder', (_s, ids) => {
      this.model.reorderWorkspaces(strArray(ids));
      this.scheduleState();
    });

    router.handle('profile:create', (_s, name, color) => {
      const profile = this.model.createProfile(str(name, 60), str(color, 32));
      this.scheduleState();
      return profile.id;
    });
    router.handle('profile:rename', (_s, id, name) => {
      const profile = this.model.profiles.find((p) => p.id === str(id, 64));
      if (profile) profile.name = str(name, 60);
      this.scheduleState();
    });
    router.handle('profile:remove', (_s, id) => {
      const profileId = str(id, 64);
      if (this.model.workspaces.some((w) => w.profileId === profileId)) throw new Error(t('This profile is still used by a workspace.'));
      this.model.removeProfile(profileId);
      this.scheduleState();
    });
    router.handle('profile:clearData', (_s, id, what) =>
      this.sessions.clearData(str(id, 64), strArray(what, 3).map((w) => oneOf(w, ['cookies', 'cache', 'storage'] as const))),
    );

    router.handle('split:create', (_s, tabIds, mode) => {
      const ids = strArray(tabIds, 4, 64);
      const split = this.model.createSplit(ids, oneOf(mode, ['horizontal', 'vertical', 'grid'] as const) as SplitMode);
      if (split) for (const id of split.tabIds) {
        const t = this.model.getTab(id);
        if (t) this.tabs.ensureView(t);
      }
      this.scheduleState();
      return split?.id ?? null;
    });
    router.handle('split:update', (_s, id, patch) => {
      this.model.updateSplit(str(id, 64), {
        ...(patch.mode !== undefined ? { mode: oneOf(patch.mode, ['horizontal', 'vertical', 'grid'] as const) } : {}),
        ...(patch.sizes !== undefined ? { sizes: (patch.sizes as unknown[]).slice(0, 4).map((s) => num(s, 0, 1)) } : {}),
        ...(patch.focusedTabId !== undefined ? { focusedTabId: tab(patch.focusedTabId) } : {}),
        ...(patch.tabIds !== undefined ? { tabIds: strArray(patch.tabIds, 4, 64) } : {}),
      });
      const split = this.model.splits.find((s) => s.id === id);
      if (split) for (const tid of split.tabIds) {
        const t = this.model.getTab(tid);
        if (t) this.tabs.ensureView(t);
      }
      if (patch.focusedTabId) this.tabs.webContentsOf(patch.focusedTabId)?.focus();
      this.scheduleState();
    });
    router.handle('split:remove', (_s, id) => {
      this.model.removeSplit(str(id, 64));
      this.scheduleState();
    });

    router.handle('views:layout', (_s, placements) => {
      if (!Array.isArray(placements) || placements.length > 8) throw new TypeError('Bad layout');
      this.tabs.layout(
        placements.map((p) => ({
          tabId: tab(p.tabId),
          radius: num(p.radius, 0, 64),
          bounds: { x: num(p.bounds.x, -10, 20_000), y: num(p.bounds.y, -10, 20_000), width: num(p.bounds.width, 0, 20_000), height: num(p.bounds.height, 0, 20_000) },
        })),
      );
      this.extensionPanel.raise();
      this.hud.raise();
    });
    router.handle('views:overlay', async (_s, open) => {
      // Opening awaits a screenshot; a close that arrives meanwhile must win, or the page stays hidden.
      const request = ++this.overlayRequest;
      let image: string | null = null;
      if (bool(open)) {
        const id = this.targetTab();
        const wc = id ? this.tabs.webContentsOf(id) : null;
        if (wc && this.model.visibleTabIds().length === 1) {
          const shot = await wc.capturePage().catch(() => null);
          if (shot && !shot.isEmpty()) image = shot.toDataURL();
        }
        if (request !== this.overlayRequest) return null;
      }
      this.tabs.setOverlay(open);
      this.extensionPanel.setCovered(open);
      this.hud.setCovered(open);
      if (!open) this.tabs.focusActive();
      return image;
    });

    router.handle('window:minimize', () => this.window?.minimize());
    router.handle('window:toggleMaximize', () => {
      if (!this.window) return;
      if (this.window.isMaximized()) this.window.unmaximize();
      else this.window.maximize();
    });
    router.handle('window:close', () => this.window?.close());
    router.handle('window:setFullScreen', (_s, value) => this.fullscreen.setWindowFullScreen(value === 'toggle' ? 'toggle' : bool(value)));
    router.handle('mode:menu', (_s, x, y) => {
      if (!this.window) return;
      const { t } = this.tr();
      const current = this.settings.get().browserModes.active;
      Menu.buildFromTemplate([
        ...BROWSER_MODES.map((mode) => ({
          label: t(BROWSER_MODE_INFO[mode].title),
          type: 'radio' as const,
          checked: mode === current,
          ...(mode === 'gaming' ? { accelerator: 'Ctrl+Shift+G', registerAccelerator: false } : {}),
          click: () => this.setBrowserMode(mode),
        })),
        { type: 'separator' as const },
        { label: t('Modes and Memory Manager…'), click: () => this.tabs.create({ url: 'aether://performance/' }) },
      ]).popup({ window: this.window, x: Math.round(num(x, 0, 20_000)), y: Math.round(num(y, 0, 20_000)) });
    });
    router.handle('window:showAppMenu', (_s, x, y) => {
      if (!this.window) return;
      buildAppMenu((id) => this.runCommand(id), this.tr()).popup({ window: this.window, x: Math.round(num(x, 0, 20_000)), y: Math.round(num(y, 0, 20_000)) });
    });
    router.handle('window:tabMenu', (_s, id) =>
      showTabMenu(this.menuDeps(), tab(id), {
        newGroup: (tabId) => {
          this.model.createGroup([tabId], t('New group'), GROUP_COLORS[this.model.groups.length % GROUP_COLORS.length] as string);
          this.scheduleState();
        },
        split: (tabId) => {
          const active = this.model.activeTab();
          if (!active || active.id === tabId) {
            this.broadcaster.toUi('command', { id: 'split.toggle' });
            return;
          }
          this.model.createSplit([active.id, tabId], 'horizontal');
          const t = this.model.getTab(tabId);
          if (t) this.tabs.ensureView(t);
          this.scheduleState();
        },
      }),
    );

    router.handle('shortcuts:recording', (sender, active) => {
      const recording = bool(active);
      const { contents } = sender;
      this.recordingTabId = recording ? this.tabIdOf(contents) : null;
      this.screenAssistant.suspend(recording);
      // A settings page that closes, crashes or goes elsewhere while recording must not leave the shortcut off.
      if (recording && !this.recorders.has(contents)) {
        this.recorders.add(contents);
        const ended = () => this.screenAssistant.suspend(false);
        contents.once('destroyed', ended);
        contents.on('render-process-gone', ended);
        contents.on('did-navigate', ended);
      }
    });
    router.handle('command:run', (_s, id) => {
      if (!COMMAND_IDS.includes(id as CommandId)) throw new Error('Unknown command');
      this.runCommand(id as CommandId);
    });
    router.handle('window:setChrome', (_s, visible, dark) => {
      if (this.window) applyTitleBarOverlay(this.window, bool(dark), bool(visible) && !this.window.isFullScreen());
    });

    router.handle('ui:setMode', (_s, mode, presetId) =>
      this.setMode(oneOf(mode, UI_MODES.map((m) => m.id)), presetId === undefined ? undefined : str(presetId, 64)),
    );
    router.handle('ui:reveal', (_s, revealed) => this.fullscreen.setRevealed(bool(revealed)));

    const pf = (sender: { kind: string; contents: WebContents }) => this.profileFor(sender);
    router.handle('omnibox:suggest', (s, text) => this.suggest(str(text, 2048), pf(s)));

    router.handle('history:query', (s, text, limit, offset, range) =>
      this.history.query(str(text, 500), num(limit, 1, 500), num(offset, 0, 1e7), pf(s), {
        from: range?.from == null ? null : num(range.from, 0),
        to: range?.to == null ? null : num(range.to, 0),
      }),
    );
    router.handle('history:recent', (s, limit) => this.history.recent(num(limit, 1, 200), pf(s)));
    router.handle('history:topSites', (s, limit) => this.history.topSites(num(limit, 1, 50), pf(s)));
    router.handle('history:delete', (s, id) => this.history.delete(num(id, 0), pf(s)));
    router.handle('history:clear', (s, since) => this.history.clear(since === null ? null : num(since, 0), pf(s)));

    router.handle('bookmarks:list', (s) => this.bookmarks.list(pf(s)));
    router.handle('bookmarks:add', (s, data) =>
      this.bookmarks.add(
        {
          parentId: data.parentId === null ? null : str(data.parentId, 64),
          title: str(data.title, 500),
          url: data.url === null ? null : str(data.url, 32_768),
          type: oneOf(data.type, ['folder', 'bookmark'] as const),
        },
        pf(s),
      ),
    );
    router.handle('bookmarks:update', (s, id, patch) =>
      this.bookmarks.update(
        str(id, 64),
        {
          ...(patch.title !== undefined ? { title: str(patch.title, 500) } : {}),
          ...(patch.url !== undefined ? { url: patch.url === null ? null : str(patch.url, 32_768) } : {}),
          ...(patch.tags !== undefined ? { tags: strArray(patch.tags, 50, 100) } : {}),
          ...(patch.favorite !== undefined ? { favorite: bool(patch.favorite) } : {}),
        },
        pf(s),
      ),
    );
    router.handle('bookmarks:tags', (s) => this.bookmarks.tags(pf(s)));
    router.handle('bookmarks:duplicates', (s) => this.bookmarks.duplicates(pf(s)));
    router.handle('bookmarks:removeDuplicates', (s) => this.bookmarks.removeDuplicates(pf(s)));
    router.handle('bookmarks:exportHtml', (s) => this.bookmarks.exportHtml(pf(s)));
    router.handle('bookmarks:exportToFile', async (s) => {
      const html = this.bookmarks.exportHtml(pf(s));
      const result = await dialog.showSaveDialog(this.window ?? undefined!, {
        title: t('Export bookmarks'),
        defaultPath: `aether-bookmarks-${new Date().toISOString().slice(0, 10)}.html`,
        filters: [{ name: 'HTML', extensions: ['html', 'htm'] }],
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, html, 'utf8');
      return true;
    });
    router.handle('bookmarks:importHtml', (s, html) => {
      const parsed = parseBookmarksHtml(str(html, BOOKMARK_IMPORT_LIMITS.bytes + 1));
      if (!parsed.items.length) return { added: 0, skipped: parsed.skipped, truncated: parsed.truncated, folderId: null };
      const result = this.bookmarks.importItems(parsed.items, t('Imported {date}', { date: localDate(this.tr().locale) }), pf(s));
      return { ...result, skipped: parsed.skipped, truncated: parsed.truncated };
    });
    router.handle('bookmarks:remove', (s, id) => this.bookmarks.remove(str(id, 64), pf(s)));
    router.handle('bookmarks:move', (s, id, parentId, position) =>
      this.bookmarks.move(str(id, 64), parentId === null ? null : str(parentId, 64), num(position, 0, 1e6), pf(s)),
    );
    router.handle('bookmarks:findByUrl', (s, url) => this.bookmarks.findByUrl(str(url, 32_768), pf(s)));
    router.handle('bookmarks:toggle', (s, url, title) => this.bookmarks.toggle(str(url, 32_768), str(title, 500), pf(s)));

    router.handle('downloads:list', () => this.downloads.list());
    router.handle('downloads:action', (_s, id, action) =>
      this.downloads.action(str(id, 64), oneOf(action, ['pause', 'resume', 'cancel', 'open', 'openAnyway', 'show', 'remove', 'retry'] as const)),
    );
    router.handle('downloads:clear', () => this.downloads.clearFinished());
    router.handle('downloads:openFolder', () => this.downloads.openFolder());

    router.handle('permissions:respond', (_s, id, decision, remember) =>
      this.permissions.respond(str(id, 64), oneOf(decision, ['allow', 'deny'] as const), bool(remember)),
    );
    router.handle('permissions:list', (s) => this.permissionStore.list(pf(s)));
    router.handle('permissions:set', (s, origin, permission, decision) =>
      this.permissionStore.set(str(origin, 2048), str(permission, 64), oneOf(decision, ['allow', 'deny', 'ask'] as const), pf(s)),
    );
    router.handle('permissions:clear', (s, origin) => this.permissionStore.clear(origin === null ? null : str(origin, 2048), pf(s)));

    router.handle('site:cookies', async (_s, profileId, url) => {
      const cookies = await this.sessions.get(str(profileId, 64)).cookies.get(url ? { url: str(url, 32_768) } : {});
      return cookies.slice(0, 2000).map((c) => ({
        name: c.name,
        domain: c.domain ?? '',
        path: c.path ?? '/',
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        expires: c.expirationDate ? Math.round(c.expirationDate * 1000) : null,
      }));
    });
    router.handle('site:clearCookies', async (_s, profileId, url) => {
      const ses = this.sessions.get(str(profileId, 64));
      if (!url) {
        await ses.clearStorageData({ storages: ['cookies'] });
        return;
      }
      const origin = new URL(str(url, 32_768)).origin;
      await ses.clearStorageData({ origin, storages: ['cookies', 'localstorage', 'indexdb', 'cachestorage', 'serviceworkers'] });
    });
    router.handle('site:clearCache', async (_s, profileId) => this.sessions.get(str(profileId, 64)).clearCache());

    // Another key is another account: consent for a picture of the screen does not carry over.
    router.handle('ai:setKey', (_s, id, key) => {
      this.ai.setKey(str(id, 64), str(key, 4096));
      this.screenAssistant.connectionChanged(str(id, 64));
    });
    router.handle('ai:hasKey', (_s, id) => this.ai.hasKey(str(id, 64)));
    router.handle('ai:removeKey', (_s, id) => {
      this.ai.removeKey(str(id, 64));
      this.screenAssistant.connectionChanged(str(id, 64));
    });
    router.handle('ai:listModels', (_s, id) => this.ai.listModels(str(id, 64)));
    router.handle('ai:chat', (sender, request) => {
      if (!Array.isArray(request.messages) || request.messages.length > 200) throw new TypeError('Bad request');
      const temperature = request.temperature === undefined || request.temperature === null ? null : num(request.temperature, 0, 2);
      // A mode's values are checked against the same limits as a connection's.
      // Only the values the request sets; the connection's own values stay for the rest.
      const params = request.params === undefined ? null : parseParamsPatch(request.params);
      if (request.params !== undefined && !params) throw new TypeError('Bad parameters');
      let images = 0;
      const messages = request.messages.map((m) => {
        const message: AiChatMessage = { role: oneOf(m.role, ['user', 'assistant', 'system'] as const), content: str(m.content, 400_000) };
        if (m.images !== undefined) {
          if (!Array.isArray(m.images) || m.images.length > MAX_IMAGES || !m.images.every(isAllowedImageDataUrl) || message.role !== 'user') throw new TypeError('Bad images');
          images += m.images.length;
          if (m.images.length) message.images = m.images;
        }
        return message;
      });
      if (images > MAX_IMAGES * 2) throw new TypeError('Too many images');
      this.ai.chat(
        {
          requestId: str(request.requestId, 64),
          providerId: str(request.providerId, 64),
          messages,
          ...(temperature !== null ? { temperature } : {}),
          ...(request.model ? { model: str(request.model, 200) } : {}),
          ...(params && Object.keys(params).length ? { params } : {}),
        },
        sender.contents,
      );
    });
    router.handle('ai:cancel', (sender, id) => this.ai.cancel(str(id, 64), sender.contents));
    // One chat across the HUD, the side panel and the AI page: the chat, its mode and the answer
    // being written move together; the answer goes on streaming without a new request.
    router.handle('ai:handoff', (sender, handoff) => {
      if (!handoff || !Array.isArray(handoff.messages) || handoff.messages.length > 1000) throw new TypeError('Bad chat');
      const target = oneOf(handoff.target, ['hud', 'sidebar', 'page'] as const);
      const clean = {
        target,
        chatId: handoff.chatId === null ? null : str(handoff.chatId, 64),
        mode: str(handoff.mode, 64),
        messages: handoff.messages.map((m) => cleanMessage(m, true)),
        streamingId: handoff.streamingId === null ? null : str(handoff.streamingId, 64),
      };
      this.ai.handoff(clean);
      if (target === 'hud') this.hud.request({ kind: 'handoff' });
      else if (target === 'sidebar') {
        this.broadcaster.toUi('ai:handoff', 'sidebar');
        if (sender.kind === 'hud') this.hud.hide();
      } else {
        const existing = this.model.tabsOf(this.model.activeWorkspaceId).find((t) => t.url.startsWith('aether://ai'));
        if (existing) {
          this.tabs.activate(existing.id);
          this.tabs.webContentsOf(existing.id)?.send('aether-event:ai:handoff', 'page');
        } else this.tabs.create({ url: 'aether://ai/?handoff=1' });
        if (sender.kind === 'hud') this.hud.hide();
      }
    });
    router.handle('ai:takeHandoff', (_s, target) => this.ai.takeHandoff(oneOf(target, ['hud', 'sidebar', 'page'] as const)));
    router.handle('ai:follow', (sender, id) => this.ai.follow(str(id, 64), sender.contents));

    router.handle('hud:toggle', (_s, focus) => this.hud.toggle(bool(focus)));
    router.handle('hud:hide', () => this.hud.hide());
    router.handle('hud:state', () => this.hud.state());
    router.handle('hud:update', (_s, patch) => {
      const parsed = hudSelfPatchSchema.safeParse(patch);
      if (!parsed.success) throw new TypeError('Bad HUD settings');
      this.settings.replaceSection('hud', { ...this.settings.get().hud, ...parsed.data });
    });
    router.handle('hud:drag', (_s, kind, phase, x, y) =>
      this.hud.dragTo(oneOf(kind, ['move', 'resize'] as const), oneOf(phase, HUD_DRAG_PHASES), num(x, -100_000, 100_000), num(y, -100_000, 100_000)),
    );
    router.handle('hud:fullscreen', (_s, on) => this.hud.setFullscreen(bool(on)));
    router.handle('hud:focusPage', () => {
      const tabId = this.targetTab();
      if (tabId) this.tabs.webContentsOf(tabId)?.focus();
    });
    router.handle('hud:context', async (_s, source) => {
      const which = oneOf(source, ['selection', 'page'] as const);
      const tabId = this.targetTab();
      const { t } = this.tr();
      if (!tabId) throw new Error(t('There is no page to read.'));
      const max = this.settings.get().ai.maxPageCharacters;
      const result = which === 'selection' ? await this.tools.selectionText(tabId, max) : await this.tools.pageText(tabId, max);
      return { source: which, title: result.title, url: result.url, text: result.text, truncated: result.truncated };
    });
    router.handle('hud:capture', async (_s, region) => {
      const tabId = this.targetTab();
      if (!tabId) return null;
      const r = region === null ? null : rect(region);
      if (!r) return this.tools.captureRegion(tabId, null);
      // The region is in HUD coordinates over the whole page area; the capture is of one tab.
      const area = this.tabs.pageArea();
      const page = this.tabs.boundsOf(tabId);
      if (!area || !page) return null;
      const x = Math.max(0, Math.round(r.x + area.x - page.x));
      const y = Math.max(0, Math.round(r.y + area.y - page.y));
      const width = Math.min(Math.round(r.width), page.width - x);
      const height = Math.min(Math.round(r.height), page.height - y);
      if (width < 8 || height < 8) return null;
      return this.tools.captureRegion(tabId, { x, y, width, height });
    });
    // One capture at a time even if a page asks again before the last one is back.
    let backdropInFlight: Promise<string | null> | null = null;
    router.handle('hud:backdrop', () => {
      if (backdropInFlight) return backdropInFlight;
      backdropInFlight = this.hudBackdrop().finally(() => (backdropInFlight = null));
      return backdropInFlight;
    });
    router.handle('hud:take', () => this.hud.take());
    router.handle('hud:export', async (_s, markdown, suggested) => {
      const text = str(markdown, 2_000_000);
      const name = `${str(suggested, 120).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 80) || 'aether-chat'}.md`;
      const { t } = this.tr();
      const result = await dialog.showSaveDialog(this.window ?? undefined!, { title: t('Export the conversation'), defaultPath: name, filters: [{ name: 'Markdown', extensions: ['md'] }] });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, text, 'utf8');
      return true;
    });
    router.handle('hud:interacted', () => this.hud.interacted());

    const assistant = this.screenAssistant;
    router.handle('screen:state', () => assistant.state());
    router.handle('screen:send', (_s, edit, address, picture) => {
      const parsed = parseEdit(edit);
      if (!parsed) throw new TypeError('Bad selection');
      void assistant.send(parsed, str(address, 2048), num(picture));
    });
    router.handle('screen:readText', () => assistant.readText());
    router.handle('screen:close', () => assistant.steps.close());
    router.handle('screen:setMode', (_s, mode) => void assistant.steps.setMode(oneOf(mode, SCREEN_MODES)));
    router.handle('screen:ask', (_s, question) => {
      const text = str(question, 4000);
      if (!assistant.steps.canAsk) return false;
      void assistant.steps.ask(text);
      return true;
    });
    router.handle('screen:retry', () => void assistant.steps.retry());
    router.handle('screen:stop', () => assistant.steps.stop());
    router.handle('screen:newPicture', (_s, displayId) => void assistant.newPicture(displayId === null ? null : num(displayId)));
    router.handle('screen:useModel', (_s, model) => void assistant.steps.useModel(str(model, 200)));
    router.handle('screen:picture', () => assistant.picture());
    router.handle('screen:savePicture', () => assistant.savePicture());
    router.handle('screen:drag', (_s, kind, phase, x, y) =>
      assistant.dragTo(oneOf(kind, ['move', 'resize'] as const), oneOf(phase, HUD_DRAG_PHASES), num(x, -100_000, 100_000), num(y, -100_000, 100_000)),
    );
    router.handle('screen:openSettings', (_s, section) => assistant.openSettings(oneOf(section, ['screen-ai', 'ai'] as const)));
    router.handle('screen:openLink', (_s, url) => {
      const address = str(url, 4096);
      if (!/^https?:\/\//i.test(address)) throw new Error('Only web addresses');
      this.background.showWindow();
      this.tabs.create({ url: address });
    });
    router.handle('screen:openAccess', () => assistant.openAccessSettings());
    router.handle('screen:restart', () => assistant.restart());
    router.handle('screen:info', () => assistant.info());
    router.handle('screen:setActive', (_s, active) => {
      assistant.setActive(bool(active));
      this.background.update();
      return assistant.info();
    });
    router.handle('screen:setKeep', (_s, keep) => {
      assistant.setKeep(bool(keep));
      return assistant.info();
    });
    router.handle('screen:clearSaved', async () => {
      await assistant.clearSaved();
      return assistant.info();
    });
    router.handle('screen:openSaved', () => assistant.openSavedFolder());

    router.handle('ai:history', () => this.ai.history());
    router.handle('ai:clearHistory', () => this.ai.clearHistory());
    router.handle('ai:system', () => this.ai.systemInfo());
    router.handle('ai:benchmarkRun', (sender, providerIds, categories) => {
      if (!Array.isArray(providerIds) || providerIds.length === 0 || providerIds.length > 6) throw new TypeError('Choose one to six connections');
      if (!Array.isArray(categories) || categories.length === 0) throw new TypeError('Choose at least one category');
      const ids = [...new Set(providerIds.map((id) => str(id, 64)))];
      const known = new Set(this.settings.get().ai.providers.map((p) => p.id));
      if (!ids.every((id) => known.has(id))) throw new TypeError('Unknown connection');
      const cats = [...new Set(categories.map((c) => oneOf(c, BENCHMARK_CATEGORIES.map((x) => x.id))))];
      const contents = sender.contents;
      return this.ai.runBenchmark(ids, cats, (run, done, total) => {
        if (!contents.isDestroyed()) contents.send('aether-event:ai:benchmark', { run, done, total });
      });
    });
    router.handle('ai:benchmarkCancel', () => this.ai.cancelBenchmark());
    router.handle('bench:run', (sender, options) => {
      const o = (options ?? {}) as unknown as Record<string, unknown>;
      const contents = sender.contents;
      return this.benchmark.start({ compareModes: bool(o['compareModes']), endurance: bool(o['endurance']) }, (run, step, done, total) => {
        if (!contents.isDestroyed()) contents.send('aether-event:bench:progress', { run, step, done, total });
      });
    });
    router.handle('bench:cancel', () => this.benchmark.cancel());
    router.handle('bench:list', () => this.benchmark.list());
    router.handle('bench:delete', (_s, id) => this.benchmark.delete(str(id, 64)));
    router.handle('code:openFolder', async () => {
      const result = await dialog.showOpenDialog(this.window ?? undefined!, { title: t('Open a project folder'), properties: ['openDirectory'] });
      const folder = result.filePaths[0];
      if (result.canceled || !folder) return null;
      return this.codeProjects.read(folder);
    });
    router.handle('code:save', (_s, projectId, path, content) => {
      const clean = str(path, 1024);
      if (clean.split('/').some((part) => part === '..' || part === '')) throw new TypeError('Bad path');
      return this.codeProjects.save(str(projectId, 64), clean, str(content, 2_000_000));
    });
    router.handle('code:export', async (_s, name, content) => {
      const result = await dialog.showSaveDialog(this.window ?? undefined!, { title: t('Export file'), defaultPath: str(name, 200).replace(/[\\/:*?"<>|]/g, '_') });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, str(content, 2_000_000), 'utf8');
      return true;
    });
    router.handle('code:close', (_s, projectId) => this.codeProjects.forget(str(projectId, 64)));
    router.handle('ai:benchmarkList', () => this.ai.benchmarks());
    router.handle('ai:benchmarkDelete', (_s, id) => this.ai.deleteBenchmark(str(id, 64)));
    const chatsChanged = () => this.broadcaster.toAll('chats:changed', true);
    router.handle('chats:list', (sender, query) => {
      const profile = this.profileFor(sender);
      return { chats: this.chats.list(profile, str(query ?? '', 200)), folders: this.chats.folders(profile) };
    });
    router.handle('chats:get', (sender, id) => this.chats.get(this.profileFor(sender), str(id, 64)));
    const cleanMessage = (m: ChatMessage, withImages = false): ChatMessage => ({
      id: str(m.id, 64),
      role: oneOf(m.role, ['user', 'assistant'] as const),
      content: str(m.content, 400_000),
      createdAt: num(m.createdAt, 0),
      ...(m.label ? { label: str(m.label, 300) } : {}),
      ...(m.context ? { context: oneOf(m.context, ['page', 'file'] as const) } : {}),
      ...(m.reasoning ? { reasoning: str(m.reasoning, 400_000) } : {}),
      ...(m.error ? { error: true } : {}),
      ...(m.note ? { note: str(m.note, 500) } : {}),
      ...(m.model ? { model: str(m.model, 200) } : {}),
      ...(m.stats && typeof m.stats === 'object' && JSON.stringify(m.stats).length < 2000 ? { stats: m.stats } : {}),
      ...(withImages && Array.isArray(m.images) && m.images.length && m.images.length <= MAX_IMAGES && m.images.every(isAllowedImageDataUrl) ? { images: m.images } : {}),
    });
    router.handle('chats:save', (sender, chat) => {
      if (!chat || !Array.isArray(chat.messages) || chat.messages.length > 1000) throw new TypeError('Bad chat');
      const messages: ChatMessage[] = chat.messages.map((m) => cleanMessage(m));
      const saved = this.chats.save(this.profileFor(sender), {
        id: str(chat.id, 64),
        mode: str(chat.mode, 64),
        messages,
        ...(chat.title ? { title: str(chat.title, 200) } : {}),
      });
      chatsChanged();
      return saved;
    });
    router.handle('chats:update', (sender, id, patch) => {
      const clean: { title?: string; pinned?: boolean; folderId?: string | null } = {};
      if (patch.title !== undefined) clean.title = str(patch.title, 200);
      if (patch.pinned !== undefined) clean.pinned = bool(patch.pinned);
      if (patch.folderId !== undefined) clean.folderId = patch.folderId === null ? null : str(patch.folderId, 64);
      if (this.chats.update(this.profileFor(sender), str(id, 64), clean)) chatsChanged();
    });
    router.handle('chats:delete', (sender, id) => {
      if (this.chats.remove(this.profileFor(sender), str(id, 64))) chatsChanged();
    });
    router.handle('chats:export', async (sender, id, format) => {
      const kind = oneOf(format, ['md', 'txt'] as const);
      const chat = this.chats.get(this.profileFor(sender), str(id, 64));
      if (!chat) return false;
      const options = {
        title: t('Export chat'),
        defaultPath: exportFileName(chat.title, kind),
        filters: [kind === 'md' ? { name: 'Markdown', extensions: ['md'] } : { name: t('Text'), extensions: ['txt'] }],
      };
      const result = this.window ? await dialog.showSaveDialog(this.window, options) : await dialog.showSaveDialog(options);
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, kind === 'md' ? chatToMarkdown(chat, this.tr()) : chatToText(chat, this.tr()), 'utf8');
      return true;
    });
    router.handle('chats:folderCreate', (sender, name) => {
      const id = this.chats.createFolder(this.profileFor(sender), str(name, 200));
      chatsChanged();
      return id;
    });
    router.handle('chats:folderRename', (sender, id, name) => {
      if (this.chats.renameFolder(this.profileFor(sender), str(id, 64), str(name, 200))) chatsChanged();
    });
    router.handle('chats:folderDelete', (sender, id) => {
      if (this.chats.removeFolder(this.profileFor(sender), str(id, 64))) chatsChanged();
    });
    router.handle('sync:status', () => this.sync.status());
    // The download folder is chosen in the system's own dialog, never typed by a page.
    router.handle('downloads:chooseFolder', async () => {
      const result = await dialog.showOpenDialog(this.window ?? undefined!, { title: t('Download folder'), properties: ['openDirectory', 'createDirectory'] });
      const folder = result.canceled ? null : (result.filePaths[0] ?? null);
      if (folder) this.settings.update({ downloads: { directory: folder } });
      return folder;
    });
    router.handle('sync:chooseFolder', async () => {
      const result = await dialog.showOpenDialog(this.window ?? undefined!, { title: t('Choose the sync folder'), properties: ['openDirectory', 'createDirectory'] });
      this.pickedSyncFolder = result.canceled ? null : (result.filePaths[0] ?? null);
      return this.pickedSyncFolder;
    });
    router.handle('sync:setup', (_s, passphrase, deviceName) => {
      const folder = this.pickedSyncFolder;
      if (!folder) throw new Error(t('Choose a folder.'));
      return this.syncAction(() => this.sync.setup(folder, str(passphrase, 1000), str(deviceName, 60))).then((r) => {
        this.scheduleState();
        return r;
      });
    });
    router.handle('sync:now', () =>
      this.syncAction(() => this.sync.syncNow()).then((r) => {
        this.scheduleState();
        return r;
      }),
    );
    router.handle('sync:setIncludeChats', (_s, include) => this.sync.setIncludeChats(bool(include)));
    router.handle('sync:disconnect', async () => {
      await this.sync.disconnect();
      this.pickedSyncFolder = null;
    });
    router.handle('sync:remoteTabs', () => this.sync.remoteTabs());
    router.handle('weather:search', async (_s, query) => {
      try {
        return await this.weather.search(str(query, 100), this.tr().locale === 'en' ? 'en' : this.tr().locale);
      } catch {
        throw new Error(t('Weather is not available right now. Check the connection and try again.'));
      }
    });
    router.handle('weather:get', async () => {
      const w = this.settings.get().dashboard.weather;
      if (!w.place) return null;
      try {
        return await this.weather.forecast(w.place, w.units);
      } catch {
        throw new Error(t('Weather is not available right now. Check the connection and try again.'));
      }
    });
    router.handle('page:ownTab', (sender) => (sender.kind === 'internal' ? this.tabIdOf(sender.contents) : null));
    router.handle('ai:pageContent', async (sender, id) => {
      const target = tab(id);
      // An internal page reads only tabs of its own profile (a work profile's mail stays there).
      if (sender.kind === 'internal') {
        const own = this.model.getTab(this.tabIdOf(sender.contents) ?? '');
        const other = this.model.getTab(target);
        if (!own || !other || own.profileId !== other.profileId) throw new Error(this.tr().t('That tab belongs to another profile.'));
      }
      const result = await this.tools.pageText(target, this.settings.get().ai.maxPageCharacters);
      return { title: result.title, url: result.url, text: result.text, truncated: result.truncated };
    });
    router.handle('ai:encryptionAvailable', () => this.ai.encryptionAvailable());
    router.handle('ai:check', (_s, id) => this.ai.check(str(id, 64)));
    router.handle('ai:status', (_s, id) => this.ai.status(str(id, 64)));
    // Each page watches its own connection; a page that closes stops only its own checks.
    const watching = new Set<number>();
    router.handle('ai:watch', (sender, id) => {
      const contents = sender.contents;
      const owner = `wc-${contents.id}`;
      if (!watching.has(contents.id)) {
        watching.add(contents.id);
        contents.once('destroyed', () => {
          watching.delete(contents.id);
          this.ai.watch(null, owner);
        });
      }
      this.ai.watch(id === null ? null : str(id, 64), owner);
    });
    router.handle('ai:detectLocal', () => this.ai.detectLocal());
    router.handle('ai:metrics', () => this.ai.metrics());

    router.handle('dev:pageInfo', (_s, id) => this.tools.pageInfo(tab(id)));
    router.handle('dev:a11y', (_s, id) => this.tools.a11y(tab(id)));
    router.handle('dev:insertCss', (_s, id, css) => this.tools.insertCss(tab(id), str(css, 500_000)));
    router.handle('dev:removeCss', (_s, id, key) => this.tools.removeCss(tab(id), str(key, 256)));
    router.handle('dev:emulate', (_s, id, config) => {
      this.tools.emulate(
        tab(id),
        config === null
          ? null
          : { width: num(config.width), height: num(config.height), scale: num(config.scale), mobile: bool(config.mobile), fit: config.fit === undefined ? false : bool(config.fit) },
      );
      this.scheduleState();
    });
    router.handle('dev:capture', (_s, id) => this.tools.capture(tab(id)));
    router.handle('dev:palette', (_s, id) => this.tools.palette(tab(id)));
    router.handle('dev:performance', (_s, id) => this.tools.performance(tab(id)));
    router.handle('dev:baseline', (_s, id) => this.tools.baseline(tab(id)));
    router.handle('dev:compare', (_s, id) => this.tools.compare(tab(id)));
    router.handle('dev:console', (_s, id) => this.tabs.consoleEntries(tab(id)));
    router.handle('dev:clearConsole', (_s, id) => this.tabs.clearConsole(tab(id)));
    router.handle('dev:multiView', (_s, id, sizes) => {
      const source = this.model.getTab(tab(id));
      if (!source || !Array.isArray(sizes)) return [];
      const list = sizes.slice(0, 3).map((x: { width: unknown; height: unknown; scale: unknown; mobile: unknown }) => ({ width: num(x.width), height: num(x.height), scale: num(x.scale), mobile: bool(x.mobile) }));
      if (!list.length) return [];
      // The first size goes to the page itself, the others to copies of it in the same profile.
      const created: string[] = [];
      let after = source.id;
      for (let i = 1; i < list.length; i++) {
        const copy = this.tabs.create({ url: source.url, activate: false, afterTabId: after, workspaceId: source.workspaceId });
        created.push(copy.id);
        after = copy.id;
      }
      this.model.createSplit([source.id, ...created], 'horizontal');
      for (const t of [source.id, ...created]) {
        const st = this.model.getTab(t);
        if (st) this.tabs.ensureView(st);
      }
      this.tabs.activate(source.id);
      [source.id, ...created].forEach((t, i) => this.tools.emulate(t, { ...list[i]!, fit: true }));
      this.scheduleState();
      return created;
    });
    router.handle('dev:pageText', async (_s, id) => {
      const result = await this.tools.pageText(tab(id), 2_000_000);
      return { contentType: result.contentType, text: result.text };
    });

    router.handle('tab:preview', async (_s, id) => {
      const tabId = tab(id);
      const t = this.model.getTab(tabId);
      if (!t || t.sleeping || t.crashed) return null;
      const cached = this.previews.get(tabId);
      if (cached && Date.now() - cached.at < 5_000) return `data:image/jpeg;base64,${cached.data}`;
      const fresh = await this.tools.thumbnail(tabId).catch(() => null);
      if (fresh) this.previews.set(tabId, { data: fresh, at: Date.now() });
      const data = fresh ?? cached?.data;
      return data ? `data:image/jpeg;base64,${data}` : null;
    });
    router.handle('tabs:searchText', async (_s, query) => {
      const q = str(query, 200).trim();
      if (q.length < 2) return [];
      // Only pages that are awake: waking sleeping tabs just to search them would load them all.
      const candidates = this.model.tabs.filter((t) => !t.sleeping && !t.crashed && /^https?:/.test(t.url) && this.tabs.views.has(t.id)).slice(0, TAB_TEXT_LIMITS.tabs);
      const results = await Promise.all(
        candidates.map(async (t) => {
          const text = await Promise.race([
            this.tools.searchableText(t.id, TAB_TEXT_LIMITS.chars).catch(() => ''),
            new Promise<string>((resolve) => setTimeout(() => resolve(''), 2_000)),
          ]);
          const hit = findInText(text, q);
          return hit ? { ...hit, tabId: t.id, title: t.title.slice(0, 300), url: t.url } : null;
        }),
      );
      return results.filter((r): r is NonNullable<typeof r> => r !== null).sort((a, b) => b.count - a.count);
    });
    router.handle('media:list', async () => {
      const candidates = this.model.tabs.filter((t) => t.mediaAt !== null && !t.sleeping && !t.crashed).sort((a, b) => (b.mediaAt ?? 0) - (a.mediaAt ?? 0));
      const list = await Promise.all(
        candidates.slice(0, 12).map(async (t) => {
          const info = await this.tools.mediaInfo(t.id).catch(() => null);
          return info ? { ...info, tabId: t.id, site: hostOf(t.url), title: (info.title || t.title).slice(0, 300) } : null;
        }),
      );
      return list.filter((m): m is NonNullable<typeof m> => m !== null);
    });
    router.handle('media:control', async (_s, id, action, value) => {
      const ok = await this.tools.mediaControl(tab(id), oneOf(action, ['play', 'pause', 'pip', 'seek', 'volume'] as const), value === undefined ? 0 : num(value, 0, 1e7));
      if (!ok && action === 'pip') throw new Error(t('This video does not allow picture-in-picture.'));
    });
    router.handle('reader:open', (_s, id) => this.openReader(tab(id)));
    router.handle('reader:get', (s, id) => this.reader.get(pf(s), str(id, 64)));
    router.handle('reader:setSaved', (s, id, saved) => this.reader.setSaved(pf(s), str(id, 64), bool(saved)));
    router.handle('reader:setNotes', (s, id, notes) => this.reader.setNotes(pf(s), str(id, 64), str(notes, 50_000)));
    router.handle('reader:list', (s) => this.reader.list(pf(s)));
    router.handle('reader:delete', (s, id) => this.reader.delete(pf(s), str(id, 64)));
    router.handle('reader:ask', (s, id, action) => {
      const article = this.reader.text(pf(s), str(id, 64));
      if (!article) throw new Error(t('This article is no longer open.'));
      const kind = oneOf(action, ['article-summarize', 'article-key-ideas', 'explain', 'translate-ru', 'translate-en', 'translate-uz', 'ask'] as const);
      this.broadcaster.toUi('context:action', {
        kind: 'ai',
        action: kind,
        text: article.text.slice(0, this.settings.get().ai.maxPageCharacters),
        tabId: this.tabIdOf(s.contents),
        label: t('Article “{title}” from {site}', { title: article.title.slice(0, 80), site: hostOf(article.url) }),
      });
    });

    router.handle('perf:metrics', () => this.performance.metrics());
    router.handle('perf:system', () => this.performance.systemLoad());
    router.handle('perf:keepAwake', (_s, id, keep) => this.tabs.setKeepAwake(tab(id), bool(keep)));
    router.handle('mode:set', (_s, mode) => this.setBrowserMode(oneOf(mode, BROWSER_MODES)));
    router.handle('mode:reset', (_s, mode) => {
      this.settings.replaceAll(resetBrowserMode(this.settings.get(), oneOf(mode, BROWSER_MODES)));
    });
    router.handle('ai:stopLocal', () => this.ai.cancelLocal());

    router.handle('shield:status', async () => {
      await this.shield.load();
      return this.shield.status();
    });
    router.handle('shield:tab', (sender, id) => {
      const tabId = sender.kind === 'internal' ? this.tabIdOf(sender.contents) : id === null ? this.targetTab() : tab(id);
      const t2 = tabId ? this.model.getTab(tabId) : undefined;
      return this.shield.tabInfo(tabId ? (this.tabs.webContentsOf(tabId)?.id ?? null) : null, t2?.url ?? '');
    });
    router.handle('shield:setSite', (_s, host, mode) => {
      const h = str(host, 253).toLowerCase();
      if (!/^[a-z0-9.-]+$/.test(h)) throw new Error('Not a host name');
      const value = oneOf(mode, ['default', 'off', 'trackers'] as const);
      const shield = this.settings.get().shield;
      const sites = { ...shield.sites };
      // A site setting replaces any for the same site or its subdomains.
      for (const key of Object.keys(sites)) if (key === h || key.endsWith(`.${h}`)) delete sites[key];
      if (value !== 'default') sites[h] = value;
      this.settings.replaceSection('shield', { ...shield, sites });
    });
    router.handle('shield:update', async () => {
      try {
        return await this.shield.updateLists();
      } catch (error) {
        throw new Error(t('The filter lists could not be updated: {error}', { error: error instanceof Error ? error.message : String(error) }), { cause: error });
      }
    });
    router.handle('shield:useBundled', () => this.shield.useBundled());
    router.handle('shield:resetTotals', () => this.shield.resetTotals());
    router.handle('perf:overview', () => this.performance.overview());
    router.handle('perf:sleepInactive', () => this.performance.sleepInactive());
    router.handle('perf:sleepTab', (_s, id) => this.tabs.sleep(tab(id)));
    router.handle('perf:closeUnresponsive', (_s, id) => {
      const tabId = tab(id);
      if (!this.tabs.unresponsiveIds().includes(tabId)) throw new Error(t('That page is responding; close it from its tab.'));
      this.tabs.forceClose(tabId);
    });
    router.handle('perf:reloadCrashed', (_s, id) => {
      const tabId = tab(id);
      if (!this.model.getTab(tabId)?.crashed) throw new Error(t('That page has not crashed.'));
      this.tabs.reload(tabId, false);
    });

    router.handle('ext:list', () => this.extensions.list());
    router.handle('ext:load', () => this.extensions.pickAndLoad(this.window));
    router.handle('ext:remove', (_s, idOrPath) => {
      const key = str(idOrPath, 4096);
      const info = this.extensions.list().find((x) => x.id === key || x.path === key);
      if (info?.id) this.extensionPanel.closeIfShowing(info.id);
      this.extensions.remove(key);
    });
    router.handle('ext:setEnabled', async (_s, path, enabled) => {
      const key = str(path, 4096);
      const id = this.extensions.list().find((x) => x.path === key)?.id;
      if (id && !bool(enabled)) this.extensionPanel.closeIfShowing(id);
      await this.extensions.setEnabled(key, bool(enabled));
    });
    router.handle('ext:setPinned', (_s, path, pinned) => this.extensions.setPinned(str(path, 4096), bool(pinned)));
    router.handle('ext:requestPage', (sender, id, page) => {
      // The browser UI opens popups from pinned buttons and shows the panel itself. The
      // Extensions page may only ask for an options page, and the panel is shown for it.
      const which = sender.kind === 'ui' ? oneOf(page, ['popup', 'options'] as const) : oneOf(page, ['options'] as const);
      this.extensionPanel.request(str(id, 64), which);
      if (sender.kind !== 'ui') this.broadcaster.toUi('ext:showPanel', true);
    });
    router.handle('ext:takePending', () => this.extensionPanel.takePending());
    const rect = (value: unknown) => {
      if (value === null) return null;
      const r = value as { x: unknown; y: unknown; width: unknown; height: unknown };
      if (!r || typeof r !== 'object') throw new TypeError('Expected a rectangle');
      return { x: num(r.x, -10, 20_000), y: num(r.y, -10, 20_000), width: num(r.width, 0, 20_000), height: num(r.height, 0, 20_000) };
    };
    router.handle('ext:panel', (_s, bounds) => this.extensionPanel.setBounds(rect(bounds)));
    router.handle('ext:openPage', (_s, id, page) => this.extensionPanel.openPage(str(id, 64), oneOf(page, ['popup', 'options'] as const)));
    router.handle('ext:pageBounds', (_s, bounds) => this.extensionPanel.setPageRect(rect(bounds)));
    router.handle('ext:closePage', () => this.extensionPanel.closePage());
    router.handle('ext:closePanel', () => this.extensionPanel.requestClose());

    router.handle('media:pickWallpaper', async () => {
      const options: Electron.OpenDialogOptions = {
        title: t('Choose a wallpaper'),
        properties: ['openFile'],
        filters: [{ name: t('Images and videos'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'mp4', 'webm'] }],
      };
      const result = this.window ? await dialog.showOpenDialog(this.window, options) : await dialog.showOpenDialog(options);
      const source = result.filePaths[0];
      if (result.canceled || !source) return null;
      const ext = extname(source).toLowerCase();
      const id = `${randomUUID()}${ext}`;
      await mkdir(wallpaperDir(), { recursive: true });
      await copyFile(source, join(wallpaperDir(), id));
      return { id, type: ext === '.mp4' || ext === '.webm' ? ('video' as const) : ('image' as const) };
    });
    router.handle('update:status', () => this.updates.current);
    router.handle('update:check', () => this.updates.check());
    router.handle('update:download', () => this.updates.download());
    router.handle('update:install', () => {
      // The installer closes the window itself; it must not be put away in the background then.
      this.background.leaving = this.updates.current.state === 'ready';
      this.updates.install();
    });
    router.handle('app:info', () => ({
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      userData: app.getPath('userData'),
      portable: portableState().portable,
      portableProblem: portableState().problem,
    }));
  }

  private exportAppearance(): string {
    const s = this.settings.get();
    // The modes remembered per site are a list of sites the user visited: they stay on this computer.
    const { perSite: _visited, ...fullscreen } = s.fullscreen;
    return JSON.stringify({ format: 'aether-appearance', version: 1, appearance: s.appearance, fullscreen }, null, 2);
  }

  private importAppearance(json: string): Settings {
    const { t } = this.tr();
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new Error(t('This file is not valid JSON.'));
    }
    const parsed = appearanceExportSchema.safeParse(raw);
    if (!parsed.success) throw new Error(t('This file is not an Aether appearance export.'));
    this.settings.replaceSection('appearance', parsed.data.appearance);
    if (parsed.data.fullscreen) {
      // A shared file never replaces this computer's per-site modes.
      const { perSite: _theirs, ...fullscreen } = parsed.data.fullscreen;
      this.settings.update({ fullscreen });
    }
    return this.settings.get();
  }

  // ---------------- shutdown ----------------

  /** Saves the session and, if the user asked for it, clears browsing data before quitting. */
  /**
   * Asks before quitting while files are still downloading, because they cannot continue after a
   * restart. Returns false when the user chose to stay.
   */
  /** Set once the user agreed to lose typed text (or there was none), for this close or quit. */
  private unsavedConfirmed = false;

  /**
   * Before the window closes or Aether quits: warns once about awake tabs whose pages hold text
   * the user typed and has not sent. True when nothing is lost or the user agreed.
   */
  async confirmCloseUnsaved(): Promise<boolean> {
    if (this.unsavedConfirmed) return true;
    const unsaved = await this.tabs.tabsWithUnsavedInput(this.model.tabs.filter((x) => !x.sleeping).map((x) => x.id));
    // Asked in front of the window the question is about, also when that is put away.
    if (unsaved.length) this.background.bringBack();
    const ok = !unsaved.length || this.tabs.confirmDiscard(unsaved);
    this.unsavedConfirmed = ok;
    if (!ok) this.background.leaving = false;
    return ok;
  }

  // ---------------- sync ----------------

  private createSync(): SyncManager {
    const PROFILE = DEFAULT_PROFILE.id;
    return new SyncManager({
      settings: () => this.settings.get(),
      replaceSettings: (next) => this.settings.replaceAll(next),
      bookmarks: () => this.bookmarks.list(PROFILE),
      addBookmarks: (items) => {
        let added = 0;
        for (const item of items) {
          let parent: string = item.root;
          for (const title of item.path) {
            const folder = this.bookmarks.list(PROFILE).find((b) => b.parentId === parent && b.type === 'folder' && b.title === title);
            parent = folder ? folder.id : this.bookmarks.add({ parentId: parent, title, url: null, type: 'folder' }, PROFILE);
          }
          const id = this.bookmarks.add({ parentId: parent, title: item.title, url: item.url, type: 'bookmark' }, PROFILE);
          if (item.tags.length || item.favorite) this.bookmarks.update(id, { tags: item.tags, favorite: item.favorite }, PROFILE);
          added++;
        }
        return added;
      },
      workspaces: () =>
        this.model.workspaces.map(
          (w): SyncWorkspace => ({ id: w.id, name: w.name, icon: w.icon, color: w.color, themeId: w.themeId, aiMode: w.aiMode ?? null, startPage: w.startPage ?? null, tabLayout: w.tabLayout ?? null, order: w.order }),
        ),
      applyWorkspaces: (plan) => {
        for (const w of plan.update) {
          const { id, order: _order, ...fields } = w;
          this.model.updateWorkspace(id, fields);
        }
        for (const w of plan.add) {
          const { order: _order, ...fields } = w;
          this.model.addSyncedWorkspace(fields);
        }
        this.scheduleState();
      },
      openTabs: () =>
        this.model.tabs
          .filter((x) => /^https?:\/\//i.test(x.url))
          .map((x) => ({ title: x.title.slice(0, 300), url: x.url.slice(0, 2048), workspace: this.model.workspaces.find((w) => w.id === x.workspaceId)?.name ?? '' })),
      chats: (limit) =>
        this.chats
          .list(PROFILE)
          .slice(0, limit)
          .map((c) => this.chats.get(PROFILE, c.id))
          .filter((c): c is NonNullable<typeof c> => c !== null),
      chatTimes: () => this.chats.list(PROFILE).map((c) => ({ id: c.id, updatedAt: c.updatedAt })),
      importChats: (chats) => chats.filter((c) => this.chats.importChat(PROFILE, c)).length,
      store: {
        get: <T,>(key: string) => this.db.getJson<T>(key),
        set: (key, value) => this.db.setJson(key, value),
        remove: (key) => void this.db.run('DELETE FROM kv WHERE key = ?', key),
      },
      protect: {
        available: () => safeStorage.isEncryptionAvailable(),
        encrypt: (text) => safeStorage.encryptString(text).toString('base64'),
        decrypt: (text) => safeStorage.decryptString(Buffer.from(text, 'base64')),
      },
      appVersion: app.getVersion(),
      platform: process.platform,
      now: () => Date.now(),
    });
  }

  /** Runs a sync action and shows its error in the user's language. */
  private async syncAction<T>(action: () => Promise<T>): Promise<T> {
    const { t } = this.tr();
    try {
      return await action();
    } catch (e) {
      throw new Error(t(e instanceof Error ? e.message : String(e)), { cause: e });
    }
  }

  /** Checks the per-workspace choices of a workspace:update. Absent fields stay undefined. */
  private workspaceChoices(patch: Partial<Workspace>): Partial<Workspace> {
    const { t } = this.tr();
    const out: Partial<Workspace> = {};
    const optional = (v: unknown, max: number) => (v === null || v === '' ? null : str(v, max));
    if (patch.aiProviderId !== undefined) {
      const id = optional(patch.aiProviderId, 64);
      if (id !== null && !this.settings.get().ai.providers.some((p) => p.id === id)) throw new Error(t('This AI connection does not exist any more.'));
      out.aiProviderId = id;
    }
    if (patch.aiMode !== undefined) out.aiMode = optional(patch.aiMode, 64);
    if (patch.startPage !== undefined) {
      const raw = optional(patch.startPage, 2048);
      if (raw === null) out.startPage = null;
      else {
        const url = this.tabs.resolveInput(raw);
        if (!isAllowedTabUrl(url)) throw new Error(t('This address cannot be a start page.'));
        out.startPage = url;
      }
    }
    if (patch.tabLayout !== undefined) out.tabLayout = patch.tabLayout === null ? null : oneOf(patch.tabLayout, TAB_LAYOUTS);
    return out;
  }

  /** The quit was cancelled after all: ask about typed text again next time. */
  resetCloseChecks(): void {
    this.unsavedConfirmed = false;
    this.background.leaving = false;
  }

  confirmQuitWithDownloads(): boolean {
    if (this.quitWithDownloadsConfirmed || !this.downloads.hasActiveDownloads()) return true;
    this.background.bringBack();
    const { t } = this.tr();
    const options: Electron.MessageBoxSyncOptions = {
      type: 'question',
      buttons: [t('Quit and cancel downloads'), t('Keep downloading')],
      defaultId: 1,
      cancelId: 1,
      message: t('Downloads are still running'),
      detail: t('They will stop and cannot continue after Aether starts again.'),
    };
    const choice = this.window ? dialog.showMessageBoxSync(this.window, options) : dialog.showMessageBoxSync(options);
    if (choice === 0) this.quitWithDownloadsConfirmed = true;
    return choice === 0;
  }

  async beforeQuit(): Promise<void> {
    this.shield.flush();
    if (this.quitting) return;
    this.quitting = true;
    this.saveSession();
    if (this.syncTimer) clearInterval(this.syncTimer);
    // The other computers see this computer's tabs as they were at quit (at most 3 seconds).
    if (this.sync?.status().configured) await Promise.race([this.sync.syncNow().catch(() => undefined), new Promise((r) => setTimeout(r, 3000))]);
    this.performance.stop();
    this.fullscreen.dispose();
    this.extensionPanel.destroy();
    this.hud.destroy();
    this.screenAssistant.destroy();
    this.background.destroy();
    if (this.settings.get().privacy.clearOnExit) {
      this.history.clear(null, null);
      await Promise.all(this.sessions.all().map((ses) => ses.clearStorageData().then(() => ses.clearCache()).catch(() => undefined)));
    }
  }

  dispose(): void {
    this.ai.dispose();
    this.db.close();
  }

  openExternal(url: string): void {
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
  }

}
