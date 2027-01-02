/**
 * The iPhone app's logic: the very file the app runs (ios/build/core/core.js), in a bare
 * JavaScript context with the iPhone played by ios/tests/fake-host.ts. Files, the database,
 * encryption and the network are real.
 */
import { createServer, type Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeIphone, type FakePage } from '../../ios/tests/fake-host';
import { BACKUP_PARTS, createBackup, serializeBackup } from '../../src/shared/backup';
import { settingsSchema, type Settings } from '../../src/shared/settings';
import type { BookmarkNode, BrowserSnapshot } from '../../src/shared/types';

let folder = '';
let bundle = '';
let phone: FakeIphone;
// The ad lists alone take seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });
const until = <T>(check: () => T | undefined | null | false) => vi.waitFor(() => {
  const value = check();
  if (!value) throw new Error('Not yet');
  return value;
}, { timeout: 25_000, interval: 10 });
const posted = (method: string) => phone.posts.filter((p) => p.method === method).map((p) => p.args);
const state = () => phone.invoke<BrowserSnapshot>('state:get');
const settings = () => phone.invoke<Settings>('settings:get');
async function open(url: string): Promise<FakePage> {
  await phone.invoke('tab:create', [{ url }]);
  return until(() => phone.tabs().find((p) => p.url === url));
}

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'aether-ios-bundle-'));
  await build({ configFile: fileURLToPath(new URL('../../ios/vite.core.config.ts', import.meta.url)), logLevel: 'error', build: { outDir: folder, emptyOutDir: true } });
  bundle = join(folder, 'core.js');
}, 60_000);
afterAll(() => rmSync(folder, { recursive: true, force: true }));
beforeEach(async () => {
  phone = new FakeIphone(bundle);
  phone.start();
  await until(() => phone.ui.url && phone.tabs().length);
});
afterEach(() => phone.remove());

describe('browsing', () => {
  it('starts in Russian with the address bar at the bottom and one tab', async () => {
    const s = await state();
    expect(s.tabs).toHaveLength(1);
    expect(s.workspaces[0]!.name).toBe('Личное');
    expect((await settings()).appearance).toMatchObject({ addressBarPosition: 'bottom', toolbarItems: ['back', 'forward', 'address', 'ai', 'bookmark', 'menu'] });
    expect(posted('strings').at(-1)).toMatchObject({ cancel: 'Отмена', pictureLibrary: 'Выбрать из Фото' });
    expect(phone.logs.filter((l) => l.startsWith('error'))).toEqual([]);
  });

  it('opens a page, remembers it in the history and goes back', async () => {
    const page = await open('https://example.com/');
    await until(() => page.title !== '' || page.entries[0]?.title);
    phone.load(page, 'https://example.org/two');
    await until(() => page.url.endsWith('/two'));
    const id = (await state()).tabs.at(-1)!.id;
    expect((await state()).tabs.at(-1)).toMatchObject({ url: 'https://example.org/two', canGoBack: true, canGoForward: false, security: 'secure' });
    await phone.invoke('tab:back', [id]);
    await until(() => page.url === 'https://example.com/');
    const found = await phone.invoke<{ url: string }[]>('history:query', ['', 50, 0]);
    expect(found.map((h) => h.url)).toEqual(expect.arrayContaining(['https://example.com/', 'https://example.org/two']));
  });

  it('brings the tabs back after iOS ended the app', async () => {
    await open('https://example.com/');
    phone.receive('app.active', { active: false });
    phone.stop();
    phone.pages.clear();
    phone.start();
    await until(() => phone.ui.url);
    expect((await state()).tabs.map((t) => t.url)).toContain('https://example.com/');
  });

  it('keeps bookmarks, chats, saved spaces and permissions', async () => {
    const folder = await phone.invoke<string>('bookmarks:add', [{ parentId: null, title: 'Поездки', url: null, type: 'folder' }]);
    const id = await phone.invoke<string>('bookmarks:add', [{ parentId: folder, title: 'Озёра', url: 'http://a.example/', type: 'bookmark' }]);
    await phone.invoke('bookmarks:update', [id, { tags: ['горы'], favorite: true }]);
    await phone.invoke('bookmarks:move', [id, folder, 0]);
    expect(await phone.invoke('bookmarks:findByUrl', ['http://a.example/'])).toMatchObject({ id, tags: ['горы'], favorite: true });
    await phone.invoke('bookmarks:remove', [folder]);
    expect(await phone.invoke('bookmarks:findByUrl', ['http://a.example/'])).toBeNull();
    const page = await open('aether://bookmarks/');
    expect(await phone.invoke('bookmarks:importHtml', ['<DL><DT><A HREF="http://b.example/">B</A></DL>'], page)).toMatchObject({ added: 1 });
    const ai = await open('aether://ai/');
    await phone.invoke('chats:save', [{ id: 'chat-1', mode: 'general', messages: [{ id: 'm1', role: 'user', content: 'Привет', createdAt: 1 }, { id: 'm2', role: 'assistant', content: 'И вам', createdAt: 2 }] }], ai);
    expect(await phone.invoke('chats:list', [''], ai)).toMatchObject({ chats: [{ id: 'chat-1', title: 'Привет' }] });
    const settingsPage = await open('aether://settings/');
    await phone.invoke('permissions:set', ['https://a.example', 'geolocation', 'deny'], settingsPage);
    expect(JSON.stringify(await phone.invoke('permissions:list', [], settingsPage))).toContain('a.example');
    const space = (await state()).activeWorkspaceId;
    await phone.invoke('spaces:saveTabs', [space], settingsPage);
    expect(await phone.invoke('spaces:list', [''], settingsPage)).toHaveLength(1);
  });

  it('lets no page into Aether or into another app without asking', async () => {
    const page = await open('https://example.com/');
    const ask = async (url: string) => {
      const request = Math.floor(Math.random() * 1e9);
      phone.receive('view.policy', { id: page.id, request, url, redirect: false });
      return (await until(() => posted('view.decide').find((d) => d['request'] === request)))['allow'];
    };
    expect(await ask('https://example.com/next')).toBe(true);
    expect(await ask('aether://settings/')).toBe(false);
    expect(await ask('javascript:alert(1)')).toBe(false);
    expect(await ask('tel:+998901234567')).toBe(false);
    expect(await until(() => phone.last<{ id: string }>(phone.ui, 'permission:prompt'))).toBeTruthy();
    expect(posted('system.openUrl')).toEqual([]);
  });

  it('answers calls only for the page WebKit says is asking', async () => {
    const page = await open('https://example.com/');
    await expect(phone.invoke('settings:get', [], page)).rejects.toThrow();
    await expect(phone.invoke('settings:get', [], phone.ui, 'https://evil.example/')).rejects.toThrow();
    await expect(phone.invoke('settings:get', [], phone.ui, phone.ui.url, false)).rejects.toThrow();
  });

  it('asks before a site gets the camera, and remembers the answer', async () => {
    const page = await open('https://example.com/');
    const request = (n: number) => phone.receive('view.permission', { id: page.id, request: n, permission: 'media', url: 'https://example.com/', mediaTypes: ['video'] });
    request(71);
    const prompt = await until(() => phone.last<{ id: string; origin: string }>(phone.ui, 'permission:prompt'));
    expect(posted('view.decide').some((d) => d['request'] === 71)).toBe(false);
    await phone.invoke('permissions:respond', [prompt.id, 'deny', true]);
    expect((await until(() => posted('view.decide').find((d) => d['request'] === 71)))['allow']).toBe(false);
    request(72);
    expect((await until(() => posted('view.decide').find((d) => d['request'] === 72)))['allow']).toBe(false);
  });

  it('gives iOS the menu of a link and does what was chosen', async () => {
    const page = await open('https://example.com/');
    phone.receive('view.menu', { id: page.id, request: 5, params: { linkURL: 'https://example.org/', linkText: 'More', pageURL: 'https://example.com/' } });
    const menu = await until(() => posted('view.menuItems').find((m) => m['request'] === 5));
    const items = menu['items'] as { id: number; label: string }[];
    expect(items[0]!.label).toBe('Открыть ссылку в новой вкладке');
    phone.receive('interface', { name: 'menu.pick', args: { id: items[0]!.id } });
    await until(() => phone.tabs().some((p) => p.url === 'https://example.org/'));
  });

  it('keeps a download in the list and in the folder that Files shows', async () => {
    const page = await open('https://example.com/');
    phone.receive('download.new', { id: 1, profile: page.profile, view: page.id, url: 'https://example.com/a.pdf', filename: 'a.pdf', mime: 'application/pdf', total: 10 });
    expect((await until(() => posted('download.accept')[0]))['path']).toBe('/documents/Downloads/a.pdf');
    writeFileSync(phone.real('/documents/Downloads/a.pdf'), '0123456789');
    phone.receive('download.done', { id: 1, state: 'completed', path: '/documents/Downloads/a.pdf' });
    const list = await phone.invoke<{ filename: string; status: string }[]>('downloads:list');
    expect(list[0]).toMatchObject({ filename: 'a.pdf', status: 'completed' });
  });
});

describe('protection', () => {
  it('gives WebKit the lists once, and the exceptions of sites at once', async () => {
    await until(() => phone.compiled.size >= 3);
    const ads = [...phone.compiled].find(([name]) => name.startsWith('ads-'))!;
    const rules = JSON.parse(ads[1]) as { trigger: Record<string, string>; action: { type: string } }[];
    expect(rules.length).toBeGreaterThan(10_000);
    const blocked = (url: string) => rules.filter((r) => r.action.type === 'block').some((r) => new RegExp(r.trigger['url-filter']!, 'i').test(url));
    expect(blocked('https://ad.doubleclick.net/x')).toBe(true);
    expect(blocked('https://example.com/?u=doubleclick.net/')).toBe(false);
    await phone.invoke('shield:setSite', ['example.com', 'off']);
    expect(posted('shield.configure').at(-1)).toMatchObject({ enabled: true, sites: { 'example.com': 'off' } });
  });
});

describe('the assistant', () => {
  let server: Server;
  let seen: { headers: Record<string, unknown>; body: string }[] = [];
  let address = '';
  beforeEach(async () => {
    seen = [];
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (d: Buffer) => (body += String(d)));
      req.on('end', () => {
        seen.push({ headers: req.headers, body });
        if (req.url?.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'test-model' }] }));
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        // A Russian letter is cut in two between the pieces.
        const text = Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Привет' } }] })}\n\n`);
        res.write(text.subarray(0, 41));
        setTimeout(() => {
          res.write(text.subarray(41));
          res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: ', мир' }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
        }, 20);
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterEach(() => server.close());

  it('streams an answer and keeps the key encrypted', async () => {
    const ai = (await settings()).ai;
    const provider = { id: 'p1', kind: 'openai-compatible', name: 'Test', baseUrl: address, model: 'test-model' };
    await phone.invoke('settings:replaceSection', ['ai', { ...ai, providers: [provider], activeProviderId: 'p1' }]);
    await phone.invoke('ai:setKey', ['p1', 'sk-very-secret-key']);
    await phone.invoke('ai:chat', [{ requestId: 'r1', providerId: 'p1', messages: [{ role: 'user', content: 'Hi' }] }]);
    const events = () => phone.ui.sent.filter((s) => s.channel === 'aether-event:ai:stream').map((s) => s.payload as { type: string; text?: string });
    await until(() => events().some((e) => e.type === 'done' || e.type === 'error'));
    expect(events().filter((e) => e.type === 'delta').map((e) => e.text).join('')).toBe('Привет, мир');
    expect(seen.find((r) => r.body)!.headers['authorization']).toBe('Bearer sk-very-secret-key');
    expect(readFileSync(phone.real('/data/aether.db')).includes('sk-very-secret-key')).toBe(false);
  });

  it('opens with a picture the user chose and sends nothing by itself', async () => {
    const page = await open('aether://settings/');
    await phone.invoke('screen:setActive', [true], page);
    phone.receive('app.command', { id: 'ai.screen' });
    const shown = await until(() => [...phone.pages.values()].find((p) => p.kind === 'window'));
    await until(() => posted('window.show').some((w) => w['id'] === shown.id && w['visible'] === true));
    expect(seen.filter((r) => r.body)).toEqual([]);
  });
});

describe('moving from the desktop', () => {
  it('opens a backup made on a computer', async () => {
    const node = (n: Partial<BookmarkNode> & Pick<BookmarkNode, 'id'>): BookmarkNode => ({ parentId: null, type: 'bookmark', title: '', url: null, position: 0, createdAt: 1_700_000_000_000, tags: [], favorite: false, ...n });
    const file = createBackup(
      {
        settings: settingsSchema.parse({ appearance: { accent: '#ff0000' }, ai: { providers: [{ id: 'home', kind: 'lmstudio', name: 'Home', baseUrl: 'http://192.168.1.20:1234/v1', model: 'm' }], activeProviderId: 'home' } }),
        hasKey: () => false,
        spaces: [],
        bookmarks: [node({ id: 'bar', type: 'folder', title: 'Bar' }), node({ id: 'b', parentId: 'bar', title: 'Example', url: 'https://example.com/' })],
        appVersion: '2.4.0',
        now: new Date(),
      },
      BACKUP_PARTS,
    );
    writeFileSync(phone.real('/tmp/from-pc.json'), serializeBackup(file));
    phone.picked = ['/tmp/from-pc.json'];
    const page = await open('aether://settings/');
    const preview = await phone.invoke<{ id: string; parts: string[] }>('backup:open', [], page);
    await phone.invoke('backup:restore', [preview.id, preview.parts], page);
    expect((await settings()).appearance.accent).toBe('#ff0000');
    expect((await settings()).ai.providers.map((p) => p.name)).toContain('Home');
    expect((await phone.invoke<BookmarkNode[]>('bookmarks:list')).some((b) => b.url === 'https://example.com/')).toBe(true);
  });

  it('makes a backup through the system sheet', async () => {
    const page = await open('aether://settings/');
    expect(await phone.invoke('backup:export', [['settings', 'bookmarks']], page)).toBe(true);
    expect(JSON.parse(phone.exported[0]!.bytes.toString())).toMatchObject({ format: 'aether-backup' });
  });

  it('syncs with a second device through a shared folder, encrypted', async () => {
    const page = await open('aether://settings/');
    const folderPath = '/folders/Sync';
    const { mkdirSync, readdirSync } = await import('node:fs');
    mkdirSync(phone.real(folderPath), { recursive: true });
    phone.picked = [folderPath];
    expect(await phone.invoke('sync:chooseFolder', [], page)).toBe(folderPath);
    await phone.invoke('bookmarks:add', [{ parentId: 'bar', title: 'Secret plan', url: 'https://plan.example/', type: 'bookmark' }]);
    await phone.invoke('sync:setup', ['a long passphrase', 'iPhone'], page);
    const files = (readdirSync(phone.real(folderPath), { recursive: true }) as string[]).filter((f) => f.includes('.'));
    expect(files).toContain('aether-sync.json');
    for (const f of files) expect(readFileSync(join(phone.real(folderPath), f), 'utf8')).not.toContain('plan.example');
  });
});
