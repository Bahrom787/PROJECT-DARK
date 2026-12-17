/**
 * Local backup of the browser setup: one JSON file the user saves on their own computer and
 * can restore later or on another computer. It is not sync: nothing is uploaded, and changes
 * made after the file was written are not carried over.
 *
 * What the file holds (each part is optional, the user picks them):
 *   settings       interface settings: language, appearance values, interface modes and presets,
 *                  layout, search, start-up, performance, privacy switches, new tab page,
 *                  reader, assistant options (not connections or modes)
 *   themes         custom themes and themes saved in Aether Studio
 *   shortcuts      keyboard shortcuts the user changed
 *   aiModes        assistant modes the user wrote, and the default mode
 *   aiConnections  assistant connection profiles: name, kind, address, model, parameters.
 *                  Never a key: only whether one was stored, so the restore can ask for it again
 *   workspaces     open workspaces and saved sets: names, icons, colours, tab addresses
 *   bookmarks      the bookmarks of the profile
 *
 * Never in the file: API keys and tokens (they stay in the system keychain and are not read),
 * history, cookies, site data, passwords, downloads, page contents, chats, local folder paths
 * (download folder, extension folders) and the per-site interface modes (a list of visited sites).
 *
 * Restore rules (nothing the user has is deleted):
 *   themes, modes, connections  merged by id: new ones are added, ones with the same id are
 *                               updated, ones that exist only on this computer are kept
 *   workspaces                  added as saved sets, like importing a spaces file
 *   bookmarks                   added into a new folder ("Restored {date}")
 *   settings, shortcuts         replace the current values; the browser keeps a copy of the
 *                               settings from before the restore, so it can be undone
 *
 * As a second line of defence, any field whose name looks like a secret (key, token, password,
 * cookie, authorization...) is removed everywhere in the file, both when writing and reading.
 */
import { z } from 'zod';
import { BUILT_IN_MODES } from './ai-modes';
import type { ImportedBookmark } from './bookmark-html';
import { COMMAND_IDS } from './commands';
import { msg } from './i18n';
import { deepMerge, settingsSchema, themeSchema, defaultSettings, type Settings } from './settings';
import { cleanSpaces, type ImportedSpace } from './spaces';
import { BUILT_IN_THEMES } from './themes';
import type { BookmarkNode } from './types';

export const BACKUP_FORMAT = 'aether-backup';
export const BACKUP_VERSION = 1;

export const BACKUP_PARTS = ['settings', 'themes', 'shortcuts', 'aiModes', 'aiConnections', 'workspaces', 'bookmarks'] as const;
export type BackupPartId = (typeof BACKUP_PARTS)[number];

/** Parts that live in the settings document; restoring any of them can be undone. */
export const SETTINGS_PARTS: readonly BackupPartId[] = ['settings', 'themes', 'shortcuts', 'aiModes', 'aiConnections'];

export const BACKUP_LIMITS = {
  /** Largest file that is read. */
  bytes: 25 * 1024 * 1024,
  /** Deepest nesting of the JSON (bookmark folders are the deepest part). */
  depth: 80,
  bookmarks: 50_000,
  bookmarkDepth: 30,
} as const;

// ---------------- secrets ----------------

/** Field names that look like secrets but are ordinary settings (checked against the schema in tests). */
const ALLOWED_FIELD_NAMES = new Set(['maxTokens', 'firstTokenSec', 'hadKey', 'keybindings', 'hotkey']);
const SECRET_WORDS = new Set(['key', 'keys', 'auth', 'bearer', 'pwd', 'pass', 'otp', 'sid', 'jwt']);
const SECRET_ENDINGS = /(apikey|accesskey|privatekey|secretkey|signingkey|token|secret|password|passwd|passphrase|cookie|authorization|credential|sessionid)s?$/;

/** Splits "apiKey", "api_key", "API-KEY" or "x.api.key" into lower-case words. */
function words(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

/** True when a field with this name could hold a key, token, password, cookie or similar. */
export function isSecretFieldName(name: string): boolean {
  if (ALLOWED_FIELD_NAMES.has(name)) return false;
  const list = words(name);
  if (list.some((w) => SECRET_WORDS.has(w) || SECRET_ENDINGS.test(w))) return true;
  // "x-api-key" and "api key" read as one secret too.
  return SECRET_ENDINGS.test(list.join(''));
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * A copy of the value without fields whose names look secret (at any depth), and without keys
 * that could change an object's prototype. Returns how many fields were removed.
 */
export function stripSecretFields<T>(value: T): { value: T; removed: number } {
  let removed = 0;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v === null || typeof v !== 'object') return v;
    const out: Record<string, unknown> = {};
    for (const [k, child] of Object.entries(v as Record<string, unknown>)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (isSecretFieldName(k)) {
        removed++;
        continue;
      }
      out[k] = walk(child);
    }
    return out;
  };
  return { value: walk(value) as T, removed };
}

/** Removes a user name, password and secret-looking query parameters from a server address. */
export function sanitizeServerUrl(address: string): string {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return address;
  }
  let changed = false;
  if (url.username || url.password) {
    url.username = '';
    url.password = '';
    changed = true;
  }
  for (const name of [...url.searchParams.keys()]) {
    if (isSecretFieldName(name)) {
      url.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? url.href : address;
}

/** Nesting depth of a parsed JSON value, counted without recursion. Stops past the limit. */
function jsonDepth(value: unknown, limit: number): number {
  let max = 0;
  const stack: [unknown, number][] = [[value, 1]];
  while (stack.length) {
    const [v, d] = stack.pop() as [unknown, number];
    if (v === null || typeof v !== 'object') continue;
    if (d > max) max = d;
    if (max > limit) return max;
    for (const child of Object.values(v as Record<string, unknown>)) stack.push([child, d + 1]);
  }
  return max;
}

// ---------------- parts ----------------

/** Settings sections that make up the "interface settings" part. */
const SETTINGS_SECTIONS = ['language', 'appearance', 'fullscreen', 'layout', 'search', 'startup', 'performance', 'privacy', 'downloads', 'ai', 'developer', 'dashboard', 'reader'] as const;
type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/**
 * Fields left out of the interface settings: they belong to another part (themes, modes,
 * connections), name folders on this computer, or list visited sites.
 */
const OMITTED_FIELDS: Partial<Record<SettingsSection, readonly string[]>> = {
  appearance: ['customThemes'],
  fullscreen: ['perSite'],
  downloads: ['directory'],
  ai: ['providers', 'activeProviderId', 'customModes', 'defaultMode'],
};

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function withoutOmitted(section: SettingsSection, value: unknown): unknown {
  const omit = OMITTED_FIELDS[section];
  if (!omit || !isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => !omit.includes(k)));
}

const aiShape = settingsSchema.shape.ai.unwrap().shape;
const providerSchema = aiShape.providers.unwrap().element;
const customModeSchema = aiShape.customModes.unwrap().element;
const savedThemeSchema = settingsSchema.shape.savedThemes.unwrap().element;

export type BackupProvider = z.infer<typeof providerSchema> & { hadKey: boolean };
export type BackupSavedTheme = z.infer<typeof savedThemeSchema>;

export interface BackupBookmark {
  type: 'folder' | 'bookmark';
  title: string;
  url: string | null;
  tags: string[];
  favorite: boolean;
  addedAt: number | null;
  /** Set on the two top folders. */
  root?: 'bar' | 'other';
  children: BackupBookmark[];
}

export interface BackupParts {
  settings?: Partial<Record<SettingsSection, unknown>>;
  themes?: { customThemes: Settings['appearance']['customThemes']; savedThemes: BackupSavedTheme[] };
  shortcuts?: { keybindings: Partial<Record<string, string | null>> };
  aiModes?: { customModes: Settings['ai']['customModes']; defaultMode: string | null };
  aiConnections?: { providers: BackupProvider[]; activeProviderId: string | null };
  workspaces?: { spaces: ImportedSpace[] };
  bookmarks?: { items: BackupBookmark[] };
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  app: { name: string; version: string };
  parts: BackupParts;
}

// ---------------- writing ----------------

export interface BackupSources {
  settings: Settings;
  /** Whether a key is stored for a connection. The key itself is never read. */
  hasKey: (providerId: string) => boolean;
  spaces: ImportedSpace[];
  bookmarks: BookmarkNode[];
  appVersion: string;
  now?: Date;
}

function bookmarkTree(nodes: BookmarkNode[]): BackupBookmark[] {
  const byParent = new Map<string, BookmarkNode[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = byParent.get(n.parentId) ?? [];
    list.push(n);
    byParent.set(n.parentId, list);
  }
  const build = (n: BookmarkNode, depth: number): BackupBookmark => ({
    type: n.type,
    title: n.title,
    url: n.type === 'bookmark' ? n.url : null,
    tags: n.tags,
    favorite: n.favorite,
    addedAt: n.createdAt,
    children:
      n.type === 'folder' && depth < BACKUP_LIMITS.bookmarkDepth
        ? (byParent.get(n.id) ?? []).sort((a, b) => a.position - b.position).map((c) => build(c, depth + 1))
        : [],
  });
  const roots = nodes.filter((n) => !n.parentId && (n.id === 'bar' || n.id === 'other')).sort((a, b) => a.position - b.position);
  return roots.map((r) => ({ ...build(r, 0), root: r.id as 'bar' | 'other', addedAt: null }));
}

/** The interface settings part: every section except the ones other parts or no part carry. */
export function interfaceSettings(settings: Settings): Partial<Record<SettingsSection, unknown>> {
  return Object.fromEntries(SETTINGS_SECTIONS.map((key) => [key, withoutOmitted(key, structuredClone(settings[key]))]));
}

/** Builds the backup of the chosen parts. Keys are not read; secret-looking fields are removed. */
export function createBackup(src: BackupSources, parts: readonly BackupPartId[]): BackupFile {
  const s = src.settings;
  const want = new Set(parts);
  const out: BackupParts = {};
  if (want.has('settings')) out.settings = interfaceSettings(s);
  if (want.has('themes')) out.themes = { customThemes: structuredClone(s.appearance.customThemes), savedThemes: structuredClone(s.savedThemes) };
  if (want.has('shortcuts')) out.shortcuts = { keybindings: { ...s.keybindings } };
  if (want.has('aiModes')) out.aiModes = { customModes: structuredClone(s.ai.customModes), defaultMode: s.ai.defaultMode };
  if (want.has('aiConnections')) {
    out.aiConnections = {
      providers: s.ai.providers.map((p) => ({
        id: p.id,
        kind: p.kind,
        name: p.name,
        baseUrl: sanitizeServerUrl(p.baseUrl),
        model: p.model,
        params: structuredClone(p.params),
        timeouts: structuredClone(p.timeouts),
        hadKey: src.hasKey(p.id),
      })),
      activeProviderId: s.ai.activeProviderId,
    };
  }
  if (want.has('workspaces')) out.workspaces = { spaces: cleanSpaces(src.spaces) };
  if (want.has('bookmarks')) out.bookmarks = { items: bookmarkTree(src.bookmarks) };
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: (src.now ?? new Date()).toISOString(),
    app: { name: 'Aether', version: src.appVersion.slice(0, 40) },
    parts: out,
  };
  return stripSecretFields(file).value;
}

export const serializeBackup = (file: BackupFile) => JSON.stringify(file, null, 2);

/** Suggested file name: aether-backup-YYYY-MM-DD.json with the local date. */
export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `aether-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

// ---------------- reading ----------------

/** Keeps the items of a list that pass the schema; counts the rest. */
function keepValid<T>(list: unknown, schema: z.ZodType<T>, max: number, dropped: { n: number }): T[] {
  if (!Array.isArray(list)) return [];
  const out: T[] = [];
  for (const item of list) {
    const r = schema.safeParse(item);
    if (r.success && out.length < max) out.push(r.data);
    else dropped.n++;
  }
  return out;
}

const WEB_OR_AETHER = ['http:', 'https:', 'aether:'];

function cleanBookmarks(list: unknown, dropped: { n: number }): BackupBookmark[] {
  let count = 0;
  const walk = (items: unknown, depth: number): BackupBookmark[] => {
    if (!Array.isArray(items)) return [];
    const out: BackupBookmark[] = [];
    for (const raw of items) {
      if (!isPlainObject(raw) || count >= BACKUP_LIMITS.bookmarks) {
        dropped.n++;
        continue;
      }
      const type = raw['type'] === 'folder' ? 'folder' : raw['type'] === 'bookmark' ? 'bookmark' : null;
      const title = typeof raw['title'] === 'string' ? raw['title'].slice(0, 500) : '';
      const addedAt = typeof raw['addedAt'] === 'number' && Number.isFinite(raw['addedAt']) && raw['addedAt'] > 0 ? raw['addedAt'] : null;
      if (type === 'folder') {
        count++;
        const root = depth === 0 && (raw['root'] === 'bar' || raw['root'] === 'other') ? raw['root'] : undefined;
        out.push({
          type,
          title: title || 'Folder',
          url: null,
          tags: [],
          favorite: false,
          addedAt,
          ...(root ? { root } : {}),
          children: depth < BACKUP_LIMITS.bookmarkDepth ? walk(raw['children'], depth + 1) : [],
        });
      } else if (type === 'bookmark') {
        let url: URL | null;
        try {
          url = typeof raw['url'] === 'string' && raw['url'].length <= 32_768 ? new URL(raw['url']) : null;
        } catch {
          url = null;
        }
        if (!url || !WEB_OR_AETHER.includes(url.protocol)) {
          dropped.n++;
          continue;
        }
        count++;
        const tags = Array.isArray(raw['tags']) ? raw['tags'].filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 100)).slice(0, 50) : [];
        out.push({ type, title: title || url.href, url: url.href, tags, favorite: raw['favorite'] === true, addedAt, children: [] });
      } else {
        dropped.n++;
      }
    }
    return out;
  };
  return walk(list, 0);
}

function cleanInterfaceSettings(raw: unknown, dropped: { n: number }): Partial<Record<SettingsSection, unknown>> | null {
  if (!isPlainObject(raw)) return null;
  const defaults = defaultSettings();
  const out: Partial<Record<SettingsSection, unknown>> = {};
  for (const key of SETTINGS_SECTIONS) {
    if (!(key in raw)) continue;
    const value = withoutOmitted(key, raw[key]);
    // A section is kept only if it is valid on top of the defaults (so a partial section is fine).
    if ((settingsSchema.shape[key] as z.ZodType).safeParse(deepMerge(defaults[key], value)).success) out[key] = value;
    else dropped.n++;
  }
  return out;
}

const PART_READERS: { [K in BackupPartId]: (raw: unknown, dropped: { n: number }) => BackupParts[K] | null } = {
  settings: cleanInterfaceSettings,
  themes: (raw, dropped) =>
    isPlainObject(raw)
      ? {
          customThemes: keepValid(raw['customThemes'], themeSchema, 50, dropped).map((t) => ({ ...t, builtIn: false })),
          savedThemes: keepValid(raw['savedThemes'], savedThemeSchema, 30, dropped),
        }
      : null,
  shortcuts: (raw, dropped) => {
    if (!isPlainObject(raw) || !isPlainObject(raw['keybindings'])) return null;
    const keybindings: Record<string, string | null> = {};
    for (const [id, accel] of Object.entries(raw['keybindings'])) {
      if ((COMMAND_IDS as readonly string[]).includes(id) && (accel === null || (typeof accel === 'string' && accel.length <= 64))) keybindings[id] = accel;
      else dropped.n++;
    }
    return { keybindings };
  },
  aiModes: (raw, dropped) =>
    isPlainObject(raw)
      ? {
          customModes: keepValid(raw['customModes'], customModeSchema, 30, dropped),
          defaultMode: typeof raw['defaultMode'] === 'string' && raw['defaultMode'].length <= 64 ? raw['defaultMode'] : null,
        }
      : null,
  aiConnections: (raw, dropped) =>
    isPlainObject(raw)
      ? {
          providers: keepValid(raw['providers'], providerSchema.extend({ hadKey: z.boolean().default(false) }), 20, dropped).map((p) => ({
            ...p,
            baseUrl: sanitizeServerUrl(p.baseUrl),
          })),
          activeProviderId: typeof raw['activeProviderId'] === 'string' && raw['activeProviderId'].length <= 64 ? raw['activeProviderId'] : null,
        }
      : null,
  workspaces: (raw) => (isPlainObject(raw) && Array.isArray(raw['spaces']) ? { spaces: cleanSpaces(raw['spaces']) } : null),
  bookmarks: (raw, dropped) => (isPlainObject(raw) && Array.isArray(raw['items']) ? { items: cleanBookmarks(raw['items'], dropped) } : null),
};

export interface ParsedBackup {
  file: BackupFile;
  /** Parts present in the file that could not be read at all. */
  damagedParts: BackupPartId[];
  /** Items left out because they were invalid (a broken theme, an unknown shortcut...). */
  droppedItems: number;
  /** Fields left out because their names looked like secrets. */
  ignoredSecretFields: number;
}

/**
 * Reads a backup file. Throws an Error with a translatable message when the text is not a
 * backup at all or comes from a newer version; otherwise keeps every part it can read.
 */
export function parseBackup(json: string): ParsedBackup {
  if (json.length > BACKUP_LIMITS.bytes) throw new Error(msg('The backup file is too large.'));
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(msg('This file is not an Aether backup.'));
  }
  if (!isPlainObject(data) || data['format'] !== BACKUP_FORMAT) throw new Error(msg('This file is not an Aether backup.'));
  const version = data['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new Error(msg('This file is not an Aether backup.'));
  if (version > BACKUP_VERSION) throw new Error(msg('This backup was made by a newer version of Aether. Update Aether to restore it.'));
  if (jsonDepth(data, BACKUP_LIMITS.depth) > BACKUP_LIMITS.depth) throw new Error(msg('This backup file is damaged and cannot be restored.'));
  const { value, removed } = stripSecretFields(data);
  const rawParts = isPlainObject(value['parts']) ? value['parts'] : {};
  const dropped = { n: 0 };
  const parts: BackupParts = {};
  const damagedParts: BackupPartId[] = [];
  for (const id of BACKUP_PARTS) {
    if (!(id in rawParts)) continue;
    const read = (PART_READERS[id] as (raw: unknown, d: { n: number }) => unknown)(rawParts[id], dropped);
    if (read === null) damagedParts.push(id);
    else (parts as Record<string, unknown>)[id] = read;
  }
  const createdAt = typeof value['createdAt'] === 'string' && !Number.isNaN(Date.parse(value['createdAt'])) ? value['createdAt'].slice(0, 40) : '';
  const app = isPlainObject(value['app']) ? value['app'] : {};
  return {
    file: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt,
      app: {
        name: typeof app['name'] === 'string' ? app['name'].slice(0, 60) : 'Aether',
        version: typeof app['version'] === 'string' ? app['version'].slice(0, 40) : '',
      },
      parts,
    },
    damagedParts,
    droppedItems: dropped.n,
    ignoredSecretFields: removed,
  };
}

// ---------------- preview ----------------

const countBookmarks = (items: BackupBookmark[]): number => items.reduce((n, b) => n + (b.type === 'bookmark' ? 1 : 0) + countBookmarks(b.children), 0);

/** Which parts the file has and how many items each holds. */
export function summarizeBackup(file: BackupFile): { parts: BackupPartId[]; counts: Record<BackupPartId, number> } {
  const p = file.parts;
  const counts: Record<BackupPartId, number> = {
    settings: p.settings ? Object.keys(p.settings).length : 0,
    themes: p.themes ? p.themes.customThemes.length + p.themes.savedThemes.length : 0,
    shortcuts: p.shortcuts ? Object.keys(p.shortcuts.keybindings).length : 0,
    aiModes: p.aiModes ? p.aiModes.customModes.length : 0,
    aiConnections: p.aiConnections ? p.aiConnections.providers.length : 0,
    workspaces: p.workspaces ? p.workspaces.spaces.length : 0,
    bookmarks: p.bookmarks ? countBookmarks(p.bookmarks.items) : 0,
  };
  return { parts: BACKUP_PARTS.filter((id) => p[id] !== undefined), counts };
}

/** Connections that had a key when the backup was made and have none stored here. */
export function connectionsNeedingKey(file: BackupFile, hasKey: (providerId: string) => boolean): string[] {
  return (file.parts.aiConnections?.providers ?? []).filter((p) => p.hadKey && !hasKey(p.id)).map((p) => p.name);
}

/** What the restore screen shows before anything changes. */
export interface BackupPreview {
  /** Random id of the file kept in the main process; the file itself is not sent back. */
  id: string;
  fileName: string;
  /** ISO time the backup was made, or '' when the file does not say. */
  createdAt: string;
  appVersion: string;
  parts: BackupPartId[];
  counts: Record<BackupPartId, number>;
  connectionsNeedingKey: string[];
  damagedParts: BackupPartId[];
  droppedItems: number;
  ignoredSecretFields: number;
}

// ---------------- restoring ----------------

export interface MergeCount {
  added: number;
  updated: number;
  unchanged: number;
  /** Left out because the list is full or the id belongs to a built-in item. */
  skipped: number;
}

/**
 * Merges by id: an incoming item with a new id is added at the end, one with an id that exists
 * replaces it in place, and items that exist only locally are kept. Nothing is removed.
 */
export function mergeById<T extends { id: string }>(local: readonly T[], incoming: readonly T[], max: number, reserved: ReadonlySet<string> = new Set()): { list: T[]; count: MergeCount } {
  const list = [...local];
  const count: MergeCount = { added: 0, updated: 0, unchanged: 0, skipped: 0 };
  for (const item of incoming) {
    if (reserved.has(item.id)) {
      count.skipped++;
      continue;
    }
    const at = list.findIndex((x) => x.id === item.id);
    if (at >= 0) {
      if (JSON.stringify(list[at]) === JSON.stringify(item)) count.unchanged++;
      else {
        list[at] = item;
        count.updated++;
      }
    } else if (list.length < max) {
      list.push(item);
      count.added++;
    } else count.skipped++;
  }
  return { list, count };
}

export interface SettingsRestoreReport {
  /** Sections of the interface settings that were applied. */
  settingsSections: number;
  shortcuts: number | null;
  themes: MergeCount | null;
  aiModes: MergeCount | null;
  aiConnections: MergeCount | null;
}

const BUILT_IN_THEME_IDS = new Set(BUILT_IN_THEMES.map((t) => t.id));
const BUILT_IN_MODE_IDS = new Set(BUILT_IN_MODES.map((m) => m.id));

/**
 * Applies the settings-backed parts of a backup to the current settings (pure; the caller saves
 * the result). Interface settings and shortcuts replace values; themes, modes and connections
 * merge by id. The active connection changes only when none is chosen or the chosen one is gone.
 */
export function applySettingsParts(current: Settings, file: BackupFile, parts: readonly BackupPartId[]): { next: Settings; report: SettingsRestoreReport } {
  const want = new Set(parts);
  const p = file.parts;
  let next: Settings = structuredClone(current);
  const report: SettingsRestoreReport = { settingsSections: 0, shortcuts: null, themes: null, aiModes: null, aiConnections: null };

  if (want.has('settings') && p.settings) {
    for (const key of SETTINGS_SECTIONS) {
      if (!(key in p.settings)) continue;
      const merged = deepMerge(next[key], withoutOmitted(key, p.settings[key]));
      const r = (settingsSchema.shape[key] as z.ZodType).safeParse(merged);
      if (r.success) {
        (next as Record<string, unknown>)[key] = r.data;
        report.settingsSections++;
      }
    }
  }
  if (want.has('shortcuts') && p.shortcuts) {
    next.keybindings = settingsSchema.shape.keybindings.parse(p.shortcuts.keybindings);
    report.shortcuts = Object.keys(next.keybindings).length;
  }
  if (want.has('themes') && p.themes) {
    const themes = mergeById(next.appearance.customThemes, p.themes.customThemes, 50, BUILT_IN_THEME_IDS);
    const saved = mergeById(next.savedThemes, p.themes.savedThemes, 30);
    next.appearance = { ...next.appearance, customThemes: themes.list };
    next.savedThemes = saved.list;
    report.themes = {
      added: themes.count.added + saved.count.added,
      updated: themes.count.updated + saved.count.updated,
      unchanged: themes.count.unchanged + saved.count.unchanged,
      skipped: themes.count.skipped + saved.count.skipped,
    };
  }
  if (want.has('aiModes') && p.aiModes) {
    const modes = mergeById(next.ai.customModes, p.aiModes.customModes, 30, BUILT_IN_MODE_IDS);
    const known = (id: string) => BUILT_IN_MODE_IDS.has(id) || modes.list.some((m) => m.id === id);
    const defaultMode = p.aiModes.defaultMode && known(p.aiModes.defaultMode) ? p.aiModes.defaultMode : next.ai.defaultMode;
    next.ai = { ...next.ai, customModes: modes.list, defaultMode };
    report.aiModes = modes.count;
  }
  if (want.has('aiConnections') && p.aiConnections) {
    const incoming = p.aiConnections.providers.map(({ hadKey: _hadKey, ...rest }) => rest);
    const providers = mergeById(next.ai.providers, incoming, 20);
    const active = next.ai.activeProviderId;
    const activeGone = !active || !providers.list.some((x) => x.id === active);
    const wanted = p.aiConnections.activeProviderId;
    const activeProviderId = activeGone && wanted && providers.list.some((x) => x.id === wanted) ? wanted : active;
    next.ai = { ...next.ai, providers: providers.list, activeProviderId };
    report.aiConnections = providers.count;
  }
  next = settingsSchema.parse(next);
  return { next, report };
}

/** The bookmarks part as the bookmark manager imports them; the two top folders get the given titles. */
export function bookmarksForImport(items: BackupBookmark[], rootTitle: (root: 'bar' | 'other') => string): ImportedBookmark[] {
  const convert = (b: BackupBookmark): ImportedBookmark => ({
    type: b.type,
    title: b.root ? rootTitle(b.root) : b.title,
    url: b.url,
    tags: b.tags,
    addedAt: b.addedAt,
    favorite: b.favorite,
    children: b.children.map(convert),
  });
  // Empty top folders are left out so the restored folder has no empty "Bookmarks bar".
  return items.filter((b) => !b.root || b.children.length > 0).map(convert);
}

/** What the restore did, shown on the settings page. */
export interface BackupRestoreResult {
  applied: BackupPartId[];
  report: SettingsRestoreReport;
  workspaces: number;
  bookmarks: { added: number; folderTitle: string } | null;
  connectionsNeedingKey: string[];
  /** When the settings copy for "Undo restore" was made, if one was. */
  undoAt: number | null;
  /** Problems with single parts, such as the limit of saved sets, already in the interface language. */
  notes: string[];
}
