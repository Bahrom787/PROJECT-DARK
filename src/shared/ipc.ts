/**
 * The IPC contract. Every channel has a single typed signature shared by the main process
 * handlers and the renderer-side client. Preload scripts only forward channels listed here.
 */
import type { AiActionId } from './ai-actions';
import type { AiConnectionStatus, AiDetectedServer, AiErrorCode, AiMetrics, AiRequestStats, AiSystemInfo } from './ai';
import type { BenchmarkCategory, BenchmarkRun } from './ai-benchmark';
import type { BenchOptions, BenchProgress, BrowserBenchRun } from './browser-benchmark';
import type { CodeProject } from './code';
import type { WeatherPlace, WeatherReport } from './weather';
import type { SyncResult, SyncStatus } from './sync';
import type { Chat, ChatFolder, ChatMessage, ChatSave, ChatSummary } from './ai-chat';
import type { HudActionId, HudSettings } from './hud';
import type { PictureEdit, ReadLine, ScreenInfo, ScreenMode, ScreenState } from './screen-ai';
import type { CommandId } from './commands';
import type { UiMode } from './fullscreen';
import type { BrowserMode } from './browser-modes';
import type { ReaderArticle, ReaderArticleSummary } from './reader';
import type { BackupPartId, BackupPreview, BackupRestoreResult } from './backup';
import type { AiParams, Settings, SettingsPatch } from './settings';
import type { TabTextMatch } from './tab-search';
import type {
  A11yIssue,
  BookmarkNode,
  BrowserSnapshot,
  DownloadInfo,
  ExtensionInfo,
  ExtensionPage,
  HistoryEntry,
  PageInfo,
  PagePerformance,
  PaletteColor,
  VisualDiff,
  ConsoleEntry,
  MediaAction,
  TabSet,
  MediaInfo,
  PermissionDecision,
  PermissionPrompt,
  PermissionRecord,
  PerfOverview,
  ProcessMetric,
  Rect,
  SystemLoad,
  ShieldStatus,
  ShieldTabInfo,
  SplitMode,
  SplitLayout,
  SuggestionItem,
  TabGroup,
  TabId,
  UpdateStatus,
  ViewPlacement,
  Workspace,
  AppNotice,
} from './types';

export interface CreateTabOptions {
  url?: string;
  workspaceId?: string;
  activate?: boolean;
  /** Insert right after this tab. */
  afterTabId?: string;
  pinned?: boolean;
}

export interface AiChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** Pictures for models that accept images, as data: URLs (see shared/ai-images.ts). */
  images?: string[];
}

export interface AiChatRequest {
  requestId: string;
  providerId: string;
  messages: AiChatMessage[];
  /** The mode's temperature; overrides the connection's for this request. */
  temperature?: number | null;
  /** The mode's model on this connection; empty or missing uses the connection's model. */
  model?: string;
  /** The mode's sampling values; they replace the connection's for this request. */
  params?: Partial<AiParams>;
  /**
   * Set by the screen assistant (never by a page): the exact address this request may go to. It is
   * compared with the connection's right before sending, redirects are refused, and the
   * message with the picture is not left out of a long conversation.
   */
  onlyTo?: string;
}

export type AiStreamEvent = (
  /** Waiting for an earlier request to the same provider to finish. */
  | { requestId: string; type: 'queued'; position: number }
  /** Sent to the server. trimmed counts the oldest messages left out to fit the context. */
  | { requestId: string; type: 'started'; model: string; trimmed?: number }
  /** The server began to answer, so it has the request. Only for requests with `onlyTo`. */
  | { requestId: string; type: 'received' }
  | { requestId: string; type: 'delta'; text: string }
  | { requestId: string; type: 'reasoning'; text: string }
  | { requestId: string; type: 'done'; cancelled?: boolean; stats?: AiRequestStats }
  /** `neverSent`: the server was not reached, so nothing of the request left this computer. */
  | { requestId: string; type: 'error'; message: string; code?: AiErrorCode; neverSent?: boolean; stats?: AiRequestStats }
) & {
  /** Order of the event within its request, set by the main process (used when a chat moves). */
  seq?: number;
};

/** A chat moved from one AI surface to another: the HUD, the side panel or the AI page. */
export interface AiHandoff {
  target: 'hud' | 'sidebar' | 'page';
  chatId: string | null;
  mode: string;
  messages: ChatMessage[];
  /** The answer being written now; the target goes on showing it without a new request. */
  streamingId: string | null;
}

/** What a running answer holds so far, for the page that takes it over (ai:follow). */
export interface AiFollowResult {
  /** Events up to this number are included in text and reasoning. */
  seq: number;
  text: string;
  reasoning: string;
  model: string | null;
  /** Set when the answer already ended: its last event (done or error). */
  final?: AiStreamEvent;
}

export interface HudState {
  visible: boolean;
  fullscreen: boolean;
  /** Set once when the keyboard was moved into the HUD (its shortcut): the input takes focus. */
  focusInput?: boolean;
}

/** Selected text or page text the user asked the HUD to use, before it is prepared for the model. */
export interface HudPageContext {
  source: 'selection' | 'page';
  title: string;
  url: string;
  text: string;
  truncated: boolean;
}

/** Work handed to the HUD by the browser (a context menu item, a chat moved here). */
export type HudRequest = { kind: 'action'; action: HudActionId; text: string; tabId: TabId | null } | { kind: 'handoff' };

export interface ScreenshotResult {
  path: string;
  dataUrl: string;
}

/** A page context menu request for the assistant; `text` is the selection ('' for page actions). */
export type ContextAction = { kind: 'ai'; action: AiActionId; text: string; tabId: TabId | null; label?: string };

/** Request/response channels: name -> (args) => result. */
export interface InvokeMap {
  'state:get': () => BrowserSnapshot;
  'settings:get': () => Settings;
  'settings:update': (patch: SettingsPatch) => Settings;
  'settings:replaceSection': <K extends keyof Settings>(key: K, value: Settings[K]) => Settings;
  'settings:reset': (section?: keyof Settings) => Settings;
  'settings:exportAppearance': () => string;
  'settings:importAppearance': (json: string) => Settings;
  'settings:exportToFile': () => boolean;
  'settings:importFromFile': () => Settings | null;
  'settings:systemDark': () => boolean;
  /** Writes a local backup file of the chosen parts (asks where). False when cancelled. */
  'backup:export': (parts: BackupPartId[]) => boolean;
  /** Reads a backup file (asks which) and describes it without changing anything. Null when cancelled. */
  'backup:open': () => BackupPreview | null;
  /** Restores the chosen parts of the backup last opened with backup:open. */
  'backup:restore': (previewId: string, parts: BackupPartId[]) => BackupRestoreResult;
  /** When the settings copy made before the last restore was saved, if there is one. */
  'backup:undoInfo': () => { at: number } | null;
  /** Puts back the settings from before the last restore. */
  'backup:undo': () => boolean;

  'tab:create': (options: CreateTabOptions) => TabId;
  'tab:close': (tabId: TabId) => void;
  'tab:closeOthers': (tabId: TabId) => void;
  'tab:activate': (tabId: TabId) => void;
  'tab:navigate': (tabId: TabId | null, input: string) => void;
  'tab:back': (tabId: TabId) => void;
  'tab:forward': (tabId: TabId) => void;
  'tab:reload': (tabId: TabId, ignoreCache: boolean) => void;
  'tab:stop': (tabId: TabId) => void;
  'tab:duplicate': (tabId: TabId) => TabId | null;
  'tab:pin': (tabId: TabId, pinned: boolean) => void;
  'tab:mute': (tabId: TabId, muted: boolean) => void;
  'tab:move': (tabId: TabId, toIndex: number, workspaceId?: string) => void;
  'tab:reopenClosed': (at?: number) => TabId | null;
  'tabs:recentlyClosed': () => { title: string; url: string }[];
  'tab:setGroup': (tabId: TabId, groupId: string | null) => void;
  'tab:zoom': (tabId: TabId, action: 'in' | 'out' | 'reset' | number) => void;
  'tab:find': (tabId: TabId, text: string, options: { forward: boolean; findNext: boolean; matchCase: boolean }) => void;
  'tab:stopFind': (tabId: TabId) => void;
  'tab:sleep': (tabId: TabId) => boolean;
  'tab:devtools': (tabId: TabId) => void;
  'tab:print': (tabId: TabId) => void;
  'tab:screenshot': (tabId: TabId, fullPage: boolean) => ScreenshotResult | null;
  'tab:history': (tabId: TabId) => { entries: { url: string; title: string }[]; index: number };
  'tab:goToIndex': (tabId: TabId, index: number) => void;

  'group:create': (tabIds: TabId[], name: string, color: string) => string;
  'group:update': (groupId: string, patch: Partial<Omit<TabGroup, 'id' | 'workspaceId'>>) => void;
  'group:remove': (groupId: string, closeTabs: boolean) => void;

  'workspace:create': (data: Partial<Omit<Workspace, 'id' | 'order'>>) => string;
  'workspace:update': (id: string, patch: Partial<Omit<Workspace, 'id'>>) => void;
  /** Only the AI connection and mode of a workspace, for chats (the other fields need Settings). */
  'workspace:setAi': (id: string, patch: { aiProviderId?: string | null; aiMode?: string | null }) => void;
  'spaces:list': (query: string) => TabSet[];
  'spaces:saveTabs': (workspaceId: string) => string;
  'spaces:archive': (workspaceId: string) => string;
  'spaces:restore': (setId: string) => string;
  'spaces:rename': (setId: string, name: string) => void;
  'spaces:delete': (setId: string) => void;
  'spaces:export': () => string;
  'spaces:exportToFile': () => boolean;
  'spaces:import': (json: string) => number;
  'workspace:remove': (id: string) => void;
  'workspace:activate': (id: string) => void;
  'workspace:reorder': (ids: string[]) => void;

  'profile:create': (name: string, color: string) => string;
  'profile:rename': (id: string, name: string) => void;
  'profile:remove': (id: string) => void;
  'profile:clearData': (id: string, what: ('cookies' | 'cache' | 'storage')[]) => void;

  'split:create': (tabIds: TabId[], mode: SplitMode) => string | null;
  'split:update': (id: string, patch: Partial<Pick<SplitLayout, 'mode' | 'sizes' | 'focusedTabId' | 'tabIds'>>) => void;
  'split:remove': (id: string) => void;

  'views:layout': (placements: ViewPlacement[]) => void;
  'views:overlay': (open: boolean) => string | null;

  'window:minimize': () => void;
  'window:toggleMaximize': () => void;
  'window:close': () => void;
  'window:setFullScreen': (value: boolean | 'toggle') => void;
  'window:showAppMenu': (x: number, y: number) => void;
  /** Aether Shield's lists, rules and totals. */
  'shield:status': () => ShieldStatus;
  /** What Shield blocked on a tab (the sender's own tab for internal pages). */
  'shield:tab': (tabId: TabId | null) => ShieldTabInfo;
  /** Shield on a site: 'off' allows everything, 'trackers' blocks only trackers, 'default' as everywhere. */
  'shield:setSite': (host: string, mode: 'default' | 'off' | 'trackers') => void;
  /** Downloads the current EasyList and EasyPrivacy. */
  'shield:update': () => ShieldStatus;
  /** Goes back to the lists that came with Aether. */
  'shield:useBundled': () => ShieldStatus;
  'shield:resetTotals': () => void;
  /** Opens a site pinned in Quick Access (how: its own choice when left out). */
  'quick:open': (id: string, how?: 'tab' | 'newTab' | 'split' | 'workspace' | null) => void;
  /** Shows the browser mode menu at a point of the UI window. */
  'mode:menu': (x: number, y: number) => void;
  'window:tabMenu': (tabId: TabId) => void;
  /** Shows or hides the native window buttons and matches their colour to the theme. */
  'window:setChrome': (visible: boolean, dark: boolean) => void;
  /** Runs a browser command by id, the same way its keyboard shortcut would. */
  'command:run': (id: CommandId) => void;
  /** The settings page is recording a shortcut: pass its keys through instead of running commands. */
  'shortcuts:recording': (active: boolean) => void;

  'ui:setMode': (mode: UiMode, presetId?: string) => void;
  'ui:reveal': (revealed: boolean) => void;

  'omnibox:suggest': (text: string) => SuggestionItem[];

  'history:query': (text: string, limit: number, offset: number, range?: { from?: number | null; to?: number | null }) => HistoryEntry[];
  'history:recent': (limit: number) => HistoryEntry[];
  'history:topSites': (limit: number) => HistoryEntry[];
  'history:delete': (id: number) => void;
  'history:clear': (sinceMs: number | null) => void;

  'bookmarks:list': () => BookmarkNode[];
  'bookmarks:add': (data: { parentId: string | null; title: string; url: string | null; type: 'folder' | 'bookmark' }) => string;
  'bookmarks:update': (id: string, patch: { title?: string; url?: string | null; tags?: string[]; favorite?: boolean }) => void;
  'bookmarks:tags': () => { tag: string; count: number }[];
  'bookmarks:duplicates': () => BookmarkNode[][];
  'bookmarks:removeDuplicates': () => number;
  'bookmarks:importHtml': (html: string) => { added: number; skipped: number; truncated: boolean; folderId: string | null };
  'bookmarks:exportHtml': () => string;
  'bookmarks:exportToFile': () => boolean;
  'bookmarks:remove': (id: string) => void;
  'bookmarks:move': (id: string, parentId: string | null, position: number) => void;
  'bookmarks:findByUrl': (url: string) => BookmarkNode | null;
  'bookmarks:toggle': (url: string, title: string) => boolean;

  'downloads:list': () => DownloadInfo[];
  'downloads:action': (id: string, action: 'pause' | 'resume' | 'cancel' | 'open' | 'openAnyway' | 'show' | 'remove' | 'retry') => void;
  'downloads:clear': () => void;
  'downloads:openFolder': () => void;

  'permissions:respond': (promptId: string, decision: 'allow' | 'deny', remember: boolean) => void;
  'permissions:list': () => PermissionRecord[];
  'permissions:set': (origin: string, permission: string, decision: PermissionDecision) => void;
  'permissions:clear': (origin: string | null) => void;

  'site:cookies': (profileId: string, url: string | null) => { name: string; domain: string; path: string; secure: boolean; httpOnly: boolean; expires: number | null }[];
  'site:clearCookies': (profileId: string, url: string | null) => void;
  'site:clearCache': (profileId: string) => void;

  'ai:setKey': (providerId: string, key: string) => void;
  'ai:hasKey': (providerId: string) => boolean;
  'ai:removeKey': (providerId: string) => void;
  'ai:listModels': (providerId: string) => string[];
  'ai:chat': (request: AiChatRequest) => void;
  'ai:cancel': (requestId: string) => void;
  /** Keeps a chat (and the answer being written) for another AI surface to take over. */
  'ai:handoff': (handoff: AiHandoff) => void;
  /** The chat left for this surface, once. */
  'ai:takeHandoff': (target: AiHandoff['target']) => AiHandoff | null;
  /** Streams the rest of a running answer to the caller instead of the page that started it. */
  'ai:follow': (requestId: string) => AiFollowResult | null;
  /** Shows or hides the HUD; focus puts the keyboard in its input. */
  'hud:toggle': (focus: boolean) => void;
  'hud:hide': () => void;
  'hud:state': () => HudState;
  /** The HUD changes its own pin, effort, short answers, place or size. */
  'hud:update': (patch: Partial<Pick<HudSettings, 'pinned' | 'shortAnswers' | 'reasoningEffort' | 'offsetX' | 'offsetY' | 'width' | 'height' | 'size' | 'model'>>) => void;
  /** Moving or resizing by the HUD's own handles, in screen pixels. */
  /** Saves a conversation as a Markdown file where the user picks. Resolves to false if cancelled. */
  'hud:export': (markdown: string, suggestedName: string) => boolean;
  'hud:drag': (kind: 'move' | 'resize', phase: 'start' | 'move' | 'end' | 'cancel', screenX: number, screenY: number) => void;
  'hud:fullscreen': (on: boolean) => void;
  /** Gives the keyboard back to the page under the HUD. */
  'hud:focusPage': () => void;
  /** The user pressed the mouse in the HUD, so it may keep the keyboard. */
  'hud:interacted': () => void;
  /** The selected text or the text of the page under the HUD, read when the user asks. */
  'hud:context': (source: 'selection' | 'page') => HudPageContext;
  /** A picture of the page under the HUD (a region in page pixels, or what is visible). */
  'hud:capture': (region: Rect | null) => string | null;
  /** A blurred backdrop: a small picture of the page right under the HUD. */
  'hud:backdrop': () => string | null;
  'hud:take': () => HudRequest | null;
  /** What the screen assistant's window shows now, without the picture itself. */
  'screen:state': () => ScreenState;
  /** Send, pressed under the picture: what to leave out, and the address the window showed. */
  'screen:send': (edit: PictureEdit, address: string, picture: number) => void;
  /** Reads the text in the picture on this computer, to find what to hide and for screen readers. */
  'screen:readText': () => ReadLine[];
  'screen:close': () => void;
  'screen:setMode': (mode: ScreenMode) => void;
  /** A question about the same picture. */
  /** False when it cannot be asked now (another answer is being written); the window keeps the text. */
  'screen:ask': (question: string) => boolean;
  'screen:retry': () => void;
  'screen:stop': () => void;
  /** Takes one new picture, of the same choice of monitor or of the given one. */
  'screen:newPicture': (displayId: number | null) => void;
  /** One of the models offered because the current one cannot read pictures. */
  'screen:useModel': (model: string) => void;
  /** The picture: all of it before Send, what was sent after it. */
  'screen:picture': () => string | null;
  /** Saves the picture once, where the user picks. False when cancelled; fails when it could not be written. */
  'screen:savePicture': () => boolean;
  'screen:drag': (kind: 'move' | 'resize', phase: 'start' | 'move' | 'end' | 'cancel', screenX: number, screenY: number) => void;
  'screen:openSettings': (section: 'screen-ai' | 'ai') => void;
  /** Opens a web address from an answer in the browser window. */
  'screen:openLink': (url: string) => void;
  /** macOS: opens the page of System Settings where screen recording is allowed. */
  'screen:openAccess': () => void;
  /** Restarts Aether, which macOS needs before a new screen recording permission counts. */
  'screen:restart': () => void;
  /** For Settings: whether it is on, the shortcut as registered, the monitors and kept pictures. */
  'screen:info': () => ScreenInfo;
  /** Turns the assistant on or off; off until the user does this. */
  'screen:setActive': (active: boolean) => ScreenInfo;
  /** Keeping every picture on this computer; off unless the user turns it on here. */
  'screen:setKeep': (keep: boolean) => ScreenInfo;
  'screen:clearSaved': () => ScreenInfo;
  'screen:openSaved': () => void;
  /** Sync through a shared folder (Settings → Sync). */
  'sync:status': () => SyncStatus;
  /** Opens the folder dialog; only the folder picked here can be used by sync:setup. */
  'sync:chooseFolder': () => string | null;
  /** Lets the user pick the download folder in the system dialog; returns it, or null. */
  'downloads:chooseFolder': () => string | null;
  'sync:setup': (passphrase: string, deviceName: string) => SyncResult;
  'sync:now': () => SyncResult;
  'sync:setIncludeChats': (include: boolean) => void;
  'sync:disconnect': () => void;
  'sync:remoteTabs': () => { device: string; tabs: { title: string; url: string; workspace: string }[] }[];
  /** Places that match what the user typed, for the weather widget (Open-Meteo geocoding). */
  'weather:search': (query: string) => WeatherPlace[];
  /** Weather now at the widget's place, or null when no place is chosen. */
  'weather:get': () => WeatherReport | null;
  /** The tab that shows the asking internal page, or null outside a tab (for its workspace theme). */
  'page:ownTab': () => TabId | null;
  'ai:pageContent': (tabId: TabId) => { title: string; url: string; text: string; truncated: boolean };
  'ai:encryptionAvailable': () => boolean;
  'ai:check': (providerId: string) => AiConnectionStatus;
  'ai:status': (providerId: string) => AiConnectionStatus | null;
  'ai:watch': (providerId: string | null) => void;
  'ai:detectLocal': () => AiDetectedServer[];
  'ai:metrics': () => AiMetrics;
  /** Figures of earlier requests on this computer (no message text). */
  'ai:history': () => AiRequestStats[];
  'ai:clearHistory': () => void;
  'ai:system': () => AiSystemInfo;
  /** Starts the AI benchmark on these connections; progress arrives as 'ai:benchmark' events. */
  'ai:benchmarkRun': (providerIds: string[], categories: BenchmarkCategory[]) => string;
  'ai:benchmarkCancel': () => void;
  'ai:benchmarkList': () => BenchmarkRun[];
  'ai:benchmarkDelete': (id: string) => void;
  /** Starts the browser benchmark; progress arrives as 'bench:progress' events. */
  'bench:run': (options: BenchOptions) => string;
  'bench:cancel': () => void;
  'bench:list': () => BrowserBenchRun[];
  'bench:delete': (id: string) => void;
  /** AI Studio: reads a folder the user picks in the system dialog (text files only). */
  'code:openFolder': () => CodeProject | null;
  /** Writes one file back into a folder opened in this session; returns the old content. */
  'code:save': (projectId: string, path: string, content: string) => { previous: string | null };
  'code:export': (name: string, content: string) => boolean;
  'code:close': (projectId: string) => void;

  'chats:list': (query: string) => { chats: ChatSummary[]; folders: ChatFolder[] };
  'chats:get': (id: string) => Chat | null;
  'chats:save': (chat: ChatSave) => ChatSummary | null;
  'chats:update': (id: string, patch: { title?: string; pinned?: boolean; folderId?: string | null }) => void;
  'chats:delete': (id: string) => void;
  'chats:export': (id: string, format: 'md' | 'txt') => boolean;
  'chats:folderCreate': (name: string) => string;
  'chats:folderRename': (id: string, name: string) => void;
  'chats:folderDelete': (id: string) => void;

  'dev:pageInfo': (tabId: TabId) => PageInfo;
  'dev:a11y': (tabId: TabId) => A11yIssue[];
  'dev:insertCss': (tabId: TabId, css: string) => string;
  'dev:removeCss': (tabId: TabId, key: string) => void;
  'dev:emulate': (tabId: TabId, config: { width: number; height: number; scale: number; mobile: boolean; fit?: boolean } | null) => void;
  'dev:palette': (tabId: TabId) => PaletteColor[];
  'dev:performance': (tabId: TabId) => PagePerformance | null;
  'dev:baseline': (tabId: TabId) => { dataUrl: string; width: number; height: number } | null;
  'dev:compare': (tabId: TabId) => VisualDiff | null;
  'dev:console': (tabId: TabId) => ConsoleEntry[];
  'dev:clearConsole': (tabId: TabId) => void;
  /** Opens the page beside itself at several screen sizes in split view; returns the new tab ids. */
  'dev:multiView': (tabId: TabId, sizes: { name: string; width: number; height: number; scale: number; mobile: boolean }[]) => TabId[];
  'dev:capture': (tabId: TabId) => string | null;
  'dev:pageText': (tabId: TabId) => { contentType: string; text: string };

  /** Tabs with audio or video in this session, with what is playing. */
  'media:list': () => MediaInfo[];
  'tab:preview': (tabId: TabId) => string | null;
  'tabs:searchText': (query: string) => TabTextMatch[];
  /** Plays, pauses, seeks, sets volume or toggles picture-in-picture on the tab's main player. */
  'media:control': (tabId: TabId, action: MediaAction, value?: number) => void;

  /** Opens the tab's article in reader mode, or says why it cannot. */
  'reader:open': (tabId: TabId) => { ok: true; id: string } | { ok: false; reason: string };
  'reader:get': (id: string) => ReaderArticle | null;
  'reader:setSaved': (id: string, saved: boolean) => ReaderArticle;
  'reader:setNotes': (id: string, notes: string) => void;
  'reader:list': () => ReaderArticleSummary[];
  'reader:delete': (id: string) => void;
  /** Opens the assistant with the article attached and the action's prompt; nothing is sent. */
  'reader:ask': (id: string, action: AiActionId) => void;

  'perf:metrics': () => ProcessMetric[];
  /** The whole computer's memory and processor use (not only Aether's). */
  'perf:system': () => SystemLoad;
  /** Keeps a tab awake until it closes, or lets the Memory Manager put it to sleep again. */
  'perf:keepAwake': (tabId: TabId, keep: boolean) => void;
  /** Switches the browser mode (src/shared/browser-modes.ts). */
  'mode:set': (mode: BrowserMode) => void;
  /** Forgets a mode's own settings; the active mode loads its starting values again. */
  'mode:reset': (mode: BrowserMode) => void;
  /** Stops every AI answer being written by a server on this computer; returns how many. */
  'ai:stopLocal': () => number;
  'perf:overview': () => PerfOverview;
  /** Puts every tab that can sleep safely to sleep now; returns their ids. */
  'perf:sleepInactive': () => TabId[];
  'perf:sleepTab': (tabId: TabId) => boolean;
  /** Closes a tab whose page stopped responding (refused for other tabs). */
  'perf:closeUnresponsive': (tabId: TabId) => void;
  /** Reloads a tab whose page process crashed. */
  'perf:reloadCrashed': (tabId: TabId) => void;

  'ext:list': () => ExtensionInfo[];
  'ext:load': () => ExtensionInfo | null;
  'ext:remove': (idOrPath: string) => void;
  /** Turns a listed extension (by folder) off or back on. */
  'ext:setEnabled': (path: string, enabled: boolean) => void;
  /** Shows or hides a toolbar button for a listed extension (by folder). */
  'ext:setPinned': (path: string, pinned: boolean) => void;
  /** Opens the extensions panel on an extension's popup (from a pinned toolbar button). */
  'ext:requestPage': (id: string, page: ExtensionPage) => void;
  /** The page the panel was asked to open before it was ready, once. */
  'ext:takePending': () => { id: string; page: ExtensionPage } | null;
  /** Shows an extension's popup or options page inside the extensions panel. */
  'ext:openPage': (id: string, page: ExtensionPage) => void;
  /** Where the panel's page area is, in UI pixels; null hides the page (panel closed or covered). */
  'ext:pageBounds': (bounds: Rect | null) => void;
  'ext:closePage': () => void;
  /** Places the floating extensions panel over the page (UI pixels), or hides it with null. */
  'ext:panel': (bounds: Rect | null) => void;
  /** Asked by the panel itself (close button, Esc). */
  'ext:closePanel': () => void;

  'media:pickWallpaper': () => { id: string; type: 'image' | 'video' } | null;
  'app:info': () => { name: string; version: string; electron: string; chrome: string; node: string; platform: string; arch: string; userData: string; portable: boolean; portableProblem: 'not-writable' | null };
  'update:status': () => UpdateStatus;
  'update:check': () => UpdateStatus;
  'update:download': () => void;
  'update:install': () => void;
}

export type InvokeChannel = keyof InvokeMap;

/** Main -> renderer events. */
export interface EventMap {
  state: BrowserSnapshot;
  settings: Settings;
  command: { id: CommandId };
  'ui:revealed': boolean;
  'permission:prompt': PermissionPrompt;
  'permission:resolved': string;
  downloads: DownloadInfo[];
  'download:started': DownloadInfo;
  'ai:stream': AiStreamEvent;
  'ai:status': AiConnectionStatus;
  'ai:benchmark': { run: BenchmarkRun; done: number; total: number };
  'bench:progress': BenchProgress;
  /** Saved chats or folders changed (in any window or page). */
  'chats:changed': true;
  'context:action': ContextAction;
  'system:theme': boolean;
  notice: AppNotice;
  'devmode:color': { tabId: TabId };
  update: UpdateStatus;
  /** The extensions panel closed itself. */
  'ext:panelClosed': true;
  /** Sent to the extensions panel when the extension page inside it closed. */
  'ext:pageClosed': true;
  /** The panel should open this extension page (a pinned toolbar button was pressed). */
  'ext:open': { id: string; page: ExtensionPage };
  /** Sent to the browser UI: show the extensions panel (an extension's options page was asked for). */
  'ext:showPanel': true;
  /** Requests Shield blocked on each tab's current page. */
  'shield:counts': Record<TabId, number>;
  /** Sent to the HUD: work is waiting (hud:take). */
  'hud:request': true;
  'hud:state': HudState;
  'screen:state': ScreenState;
  /** Sent to the browser UI: a chat is waiting for the side panel (ai:takeHandoff). */
  'ai:handoff': AiHandoff['target'];
}

export type EventChannel = keyof EventMap;

/** Channels the privileged browser UI may call. */
export const UI_CHANNELS: readonly InvokeChannel[] = [
  'workspace:setAi',
  'page:ownTab',
  'state:get',
  'settings:get',
  'settings:update',
  'settings:replaceSection',
  'settings:reset',
  'settings:exportAppearance',
  'settings:importAppearance',
  'settings:exportToFile',
  'settings:importFromFile',
  'settings:systemDark',
  'tab:create',
  'tab:close',
  'tab:closeOthers',
  'tab:activate',
  'tab:navigate',
  'tab:back',
  'tab:forward',
  'tab:reload',
  'tab:stop',
  'tab:duplicate',
  'tab:pin',
  'tab:mute',
  'tab:move',
  'tab:reopenClosed',
  'tabs:recentlyClosed',
  'tab:setGroup',
  'tab:zoom',
  'tab:find',
  'tab:stopFind',
  'tab:sleep',
  'tab:devtools',
  'tab:print',
  'tab:screenshot',
  'tab:history',
  'tab:goToIndex',
  'group:create',
  'group:update',
  'group:remove',
  'workspace:create',
  'workspace:update',
  'workspace:remove',
  'workspace:activate',
  'workspace:reorder',
  'profile:create',
  'profile:rename',
  'profile:remove',
  'profile:clearData',
  'split:create',
  'split:update',
  'split:remove',
  'views:layout',
  'views:overlay',
  'window:minimize',
  'window:toggleMaximize',
  'window:close',
  'window:setFullScreen',
  'window:showAppMenu',
  'mode:menu',
  'quick:open',
  'shield:status',
  'shield:tab',
  'shield:setSite',
  'window:tabMenu',
  'window:setChrome',
  'command:run',
  'ui:setMode',
  'ui:reveal',
  'omnibox:suggest',
  'history:query',
  'history:recent',
  'history:topSites',
  'history:delete',
  'history:clear',
  'bookmarks:list',
  'bookmarks:add',
  'bookmarks:update',
  'bookmarks:remove',
  'bookmarks:move',
  'bookmarks:findByUrl',
  'bookmarks:toggle',
  'downloads:list',
  'downloads:action',
  'downloads:clear',
  'downloads:openFolder',
  'permissions:respond',
  'permissions:list',
  'permissions:set',
  'permissions:clear',
  'site:cookies',
  'site:clearCookies',
  'site:clearCache',
  'ai:setKey',
  'ai:hasKey',
  'ai:removeKey',
  'ai:listModels',
  'ai:chat',
  'ai:cancel',
  'ai:pageContent',
  'ai:encryptionAvailable',
  'ai:check',
  'ai:status',
  'ai:watch',
  'ai:detectLocal',
  'ai:metrics',
  'chats:list',
  'chats:get',
  'chats:save',
  'chats:update',
  'chats:delete',
  'chats:export',
  'chats:folderCreate',
  'chats:folderRename',
  'chats:folderDelete',
  'dev:pageInfo',
  'dev:a11y',
  'dev:insertCss',
  'dev:removeCss',
  'dev:emulate',
  'dev:capture',
  'dev:pageText',
  'dev:palette',
  'dev:performance',
  'dev:baseline',
  'dev:compare',
  'dev:console',
  'dev:clearConsole',
  'dev:multiView',
  'reader:open',
  'media:list',
  'tab:preview',
  'tabs:searchText',
  'media:control',
  'perf:metrics',
  'perf:system',
  'weather:get',
  'perf:keepAwake',
  'mode:set',
  'ai:stopLocal',
  'ext:list',
  'ext:load',
  'ext:remove',
  'ext:panel',
  'ext:requestPage',
  'media:pickWallpaper',
  'app:info',
  'ai:handoff',
  'ai:takeHandoff',
  'ai:follow',
  'hud:toggle',
  'hud:state',
];

/** Channels of the floating extensions panel (aether://extpanel in its own view). */
export const PANEL_CHANNELS: readonly InvokeChannel[] = [
  'state:get',
  'settings:get',
  'settings:systemDark',
  'ext:list',
  'ext:load',
  'ext:openPage',
  'ext:pageBounds',
  'ext:closePage',
  'ext:closePanel',
  'ext:takePending',
];

/**
 * Channels available to internal aether:// pages (new tab, settings, history...).
 * They cannot control windows or views and cannot read page contents of other tabs.
 */

export const INTERNAL_CHANNELS: readonly InvokeChannel[] = [
  'sync:status',
  'sync:chooseFolder',
  'downloads:chooseFolder',
  'sync:setup',
  'sync:now',
  'sync:setIncludeChats',
  'sync:disconnect',
  'sync:remoteTabs',
  'weather:search',
  'weather:get',
  'workspace:setAi',
  'page:ownTab',
  'state:get',
  'settings:get',
  'settings:update',
  'settings:replaceSection',
  'settings:reset',
  'settings:exportAppearance',
  'settings:importAppearance',
  'settings:exportToFile',
  'settings:importFromFile',
  'settings:systemDark',
  'backup:export',
  'backup:open',
  'backup:restore',
  'backup:undoInfo',
  'backup:undo',
  'tab:create',
  'tab:navigate',
  'tab:activate',
  'tab:reopenClosed',
  'tabs:recentlyClosed',
  'workspace:activate',
  'workspace:create',
  'workspace:update',
  'spaces:list',
  'spaces:saveTabs',
  'spaces:archive',
  'spaces:restore',
  'spaces:rename',
  'spaces:delete',
  'spaces:export',
  'spaces:exportToFile',
  'spaces:import',
  'workspace:remove',
  'profile:create',
  'profile:rename',
  'profile:remove',
  'profile:clearData',
  'ui:setMode',
  'shortcuts:recording',
  'omnibox:suggest',
  'history:query',
  'history:recent',
  'history:topSites',
  'history:delete',
  'history:clear',
  'bookmarks:list',
  'bookmarks:add',
  'bookmarks:update',
  'bookmarks:remove',
  'bookmarks:move',
  'bookmarks:tags',
  'bookmarks:duplicates',
  'bookmarks:removeDuplicates',
  'bookmarks:importHtml',
  'bookmarks:exportHtml',
  'bookmarks:exportToFile',
  'downloads:list',
  'downloads:action',
  'downloads:clear',
  'downloads:openFolder',
  'permissions:list',
  'permissions:set',
  'permissions:clear',
  'site:cookies',
  'site:clearCookies',
  'site:clearCache',
  'ai:setKey',
  'ai:hasKey',
  'ai:removeKey',
  'ai:listModels',
  'ai:encryptionAvailable',
  'ai:check',
  'ai:status',
  'ai:watch',
  'ai:detectLocal',
  'ai:metrics',
  'ai:history',
  'ai:clearHistory',
  'ai:system',
  'ai:benchmarkRun',
  'ai:benchmarkCancel',
  'ai:benchmarkList',
  'ai:benchmarkDelete',
  'bench:run',
  'bench:cancel',
  'bench:list',
  'bench:delete',
  'code:openFolder',
  'code:save',
  'code:export',
  'code:close',
  'ai:chat',
  'ai:cancel',
  'ai:handoff',
  'ai:takeHandoff',
  'ai:follow',
  'ai:pageContent',
  'chats:list',
  'chats:get',
  'chats:save',
  'chats:update',
  'chats:delete',
  'chats:export',
  'chats:folderCreate',
  'chats:folderRename',
  'chats:folderDelete',
  'reader:get',
  'reader:setSaved',
  'reader:setNotes',
  'reader:list',
  'reader:delete',
  'reader:ask',
  'perf:metrics',
  'perf:system',
  'perf:keepAwake',
  'mode:set',
  'mode:reset',
  'shield:status',
  'shield:setSite',
  'shield:update',
  'shield:useBundled',
  'shield:resetTotals',
  'perf:overview',
  'perf:sleepInactive',
  'perf:sleepTab',
  'perf:closeUnresponsive',
  'perf:reloadCrashed',
  'ext:list',
  'ext:load',
  'ext:remove',
  'ext:setEnabled',
  'ext:setPinned',
  'ext:requestPage',
  'media:pickWallpaper',
  'app:info',
  'update:status',
  'update:check',
  'update:download',
  'update:install',
  'screen:info',
  'screen:setActive',
  'screen:setKeep',
  'screen:clearSaved',
  'screen:openSaved',
  'screen:openAccess',
  'screen:restart',
];

export const UI_EVENTS: readonly EventChannel[] = [
  'state',
  'settings',
  'command',
  'ui:revealed',
  'permission:prompt',
  'permission:resolved',
  'downloads',
  'download:started',
  'ai:stream',
  'ai:status',
  'chats:changed',
  'context:action',
  'system:theme',
  'notice',
  'devmode:color',
  'ext:panelClosed',
  'ext:showPanel',
  'shield:counts',
  'hud:state',
  'ai:handoff',
];

export const INTERNAL_EVENTS: readonly EventChannel[] = ['state', 'settings', 'downloads', 'system:theme', 'update', 'ai:status', 'ai:stream', 'ai:benchmark', 'bench:progress', 'chats:changed', 'ai:handoff'];

/**
 * Internal-page channels that only some pages may call. Chats, page text and AI requests are
 * for the AI page; saved articles for the reader page; API keys are for the AI page and
 * Settings; history, cookies, permissions, profiles and downloads for their own pages. Other
 * internal pages get none. Channels not listed here (state, settings reads and writes, theme)
 * are shared by every internal page.
 */
export const PAGE_ONLY_CHANNELS: Partial<Record<InvokeChannel, readonly string[]>> = {
  'ai:chat': ['ai', 'math', 'code'],
  'ai:cancel': ['ai', 'math', 'code'],
  'code:openFolder': ['code'],
  'code:save': ['code'],
  'code:export': ['code'],
  'code:close': ['code'],
  'ai:pageContent': ['ai'],
  'ai:handoff': ['ai'],
  'ai:takeHandoff': ['ai'],
  'ai:follow': ['ai'],
  'chats:list': ['ai'],
  'chats:get': ['ai'],
  'chats:save': ['ai'],
  'chats:update': ['ai'],
  'chats:delete': ['ai'],
  'chats:export': ['ai'],
  'chats:folderCreate': ['ai'],
  'chats:folderRename': ['ai'],
  'chats:folderDelete': ['ai'],
  'tab:reopenClosed': ['newtab'],
  'tabs:recentlyClosed': ['newtab'],
  'workspace:activate': ['newtab', 'settings'],
  'perf:overview': ['performance'],
  'perf:sleepInactive': ['performance'],
  'perf:sleepTab': ['performance'],
  'perf:closeUnresponsive': ['performance'],
  'perf:reloadCrashed': ['performance'],
  'ext:setEnabled': ['extensions'],
  'ext:setPinned': ['extensions'],
  'ext:remove': ['extensions'],
  'ext:load': ['extensions'],
  'ext:requestPage': ['extensions'],
  'spaces:list': ['settings', 'newtab'],
  'spaces:saveTabs': ['settings'],
  'spaces:archive': ['settings'],
  'spaces:restore': ['settings', 'newtab'],
  'spaces:rename': ['settings'],
  'spaces:delete': ['settings'],
  'spaces:export': ['settings'],
  'spaces:exportToFile': ['settings'],
  'spaces:import': ['settings'],
  'bookmarks:duplicates': ['bookmarks'],
  'bookmarks:removeDuplicates': ['bookmarks'],
  'bookmarks:importHtml': ['bookmarks'],
  'bookmarks:exportHtml': ['bookmarks'],
  'bookmarks:exportToFile': ['bookmarks'],
  'reader:get': ['reader'],
  'reader:setSaved': ['reader'],
  'reader:setNotes': ['reader'],
  'reader:list': ['reader'],
  'reader:delete': ['reader'],
  'reader:ask': ['reader'],
  'ai:setKey': ['ai', 'settings'],
  'ai:removeKey': ['ai', 'settings'],
  'ai:hasKey': ['ai', 'settings'],
  'backup:export': ['settings'],
  'backup:open': ['settings'],
  'backup:restore': ['settings'],
  'backup:undoInfo': ['settings'],
  'backup:undo': ['settings'],
  // Everything below is limited to the pages that call it, so a page that went wrong cannot
  // reach data or switches it never needs (history, cookies, permissions, profiles, updates).
  'settings:reset': ['newtab', 'settings', 'studio'],
  'settings:exportAppearance': ['studio'],
  'settings:importAppearance': ['studio'],
  'settings:exportToFile': ['settings'],
  'settings:importFromFile': ['settings'],
  'tab:create': ['ai', 'bookmarks', 'history', 'newtab', 'reader', 'settings'],
  'tab:navigate': ['bookmarks', 'history', 'newtab', 'reader'],
  'workspace:create': ['settings'],
  'workspace:update': ['settings'],
  'workspace:setAi': ['ai', 'settings'],
  'weather:search': ['newtab'],
  'sync:status': ['settings'],
  'sync:chooseFolder': ['settings'],
  'downloads:chooseFolder': ['settings'],
  'sync:setup': ['settings'],
  'sync:now': ['settings'],
  'sync:setIncludeChats': ['settings'],
  'sync:disconnect': ['settings'],
  'sync:remoteTabs': ['settings'],

  'weather:get': ['newtab'],
  'workspace:remove': ['settings'],
  'profile:create': ['settings'],
  'profile:rename': ['settings'],
  'profile:remove': ['settings'],
  'profile:clearData': ['settings'],
  'ui:setMode': ['reader', 'settings'],
  'shortcuts:recording': ['settings'],
  'omnibox:suggest': ['newtab'],
  'history:query': ['history'],
  'history:recent': ['newtab'],
  'history:topSites': ['newtab'],
  'history:delete': ['history'],
  'history:clear': ['history'],
  'bookmarks:list': ['bookmarks', 'newtab'],
  'bookmarks:add': ['bookmarks', 'reader'],
  'bookmarks:update': ['bookmarks'],
  'bookmarks:remove': ['bookmarks'],
  'bookmarks:move': ['bookmarks'],
  'bookmarks:tags': ['bookmarks'],
  'downloads:list': ['downloads'],
  'downloads:action': ['downloads'],
  'downloads:clear': ['downloads'],
  'downloads:openFolder': ['downloads'],
  'permissions:list': ['settings'],
  'permissions:set': ['settings'],
  'permissions:clear': ['settings'],
  'site:cookies': ['settings'],
  'site:clearCookies': ['settings'],
  'site:clearCache': ['settings'],
  'ai:listModels': ['ai', 'settings'],
  'ai:encryptionAvailable': ['ai', 'settings'],
  'ai:check': ['ai', 'newtab', 'settings', 'performance'],
  'ai:status': ['ai', 'newtab', 'performance', 'settings'],
  'ai:watch': ['ai'],
  'ai:detectLocal': ['ai', 'settings'],
  'ai:metrics': ['ai', 'performance'],
  'ai:history': ['performance'],
  'ai:clearHistory': ['performance'],
  'ai:system': ['performance', 'settings'],
  'ai:benchmarkRun': ['performance'],
  'ai:benchmarkCancel': ['performance'],
  'ai:benchmarkList': ['performance'],
  'ai:benchmarkDelete': ['performance'],
  'bench:run': ['performance'],
  'bench:cancel': ['performance'],
  'bench:list': ['performance'],
  'bench:delete': ['performance'],
  'perf:metrics': ['newtab'],
  'perf:system': ['newtab', 'performance'],
  'perf:keepAwake': ['performance'],
  'mode:set': ['settings', 'performance', 'studio'],
  'mode:reset': ['settings', 'studio'],
  'shield:status': ['settings'],
  'shield:setSite': ['settings'],
  'shield:update': ['settings'],
  'shield:useBundled': ['settings'],
  'shield:resetTotals': ['settings'],
  'ext:list': ['extensions'],
  'media:pickWallpaper': ['newtab', 'studio'],
  'app:info': ['about'],
  'update:status': ['about'],
  'update:check': ['about'],
  'update:download': ['about'],
  'update:install': ['about'],
  'screen:info': ['settings'],
  'screen:setActive': ['settings'],
  'screen:setKeep': ['settings'],
  'screen:clearSaved': ['settings'],
  'screen:openSaved': ['settings'],
  'screen:openAccess': ['settings'],
  'screen:restart': ['settings'],
};

/** Events the extensions panel listens to. */
export const PANEL_EVENTS: readonly EventChannel[] = [...INTERNAL_EVENTS.filter((e) => e !== 'ai:stream' && e !== 'ai:benchmark' && e !== 'bench:progress' && e !== 'chats:changed' && e !== 'ai:handoff'), 'ext:pageClosed', 'ext:open'];

/**
 * Channels of the AI HUD (aether://hud in its own view over the page). It may ask for AI
 * answers, keep its chats, move itself and read the selection or the page under it when the
 * user asks; nothing else.
 */
export const HUD_CHANNELS: readonly InvokeChannel[] = [
  'state:get',
  'settings:get',
  'settings:systemDark',
  'ai:chat',
  'ai:cancel',
  'ai:status',
  'ai:watch',
  'ai:check',
  'ai:handoff',
  'ai:takeHandoff',
  'ai:follow',
  'chats:get',
  'chats:save',
  'settings:replaceSection',
  'workspace:setAi',
  'tab:create',
  'hud:hide',
  'hud:state',
  'hud:update',
  'hud:drag',
  'hud:fullscreen',
  'hud:focusPage',
  'hud:interacted',
  'hud:context',
  'hud:capture',
  'hud:backdrop',
  'hud:take',
  'hud:export',
];

export const HUD_EVENTS: readonly EventChannel[] = ['state', 'settings', 'system:theme', 'ai:status', 'ai:stream', 'chats:changed', 'hud:request', 'hud:state'];

/**
 * Channels of the AI Screen Assistant's window (aether://screen). It shows text a model wrote
 * about anything on the screen, so it can only steer its own steps: it cannot send requests or
 * pictures itself, change settings or connections, or read pages, chats or history. The address
 * it sends to is checked in the main process.
 */
export const SCREEN_CHANNELS: readonly InvokeChannel[] = [
  'settings:get',
  'settings:systemDark',
  'screen:state',
  'screen:send',
  'screen:readText',
  'screen:close',
  'screen:setMode',
  'screen:ask',
  'screen:retry',
  'screen:stop',
  'screen:newPicture',
  'screen:useModel',
  'screen:picture',
  'screen:savePicture',
  'screen:drag',
  'screen:openSettings',
  'screen:openLink',
  'screen:openAccess',
  'screen:restart',
];

export const SCREEN_EVENTS: readonly EventChannel[] = ['settings', 'system:theme', 'screen:state'];

export interface AetherBridge {
  invoke<C extends InvokeChannel>(channel: C, ...args: Parameters<InvokeMap[C]>): Promise<Awaited<ReturnType<InvokeMap[C]>>>;
  on<E extends EventChannel>(event: E, listener: (payload: EventMap[E]) => void): () => void;
  platform: string;
}
