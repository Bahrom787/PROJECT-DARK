/**
 * Shared domain types used by the main process, the preload bridges and the renderers.
 * Everything that crosses the IPC boundary is described here so both sides stay in sync.
 */

export type TabId = string;
export type WorkspaceId = string;
export type ProfileId = string;
export type GroupId = string;

export type SecurityState = 'secure' | 'insecure' | 'local' | 'internal' | 'file' | 'error';

export interface FindResult {
  activeMatchOrdinal: number;
  matches: number;
}

export interface TabState {
  id: TabId;
  workspaceId: WorkspaceId;
  profileId: ProfileId;
  url: string;
  title: string;
  favicon: string | null;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  pinned: boolean;
  groupId: GroupId | null;
  muted: boolean;
  audible: boolean;
  /** A video or audio element is playing, even without sound. Such tabs never sleep. */
  mediaPlaying: boolean;
  /** When this page last started playing audio or video; null after it navigates or sleeps. */
  mediaAt: number | null;
  /** The tab has no live renderer process: it was restored lazily or put to sleep. */
  sleeping: boolean;
  crashed: boolean;
  zoom: number;
  security: SecurityState;
  /** Last error shown for the main frame (certificate, DNS, ...), if any. */
  error: { code: number; description: string; url: string } | null;
  lastActiveAt: number;
  createdAt: number;
  find: FindResult | null;
  /** The page itself requested fullscreen (HTML5 Fullscreen API, e.g. a video player). */
  htmlFullscreen: boolean;
  /** Device emulation for responsive design mode. */
  emulation: Emulation | null;
  /** The user asked the Memory Manager to keep this tab awake (until it closes). */
  keepAwake?: boolean;
}

export interface Emulation {
  width: number;
  height: number;
  scale: number;
  mobile: boolean;
  /** Shrink the emulated screen to fit the tab's area instead of cutting it off. */
  fit?: boolean;
  /** How much it is shrunk now (1 = actual size). */
  zoom?: number;
}

export interface TabGroup {
  id: GroupId;
  workspaceId: WorkspaceId;
  name: string;
  color: string;
  collapsed: boolean;
}

export interface Workspace {
  id: WorkspaceId;
  name: string;
  icon: string;
  color: string;
  profileId: ProfileId;
  /** Optional theme override for this workspace. */
  themeId: string | null;
  order: number;
  /** The AI connection chats in this workspace start with; null uses the one chosen in Settings. */
  aiProviderId?: string | null;
  /** The AI mode new chats in this workspace start in; null uses the default mode. */
  aiMode?: string | null;
  /** What a new tab in this workspace opens; null opens the start page. */
  startPage?: string | null;
  /** Where the tabs are shown in this workspace; null follows Aether Studio. */
  tabLayout?: 'top' | 'bottom' | 'left' | 'right' | 'floating' | 'icons' | null;
}

/** A tab kept in a saved set: only its address, title and pin. */
export interface SavedTab {
  url: string;
  title: string;
  pinned: boolean;
}

/** The tabs of a workspace kept for later. Archived sets belonged to a workspace that was closed. */
export interface TabSet {
  id: string;
  profileId: ProfileId;
  name: string;
  icon: string;
  color: string;
  themeId: string | null;
  tabs: SavedTab[];
  archived: boolean;
  createdAt: number;
}

/** What "Export spaces" writes: workspace layouts and saved sets, with no cookies, history or keys. */
export interface SpacesExport {
  format: 'aether-spaces';
  version: 1;
  exportedAt: string;
  spaces: { name: string; icon: string; color: string; themeId: string | null; profileName: string; tabs: SavedTab[]; archived: boolean }[];
}

export interface Profile {
  id: ProfileId;
  name: string;
  color: string;
}

export type SplitMode = 'horizontal' | 'vertical' | 'grid';

export interface SplitLayout {
  id: string;
  workspaceId: WorkspaceId;
  mode: SplitMode;
  tabIds: TabId[];
  /** Relative sizes. horizontal/vertical: one entry per pane. grid: [colSplit, rowSplit]. */
  sizes: number[];
  /** Pane that currently receives keyboard focus and toolbar commands. */
  focusedTabId: TabId;
}

export interface WindowState {
  platform: 'darwin' | 'win32' | 'linux' | 'freebsd' | 'openbsd' | 'sunos' | 'aix' | 'android' | 'cygwin' | 'haiku' | 'netbsd' | 'web';
  isFullScreen: boolean;
  isMaximized: boolean;
  isFocused: boolean;
  /** Running on battery power (decides the effects quality under "auto"). */
  onBattery: boolean;
  /** WebGL has no graphics acceleration (blocked driver, virtual machine, acceleration turned off). */
  softwareGraphics: boolean;
  /** The system's preferred languages, most preferred first (BCP 47 tags). */
  systemLanguages: string[];
  /** Version info shown in About and the developer tools. */
  versions: { app: string; electron: string; chrome: string; node: string };
}

export interface BrowserSnapshot {
  tabs: TabState[];
  groups: TabGroup[];
  workspaces: Workspace[];
  profiles: Profile[];
  splits: SplitLayout[];
  activeWorkspaceId: WorkspaceId;
  /** Active tab of every workspace. */
  activeTabs: Record<WorkspaceId, TabId | null>;
  closedTabsCount: number;
  window: WindowState;
}

/** A rectangle in CSS pixels of the browser UI window. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewPlacement {
  tabId: TabId;
  bounds: Rect;
  radius: number;
}

export interface HistoryEntry {
  id: number;
  url: string;
  title: string;
  visitedAt: number;
  visitCount: number;
}

export interface BookmarkNode {
  id: string;
  parentId: string | null;
  type: 'folder' | 'bookmark';
  title: string;
  url: string | null;
  position: number;
  createdAt: number;
  /** Lower-case labels; a bookmark can have several. Folders have none. */
  tags: string[];
  /** Shown under Favorites on the bookmarks page and the start page. */
  favorite: boolean;
}

export type DownloadStatus = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted';

export interface DownloadInfo {
  id: string;
  url: string;
  filename: string;
  savePath: string;
  mimeType: string;
  totalBytes: number;
  receivedBytes: number;
  status: DownloadStatus;
  startedAt: number;
  speed: number;
  canResume: boolean;
  /** Set for files that can run programs (installers, scripts, apps). They open only after a second, explicit confirmation. */
  danger: 'executable' | null;
  /** The name the site gave, when Aether saved the file under another name because one already existed. */
  renamedFrom: string | null;
  /** True when the file came over plain http from another computer. */
  insecure: boolean;
}

export type PermissionKind =
  | 'media'
  | 'geolocation'
  | 'notifications'
  | 'midi'
  | 'clipboard-read'
  | 'display-capture'
  | 'fullscreen'
  | 'pointerLock'
  | 'openExternal'
  | 'idle-detection'
  | 'other';

export type PermissionDecision = 'allow' | 'deny' | 'ask';

export interface PermissionRecord {
  origin: string;
  permission: string;
  decision: PermissionDecision;
  updatedAt: number;
}

export interface PermissionPrompt {
  id: string;
  tabId: TabId | null;
  origin: string;
  permission: string;
  /** For media requests: which devices the page asked for. */
  mediaTypes: string[];
}

export interface SuggestionItem {
  kind: 'history' | 'bookmark' | 'search' | 'url' | 'tab';
  title: string;
  url: string;
  tabId?: TabId;
}

export interface ProcessMetric {
  pid: number;
  type: string;
  cpu: number;
  memoryKb: number;
  tabId: TabId | null;
  title: string;
}

/** What the Performance page shows besides the process list. */
export interface PerfOverview {
  processes: ProcessMetric[];
  /** From the start of the main process until the browser UI finished loading. */
  startupMs: number | null;
  uptimeSeconds: number;
  /** Tabs whose page stopped responding. */
  unresponsive: TabId[];
  /** Tabs whose page process crashed. */
  crashed: TabId[];
  background: { playing: number; downloads: number };
  /** Minutes before an unused tab sleeps (0: never). */
  sleepAfterMinutes: number;
  /** The most background tabs the Memory Manager keeps awake (0: no limit). */
  maxLiveTabs?: number;
  /** Diagnostics: per-tab state kept for tabs that no longer exist (should stay 0). */
  leakedTabState: number;
}

/** The whole computer's memory (kilobytes) and processor use since the previous reading. */
export interface SystemLoad {
  totalKb: number;
  freeKb: number;
  /** null for the first reading, which has nothing to compare with. */
  cpuPercent: number | null;
}

/** One request Aether Shield cancelled. */
export interface ShieldBlocked {
  host: string;
  /** The list domain that matched (the request went to it or one of its subdomains). */
  domain: string;
  category: 'ads' | 'trackers';
  /** Chromium's resource type: script, image, xhr, subFrame... */
  type: string;
  at: number;
}

export interface ShieldTabInfo {
  /** The page's host, empty for pages Shield never acts on (Aether's own, files). */
  host: string;
  siteMode: 'off' | 'trackers' | 'default';
  ads: number;
  trackers: number;
  recent: ShieldBlocked[];
}

export interface ShieldStatus {
  enabled: boolean;
  /** The rules are loaded (they load in the background at start). */
  ready: boolean;
  rules: number;
  source: 'bundled' | 'downloaded';
  updatedAt: number | null;
  versions: { ads: string | null; trackers: string | null };
  /** Rules in the lists that Aether does not apply (not whole domains). */
  skipped: number;
  totals: { ads: number; trackers: number; since: number };
  /** Line numbers of the user's own rules that were not understood. */
  customInvalidLines: number[];
}

export interface CertificateSummary {
  subject: string;
  issuer: string;
  validFrom: number;
  validTo: number;
  fingerprint: string;
}

export interface PageInfo {
  url: string;
  title: string;
  security: SecurityState;
  certificate: CertificateSummary | null;
  cookies: number;
  zoom: number;
  timing: Record<string, number> | null;
  meta: PageMeta;
}

export interface PageMeta {
  description: string | null;
  generator: string | null;
  lang: string | null;
  viewport: string | null;
  robots: string | null;
  themeColor: string | null;
  author: string | null;
  keywords: string | null;
  canonical: string | null;
  manifest: string | null;
  icons: string[];
  /** Open Graph, article and Twitter card tags. */
  social: { key: string; value: string }[];
}

export interface PaletteColor {
  color: string;
  count: number;
  uses: ('text' | 'background' | 'border')[];
}

export interface PagePerformance {
  lcp: number | null;
  cls: number;
  fcp: number | null;
  domNodes: number;
  heapUsed: number | null;
  resources: Record<string, { count: number; bytes: number; slowest: number }>;
}

export interface VisualDiff {
  changedPixels: number;
  changedRatio: number;
  sizeChanged: boolean;
  width: number;
  height: number;
  diffDataUrl: string;
  currentDataUrl: string;
}

export interface ConsoleEntry {
  level: 'error' | 'warning';
  message: string;
  source: string;
  line: number;
  at: number;
}

export interface A11yIssue {
  rule: string;
  severity: 'error' | 'warning';
  message: string;
  selector: string;
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  path: string;
  manifestVersion: number;
  description: string;
  /** Page the extension shows from its toolbar button (action / browser_action popup). */
  popup: string | null;
  /** The extension's options page. */
  options: string | null;
  /** Icon as a data: URL, or null when the manifest has none we can read. */
  icon: string | null;
  author: string;
  enabled: boolean;
  /** Shown as a button in the toolbar that opens its popup. */
  pinned: boolean;
  permissions: string[];
  hostPermissions: string[];
  /** What will not work in Aether, from the manifest. */
  issues: string[];
  /** Why the extension did not load, when it did not. */
  error: string | null;
}

/** Which page of an extension the extensions panel shows. */
export type ExtensionPage = 'popup' | 'options';

export interface AppNotice {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  message: string;
  /** A button on the notice; it runs only when the user presses it. */
  action?: { id: 'stop-local-ai'; label: string };
}

/** Where a check for a new version of Aether stands. */
export interface UpdateStatus {
  state: 'idle' | 'unsupported' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

/** What the media center shows for one tab. Read from the page's own media element and Media Session. */
export interface MediaInfo {
  tabId: string;
  title: string;
  artist: string | null;
  album: string | null;
  /** https image from the page's Media Session, if any. */
  artwork: string | null;
  site: string;
  playing: boolean;
  hasVideo: boolean;
  /** Element volume 0..1 (the page's own player may show a different control). */
  volume: number;
  currentTime: number;
  duration: number | null;
  /** The page allows picture-in-picture for this video. */
  canPip: boolean;
  inPip: boolean;
  /** The page's Media Session state: playing, paused or none. */
  sessionState: string;
}

export type MediaAction = 'play' | 'pause' | 'pip' | 'seek' | 'volume';
