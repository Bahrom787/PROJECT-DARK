/**
 * Sync between Aether on several computers through a folder they share (a cloud-drive folder,
 * Syncthing, a network share). No account and no Aether server: each computer writes one file
 * with its own data, encrypted with a key made from a passphrase the user chose, and reads the
 * others' files. Nothing secret is in them: no AI keys, passwords, cookies or history; AI chats
 * only when the user turns that on, and without the page or file text attached to messages.
 *
 * Rules, kept simple on purpose so the result is predictable:
 *  - settings sections and shortcuts: the newest change wins, per section;
 *  - themes, AI modes, bookmarks and workspaces: added from every computer; nothing is deleted
 *    by sync (a deletion on one computer stays local), workspace details take the newest change;
 *  - open tabs: shown as "Tabs on other computers", never opened by themselves;
 *  - AI chats: merged by chat, the newest version of each chat wins.
 * This module is pure (no Node or DOM) so the rules can be unit-tested.
 */
import { z } from 'zod';
import type { BackupBookmark } from './backup';
import type { Chat, ChatMessage } from './ai-chat';
import type { Settings } from './settings';
import { isAllowedTabUrl } from './url';

export const SYNC_FORMAT = 'aether-sync-device';
export const SYNC_VERSION = 1;
export const SYNC_FOLDER_NAME = 'Aether Sync';
export const SYNC_LIMITS = {
  /** One computer's file. */
  fileBytes: 25 * 1024 * 1024,
  devices: 20,
  tabs: 500,
  chats: 300,
  passphraseMin: 10,
};

/** Settings sections that follow the user from computer to computer. */
export const SYNC_SETTINGS_SECTIONS = ['language', 'appearance', 'fullscreen', 'layout', 'search', 'startup', 'dashboard', 'reader'] as const;
export type SyncSettingsSection = (typeof SYNC_SETTINGS_SECTIONS)[number];

/** Parts whose newest change wins; each has its own time of last change. */
export type SyncClockKey = `settings.${SyncSettingsSection}` | 'shortcuts' | 'workspaces' | 'themes' | 'aiModes';
export const SYNC_CLOCK_KEYS: readonly SyncClockKey[] = [...SYNC_SETTINGS_SECTIONS.map((s) => `settings.${s}` as const), 'shortcuts', 'workspaces', 'themes', 'aiModes'];

/**
 * Items of a list (themes, AI modes) to merge by id: every computer's new items, and changes to
 * existing items only from the computer with the newest change, so an older copy never
 * overwrites a newer edit.
 */
export function itemsToMerge<T extends { id?: unknown }>(localIds: ReadonlySet<string>, remotes: readonly SyncPayload[], newest: SyncPayload | undefined, pick: (p: SyncPayload) => readonly T[]): T[] {
  const out: T[] = newest ? [...pick(newest)] : [];
  const seen = new Set(out.map((x) => String(x.id)));
  for (const r of remotes) {
    if (r === newest) continue;
    for (const item of pick(r)) {
      const id = String(item.id);
      if (localIds.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(item);
    }
  }
  return out;
}

export interface SyncWorkspace {
  id: string;
  name: string;
  icon: string;
  color: string;
  themeId: string | null;
  aiMode: string | null;
  startPage: string | null;
  tabLayout: 'top' | 'bottom' | 'left' | 'right' | 'floating' | 'icons' | null;
  order: number;
}

export interface SyncTab {
  title: string;
  url: string;
  workspace: string;
}

export interface SyncDevice {
  id: string;
  name: string;
  platform: string;
}

/** What one computer writes (before encryption). */
export interface SyncPayload {
  format: typeof SYNC_FORMAT;
  version: typeof SYNC_VERSION;
  device: SyncDevice;
  writtenAt: number;
  changedAt: Partial<Record<SyncClockKey, number>>;
  settings: Partial<Record<SyncSettingsSection, unknown>>;
  shortcuts: Record<string, string | null>;
  themes: { customThemes: { id?: unknown }[]; savedThemes: { id?: unknown }[] };
  aiModes: { customModes: { id?: unknown }[]; defaultMode: string | null };
  workspaces: SyncWorkspace[];
  bookmarks: BackupBookmark[];
  tabs: SyncTab[];
  /** Present only when this computer shares its AI chats. */
  chats?: Chat[];
}

/** What Settings → Sync shows. */
export interface SyncStatus {
  configured: boolean;
  encryptionAvailable: boolean;
  folder: string | null;
  deviceName: string | null;
  includeChats: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
  devices: { id: string; name: string; platform: string; writtenAt: number }[];
}

export interface SyncResult {
  devices: number;
  settingsSections: number;
  shortcuts: boolean;
  themes: number;
  aiModes: number;
  workspacesAdded: number;
  workspacesUpdated: number;
  bookmarksAdded: number;
  chatsImported: number;
  unreadable: number;
}

// ---------------- what goes out ----------------

/** The synced copy of one settings section; parts that only make sense on this computer stay. */
export function syncedSection(section: SyncSettingsSection, settings: Settings): unknown {
  const value = structuredClone(settings[section]) as unknown;
  if (section === 'appearance') {
    const a = value as Record<string, unknown>;
    delete a['customThemes']; // merged as themes
    const bg = a['background'] as { type?: string } | undefined;
    // A wallpaper picture or video is a file on this computer; the other one does not have it.
    if (bg && (bg.type === 'image' || bg.type === 'video')) delete a['background'];
  }
  if (section === 'fullscreen') delete (value as Record<string, unknown>)['perSite']; // visited sites
  return value;
}

/** A stable text of a value, for telling whether it changed since the last sync. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Chats as they are shared: without the page or file text that was attached to a message. */
export function chatForSync(chat: Chat): Chat {
  return {
    ...chat,
    match: undefined,
    messages: chat.messages.map((m) => {
      const copy: ChatMessage = { ...m };
      delete copy.context;
      return copy;
    }),
  };
}

// ---------------- reading another computer's file ----------------

const workspaceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  icon: z.string().max(40),
  color: z.string().max(32),
  themeId: z.string().max(64).nullable(),
  aiMode: z.string().max(64).nullable(),
  startPage: z.string().max(2048).nullable(),
  tabLayout: z.enum(['top', 'bottom', 'left', 'right', 'floating', 'icons']).nullable(),
  order: z.number().int().min(0).max(10_000),
});
const tabSchema = z.object({ title: z.string().max(300), url: z.string().max(2048), workspace: z.string().max(60) });
const deviceSchema = z.object({ id: z.string().min(1).max(64), name: z.string().min(1).max(60), platform: z.string().max(20) });
const messageSchema = z
  .object({ id: z.string().min(1).max(64), role: z.enum(['user', 'assistant']), content: z.string().max(400_000), createdAt: z.number() })
  .passthrough();
const chatSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(200),
  folderId: z.string().max(64).nullable(),
  pinned: z.boolean(),
  mode: z.string().max(64),
  createdAt: z.number(),
  updatedAt: z.number(),
  messageCount: z.number(),
  messages: z.array(messageSchema).max(500),
});

const objects = (list: unknown, max: number): { id?: unknown }[] =>
  Array.isArray(list) ? list.slice(0, max).filter((x): x is { id?: unknown } => Boolean(x) && typeof x === 'object' && !Array.isArray(x)) : [];

const keep = <T>(list: unknown, schema: z.ZodType<T>, max: number): T[] =>
  Array.isArray(list)
    ? list
        .slice(0, max)
        .map((x) => schema.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data as T)
    : [];

/**
 * Checks another computer's decrypted file. Parts in a wrong shape are left out; settings,
 * themes, modes, shortcuts and bookmarks are checked again by the backup reader when applied.
 */
export function readPayload(raw: unknown): SyncPayload | null {
  const p = raw as Partial<SyncPayload> | null;
  if (!p || p.format !== SYNC_FORMAT || p.version !== SYNC_VERSION) return null;
  const device = deviceSchema.safeParse(p.device);
  if (!device.success || typeof p.writtenAt !== 'number') return null;
  const changedAt: Partial<Record<SyncClockKey, number>> = {};
  for (const key of SYNC_CLOCK_KEYS) {
    const v = (p.changedAt as Record<string, unknown> | undefined)?.[key];
    if (typeof v === 'number' && Number.isFinite(v)) changedAt[key] = v;
  }
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  return {
    format: SYNC_FORMAT,
    version: SYNC_VERSION,
    device: device.data,
    writtenAt: p.writtenAt,
    changedAt,
    settings: Object.fromEntries(Object.entries(obj(p.settings)).filter(([k]) => (SYNC_SETTINGS_SECTIONS as readonly string[]).includes(k))),
    shortcuts: Object.fromEntries(Object.entries(obj(p.shortcuts)).filter(([, v]) => v === null || (typeof v === 'string' && v.length <= 64))) as Record<string, string | null>,
    themes: { customThemes: objects(p.themes?.customThemes, 50), savedThemes: objects(p.themes?.savedThemes, 30) },
    aiModes: { customModes: objects(p.aiModes?.customModes, 30), defaultMode: typeof p.aiModes?.defaultMode === 'string' ? p.aiModes.defaultMode.slice(0, 64) : null },
    workspaces: keep(p.workspaces, workspaceSchema, 200).map((w) => ({ ...w, startPage: w.startPage && isAllowedTabUrl(w.startPage) ? w.startPage : null })),
    bookmarks: Array.isArray(p.bookmarks) ? (p.bookmarks as BackupBookmark[]) : [],
    tabs: keep(p.tabs, tabSchema, SYNC_LIMITS.tabs).filter((t) => /^https?:\/\//i.test(t.url)),
    ...(p.chats !== undefined ? { chats: keep(p.chats, chatSchema, SYNC_LIMITS.chats) as unknown as Chat[] } : {}),
  };
}

// ---------------- merging ----------------

/** For each part with a clock: which computer has the newest change (null: this one). */
export function newestSources(local: Partial<Record<SyncClockKey, number>>, remotes: readonly SyncPayload[]): Partial<Record<SyncClockKey, SyncPayload>> {
  const out: Partial<Record<SyncClockKey, SyncPayload>> = {};
  for (const key of SYNC_CLOCK_KEYS) {
    let best = local[key] ?? 0;
    for (const r of remotes) {
      const at = r.changedAt[key];
      if (at !== undefined && at > best) {
        best = at;
        out[key] = r;
      }
    }
  }
  return out;
}

export interface WorkspacePlan {
  add: SyncWorkspace[];
  update: SyncWorkspace[];
}

/**
 * Workspaces from other computers: the ones this computer does not have are added; when
 * another computer has the newest change to workspaces, its details replace the local ones.
 * A workspace is never removed by sync.
 */
export function planWorkspaces(local: readonly SyncWorkspace[], remotes: readonly SyncPayload[], newest: SyncPayload | undefined): WorkspacePlan {
  const known = new Set(local.map((w) => w.id));
  const add: SyncWorkspace[] = [];
  const ordered = newest ? [newest, ...remotes.filter((r) => r !== newest)] : [...remotes];
  for (const r of ordered) {
    for (const w of r.workspaces) {
      if (known.has(w.id)) continue;
      known.add(w.id);
      add.push(w);
    }
  }
  const update = newest ? newest.workspaces.filter((w) => local.some((l) => l.id === w.id && stableJson({ ...l, order: 0 }) !== stableJson({ ...w, order: 0 }))) : [];
  return { add, update };
}

/** A bookmark to add, with the folder titles leading to it from its top folder. */
export interface MissingBookmark {
  root: 'bar' | 'other';
  path: string[];
  title: string;
  url: string;
  tags: string[];
  favorite: boolean;
}

function flatten(tree: readonly BackupBookmark[]): MissingBookmark[] {
  const out: MissingBookmark[] = [];
  const walk = (nodes: readonly BackupBookmark[], root: 'bar' | 'other', path: string[], depth: number) => {
    if (depth > 20) return;
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue;
      if (n.type === 'bookmark' && typeof n.url === 'string' && isAllowedTabUrl(n.url)) {
        out.push({ root, path, title: String(n.title ?? '').slice(0, 300), url: n.url.slice(0, 2048), tags: Array.isArray(n.tags) ? n.tags.slice(0, 20) : [], favorite: n.favorite === true });
      } else if (n.type === 'folder' && Array.isArray(n.children)) {
        walk(n.children, root, [...path, String(n.title ?? '').slice(0, 200)], depth + 1);
      }
    }
  };
  for (const top of tree) {
    if (!top || (top.root !== 'bar' && top.root !== 'other')) continue;
    walk(Array.isArray(top.children) ? top.children : [], top.root, [], 0);
  }
  return out;
}

const bookmarkKey = (b: Pick<MissingBookmark, 'root' | 'path' | 'url'>) => `${b.root}\u0000${b.path.join('\u0000')}\u0000${b.url}`;

/** Bookmarks other computers have in a folder where this computer does not have that address. */
export function missingBookmarks(local: readonly BackupBookmark[], remotes: readonly SyncPayload[], max = 5000): MissingBookmark[] {
  const have = new Set(flatten(local).map(bookmarkKey));
  const out: MissingBookmark[] = [];
  for (const r of remotes) {
    for (const b of flatten(r.bookmarks)) {
      const key = bookmarkKey(b);
      if (have.has(key)) continue;
      have.add(key);
      out.push(b);
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Chats from other computers that are new here or newer than the copy here. */
export function chatsToImport(local: readonly { id: string; updatedAt: number }[], remotes: readonly SyncPayload[]): Chat[] {
  const have = new Map(local.map((c) => [c.id, c.updatedAt]));
  const best = new Map<string, Chat>();
  for (const r of remotes) {
    for (const c of r.chats ?? []) {
      const mine = have.get(c.id);
      if (mine !== undefined && mine >= c.updatedAt) continue;
      const seen = best.get(c.id);
      if (!seen || seen.updatedAt < c.updatedAt) best.set(c.id, c);
    }
  }
  return [...best.values()];
}

/** Settings sections whose newest change is on another computer, with that value. */
export function newerSettings(newest: Partial<Record<SyncClockKey, SyncPayload>>): Partial<Record<SyncSettingsSection, unknown>> {
  const out: Partial<Record<SyncSettingsSection, unknown>> = {};
  for (const section of SYNC_SETTINGS_SECTIONS) {
    const source = newest[`settings.${section}`];
    if (source && source.settings[section] !== undefined) out[section] = source.settings[section];
  }
  return out;
}
