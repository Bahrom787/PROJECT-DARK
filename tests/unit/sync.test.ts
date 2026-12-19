/**
 * Sync through a shared folder, with two (or three) simulated computers writing to a real
 * temporary folder. The files are checked to be encrypted and to hold no secrets.
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '../../src/shared/settings';
import type { BookmarkNode } from '../../src/shared/types';
import type { Chat } from '../../src/shared/ai-chat';
import { SyncManager, SYNC_ERRORS, type SyncHost } from '../../src/main/sync/sync-manager';
import { deriveKey, open } from '../../src/main/sync/crypto';
import { newProviderConfig } from '../../src/shared/ai';
import { chatForSync, itemsToMerge, missingBookmarks, readPayload, type MissingBookmark, type SyncPayload, type SyncWorkspace, type WorkspacePlan } from '../../src/shared/sync';

let clock = 1_000_000;

function computer(name: string) {
  let settings: Settings = defaultSettings();
  let bookmarks: BookmarkNode[] = [
    { id: 'bar', parentId: null, type: 'folder', title: 'Bookmarks bar', url: null, position: 0, createdAt: 0, tags: [], favorite: false },
    { id: 'other', parentId: null, type: 'folder', title: 'Other bookmarks', url: null, position: 1, createdAt: 0, tags: [], favorite: false },
  ];
  let workspaces: SyncWorkspace[] = [{ id: `ws-${name}`, name: `${name} space`, icon: 'user', color: '#7c9cff', themeId: null, aiMode: null, startPage: null, tabLayout: null, order: 0 }];
  let chats: Chat[] = [];
  const kv = new Map<string, unknown>();
  let n = 0;
  const host: SyncHost = {
    settings: () => settings,
    replaceSettings: (next) => (settings = next),
    bookmarks: () => bookmarks,
    addBookmarks: (items: MissingBookmark[]) => {
      for (const item of items) {
        let parent = item.root as string;
        for (const title of item.path) {
          const found = bookmarks.find((b) => b.parentId === parent && b.type === 'folder' && b.title === title);
          if (found) parent = found.id;
          else {
            const id = `${name}-f${n++}`;
            bookmarks = [...bookmarks, { id, parentId: parent, type: 'folder', title, url: null, position: 0, createdAt: 0, tags: [], favorite: false }];
            parent = id;
          }
        }
        bookmarks = [...bookmarks, { id: `${name}-b${n++}`, parentId: parent, type: 'bookmark', title: item.title, url: item.url, position: 0, createdAt: 0, tags: item.tags, favorite: item.favorite }];
      }
      return items.length;
    },
    workspaces: () => workspaces,
    applyWorkspaces: (plan: WorkspacePlan) => {
      workspaces = [...workspaces.map((w) => plan.update.find((u) => u.id === w.id) ?? w), ...plan.add];
    },
    openTabs: () => [{ title: `${name} tab`, url: `https://example.com/${name}`, workspace: `${name} space` }],
    chats: () => chats,
    chatTimes: () => chats.map((c) => ({ id: c.id, updatedAt: c.updatedAt })),
    importChats: (incoming) => {
      chats = [...chats.filter((c) => !incoming.some((i) => i.id === c.id)), ...incoming];
      return incoming.length;
    },
    store: { get: <T,>(k: string) => (kv.has(k) ? structuredClone(kv.get(k)) as T : null), set: (k, v) => kv.set(k, structuredClone(v)), remove: (k) => kv.delete(k) },
    protect: { available: () => true, encrypt: (t) => `enc:${Buffer.from(t).toString('base64')}`, decrypt: (t) => Buffer.from(t.slice(4), 'base64').toString() },
    appVersion: '2.0.0',
    platform: 'linux',
    now: () => (clock += 1000),
  };
  return {
    host,
    sync: new SyncManager(host),
    get settings() {
      return settings;
    },
    set settings(s: Settings) {
      settings = s;
    },
    get bookmarks() {
      return bookmarks;
    },
    get workspaces() {
      return workspaces;
    },
    set workspaces(w: SyncWorkspace[]) {
      workspaces = w;
    },
    get chats() {
      return chats;
    },
    set chats(c: Chat[]) {
      chats = c;
    },
    kv,
  };
}

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'aether-sync-'));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const PASS = 'correct horse battery';

describe('sync through a shared folder', () => {
  it('a computer that joins takes the settings already there, and later changes travel both ways', async () => {
    const home = computer('home');
    home.settings = { ...home.settings, appearance: { ...home.settings.appearance, accent: '#ff0066', radius: 20 } };
    await home.sync.setup(folder, PASS, 'Home PC');

    const laptop = computer('laptop');
    const first = await laptop.sync.setup(folder, PASS, 'Laptop');
    expect(first.devices).toBe(1);
    expect(laptop.settings.appearance.accent).toBe('#ff0066');
    expect(laptop.settings.appearance.radius).toBe(20);
    expect(laptop.workspaces.map((w) => w.id).sort()).toEqual(['ws-home', 'ws-laptop']);

    // A change on the laptop reaches the home PC.
    laptop.settings = { ...laptop.settings, appearance: { ...laptop.settings.appearance, accent: '#00aa55' } };
    await laptop.sync.syncNow();
    await home.sync.syncNow();
    expect(home.settings.appearance.accent).toBe('#00aa55');
    expect(home.workspaces.map((w) => w.id).sort()).toEqual(['ws-home', 'ws-laptop']);
    expect(home.sync.remoteTabs()).toEqual([{ device: 'Laptop', tabs: [{ title: 'laptop tab', url: 'https://example.com/laptop', workspace: 'laptop space' }] }]);

    // And an older copy never overwrites it again.
    await laptop.sync.syncNow();
    expect(laptop.settings.appearance.accent).toBe('#00aa55');
  });

  it('refuses a wrong passphrase and a short one', async () => {
    await computer('a').sync.setup(folder, PASS, 'A');
    await expect(computer('b').sync.setup(folder, 'wrong passphrase!', 'B')).rejects.toThrow(SYNC_ERRORS.wrongPassphrase);
    await expect(computer('c').sync.setup(folder, 'short', 'C')).rejects.toThrow(SYNC_ERRORS.shortPassphrase);
  });

  it('writes encrypted files with no AI keys, passwords or visited sites, and skips a changed file', async () => {
    const home = computer('home');
    const s = defaultSettings();
    home.settings = { ...s, fullscreen: { ...s.fullscreen, perSite: { 'private.example': 'pure' } }, ai: { ...s.ai, providers: [newProviderConfig('oa', 'openai', { baseUrl: 'https://api.openai.com/v1' })] } };
    await home.sync.setup(folder, PASS, 'Home PC');
    const files = await readdir(join(folder, 'devices'));
    expect(files).toHaveLength(1);
    const raw = await readFile(join(folder, 'devices', files[0] as string), 'utf8');
    expect(raw).not.toContain('Home PC');
    expect(raw).not.toContain('example.com');
    expect(raw).not.toContain('private.example');
    // Decrypted, it has the device name but no connection or visited site.
    const info = JSON.parse(await readFile(join(folder, 'aether-sync.json'), 'utf8')) as { salt: string };
    const key = await deriveKey(PASS, info.salt);
    const sealed = JSON.parse(raw) as { device: string; sealed: Parameters<typeof open>[1] };
    const plain = open(key, sealed.sealed, sealed.device).toString('utf8');
    expect(plain).toContain('Home PC');
    expect(plain).not.toContain('api.openai.com');
    expect(plain).not.toContain('private.example');

    // Tampering is detected: the laptop leaves the changed file out.
    const parsed = JSON.parse(raw) as { sealed: { data: string } };
    const bytes = Buffer.from(parsed.sealed.data, 'base64');
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    parsed.sealed.data = bytes.toString('base64');
    await writeFile(join(folder, 'devices', files[0] as string), JSON.stringify(parsed));
    const result = await computer('laptop').sync.setup(folder, PASS, 'Laptop');
    expect(result).toMatchObject({ devices: 0, unreadable: 1 });
  });

  it('adds bookmarks from the other computer without removing any', async () => {
    const home = computer('home');
    home.host.addBookmarks([{ root: 'bar', path: ['Study'], title: 'Khan', url: 'https://www.khanacademy.org/', tags: ['math'], favorite: true }]);
    await home.sync.setup(folder, PASS, 'Home PC');
    const laptop = computer('laptop');
    laptop.host.addBookmarks([{ root: 'other', path: [], title: 'MDN', url: 'https://developer.mozilla.org/', tags: [], favorite: false }]);
    const r = await laptop.sync.setup(folder, PASS, 'Laptop');
    expect(r.bookmarksAdded).toBe(1);
    const khan = laptop.bookmarks.find((b) => b.url === 'https://www.khanacademy.org/');
    expect(khan).toMatchObject({ title: 'Khan', favorite: true, tags: ['math'] });
    expect(laptop.bookmarks.find((b) => b.id === khan?.parentId)?.title).toBe('Study');
    await home.sync.syncNow();
    expect(home.bookmarks.some((b) => b.url === 'https://developer.mozilla.org/')).toBe(true);
    // A second sync adds nothing twice.
    expect((await home.sync.syncNow()).bookmarksAdded).toBe(0);
  });

  it('shares AI chats only when both computers turned it on, without attached page text', async () => {
    const chat: Chat = {
      id: 'c1',
      title: 'Derivatives',
      folderId: null,
      pinned: false,
      mode: 'math',
      createdAt: 1,
      updatedAt: 5,
      messageCount: 1,
      messages: [{ id: 'm1', role: 'user', content: 'Explain', createdAt: 1, context: { kind: 'page', title: 'Bank', url: 'https://bank.example', text: 'balance 1000' } as never }],
    };
    const home = computer('home');
    home.chats = [chat];
    await home.sync.setup(folder, PASS, 'Home PC');
    const laptop = computer('laptop');
    await laptop.sync.setup(folder, PASS, 'Laptop');
    expect(laptop.chats).toEqual([]); // not shared by default

    home.sync.setIncludeChats(true);
    laptop.sync.setIncludeChats(true);
    await home.sync.syncNow();
    await laptop.sync.syncNow();
    expect(laptop.chats.map((c) => c.id)).toEqual(['c1']);
    expect(JSON.stringify(laptop.chats)).not.toContain('balance 1000');
  });

  it('disconnecting removes this computer’s file only', async () => {
    const home = computer('home');
    await home.sync.setup(folder, PASS, 'Home PC');
    const laptop = computer('laptop');
    await laptop.sync.setup(folder, PASS, 'Laptop');
    expect(await readdir(join(folder, 'devices'))).toHaveLength(2);
    await laptop.sync.disconnect();
    expect(await readdir(join(folder, 'devices'))).toHaveLength(1);
    expect(laptop.sync.status().configured).toBe(false);
    await expect(laptop.sync.syncNow()).rejects.toThrow(SYNC_ERRORS.notConfigured);
  });
});

describe('sync rules', () => {
  const payload = (over: Partial<SyncPayload>): SyncPayload =>
    readPayload({ format: 'aether-sync-device', version: 1, device: { id: 'd', name: 'D', platform: 'linux' }, writtenAt: 1, changedAt: {}, settings: {}, shortcuts: {}, themes: {}, aiModes: {}, workspaces: [], bookmarks: [], tabs: [], ...over }) as SyncPayload;

  it('reads only what has the right shape', () => {
    expect(readPayload({ format: 'other' })).toBeNull();
    const p = payload({ tabs: [{ title: 'x', url: 'javascript:alert(1)', workspace: 'w' }, { title: 'ok', url: 'https://a.example/', workspace: 'w' }] as never, settings: { privacy: { x: 1 }, appearance: {} } as never });
    expect(p.tabs.map((t) => t.url)).toEqual(['https://a.example/']);
    expect(Object.keys(p.settings)).toEqual(['appearance']);
  });

  it('only the newest computer changes existing themes; every computer adds new ones', () => {
    const older = payload({ device: { id: 'o', name: 'O', platform: 'linux' }, themes: { customThemes: [{ id: 't1', v: 'old' }, { id: 't2' }], savedThemes: [] } as never });
    const newer = payload({ device: { id: 'n', name: 'N', platform: 'linux' }, themes: { customThemes: [{ id: 't1', v: 'new' }], savedThemes: [] } as never });
    const items = itemsToMerge(new Set(['t1']), [older, newer], newer, (p) => p.themes.customThemes);
    expect(items).toEqual([{ id: 't1', v: 'new' }, { id: 't2' }]);
    expect(itemsToMerge(new Set(['t1']), [older], undefined, (p) => p.themes.customThemes)).toEqual([{ id: 't2' }]);
  });

  it('finds bookmarks that are missing in the same folder only', () => {
    const tree = (url: string) => [{ type: 'folder', title: 'Bar', url: null, tags: [], favorite: false, addedAt: null, root: 'bar', children: [{ type: 'bookmark', title: 'A', url, tags: [], favorite: false, addedAt: 1, children: [] }] }] as never;
    expect(missingBookmarks(tree('https://a.example/'), [payload({ bookmarks: tree('https://a.example/') })])).toEqual([]);
    expect(missingBookmarks(tree('https://a.example/'), [payload({ bookmarks: tree('https://b.example/') })]).map((b) => b.url)).toEqual(['https://b.example/']);
  });

  it('leaves the text attached to chat messages out', () => {
    const c = chatForSync({ id: 'c', title: 't', folderId: null, pinned: false, mode: 'general', createdAt: 0, updatedAt: 0, messageCount: 1, messages: [{ id: 'm', role: 'user', content: 'hi', createdAt: 0, context: {} as never }] });
    expect(c.messages[0]).not.toHaveProperty('context');
  });
});
