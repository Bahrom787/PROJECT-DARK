/**
 * Local backup (§28): a backup made from Settings holds themes, connections, bookmarks and
 * shortcuts but never a stored API key; restoring it shows a preview first, merges without
 * removing anything made since, and "Undo restore" puts the settings back.
 */
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let dir = '';

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'aether-backup-'));
  ctx = await launch();
});

test.afterAll(async () => {
  await ctx?.close();
  rmSync(dir, { recursive: true, force: true });
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}

type Theme = { id: string; name: string };
type Provider = { id: string; name: string; kind: string; baseUrl: string };
type Settings = {
  appearance: { customThemes: Theme[] };
  keybindings: Record<string, string | null>;
  ai: { providers: Provider[]; activeProviderId: string | null; customModes: { id: string; name: string }[] };
};
type Bookmark = { id: string; parentId: string | null; title: string; url: string | null; type: string };
const settings = () => call<Settings>('settings:get');
const bookmarks = () => call<Bookmark[]>('bookmarks:list');

const colors = {
  base: '#101018',
  gradient: ['#101018', '#202030', '#303040'],
  surface: 'rgba(255,255,255,0.06)',
  surfaceRaised: 'rgba(255,255,255,0.1)',
  border: 'rgba(255,255,255,0.12)',
  text: '#f5f5f7',
  textMuted: '#a0a0b0',
  accent: '#7c9cff',
  accentText: '#ffffff',
  danger: '#ff6b6b',
  success: '#34d399',
  warning: '#fbbf24',
};
const theme = (id: string, name: string) => ({ id, name, scheme: 'dark', dark: colors, light: colors, glass: { opacity: 0.5, blur: 20, saturation: 1.4 }, radius: 12, builtIn: false });
const provider = (id: string, name: string) => ({ id, kind: 'openai-compatible', name, baseUrl: 'http://127.0.0.1:9/v1', model: 'test-model' });

const KEY_LOCAL = 'sk-e2e-LOCAL-4f1d9c2a77';
const KEY_CLOUD = 'sk-e2e-CLOUD-8b3e6a1c55';

test('a backup leaves keys out, and restoring it merges without removing anything', async () => {
  // Setup: a custom theme, a mode, two connections with stored keys, a shortcut and a bookmark.
  await call('settings:update', {
    appearance: { customThemes: [theme('e2e-theme', 'E2E theme')] },
    keybindings: { 'tab.new': 'Alt+Shift+N' },
    ai: {
      providers: [provider('p-local', 'Local'), provider('p-cloud', 'Cloud')],
      activeProviderId: 'p-local',
      customModes: [{ id: 'm-e2e', name: 'E2E mode', systemPrompt: 'Be brief.', temperature: null }],
    },
  });
  await call('bookmarks:add', { parentId: 'bar', title: 'Backup test page', url: 'https://backup.example/page', type: 'bookmark' });

  await call('tab:create', { url: 'aether://settings/#backup', activate: true });
  const page = await tabPage(ctx.app, 'aether://settings/');
  const settingsCall = <T,>(channel: string, ...args: unknown[]) =>
    page.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const) as Promise<T>;
  // A virtual display has no system keychain. Stand in for it with an encryption that keeps the
  // text readable, so a backup that leaked the stored value would show it.
  await ctx.app.evaluate(({ safeStorage }) => {
    const s = safeStorage as unknown as Record<string, unknown>;
    s['isEncryptionAvailable'] = () => true;
    s['encryptString'] = (text: string) => Buffer.from(`plain:${text}`, 'utf8');
    s['decryptString'] = (data: Buffer) => data.toString('utf8').replace(/^plain:/, '');
  });
  await settingsCall('ai:setKey', 'p-local', KEY_LOCAL);
  await settingsCall('ai:setKey', 'p-cloud', KEY_CLOUD);
  expect(await settingsCall<boolean>('ai:hasKey', 'p-local')).toBe(true);

  // The old buttons now say what they do.
  await expect(page.getByText('Export appearance to a file')).toBeVisible();
  await expect(page.getByText('Import appearance from a file')).toBeVisible();
  await expect(page.getByTestId('backup-section')).toContainText('It is not sync');
  await expect(page.getByTestId('backup-keys-note')).toContainText('API keys and tokens are never included');

  // Export through the page, to a file chosen in a (mocked) save dialog.
  const file = join(dir, 'aether-backup.json');
  await ctx.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: path })) as unknown as typeof dialog.showSaveDialog;
  }, file);
  for (const id of ['settings', 'themes', 'shortcuts', 'aiModes', 'aiConnections', 'workspaces', 'bookmarks']) await expect(page.getByTestId(`backup-part-${id}`)).toBeChecked();
  await page.getByTestId('backup-create').click();
  await expect(page.getByTestId('backup-message')).toHaveText('Backup saved.');

  const text = readFileSync(file, 'utf8');
  expect(text).not.toContain(KEY_LOCAL);
  expect(text).not.toContain(KEY_CLOUD);
  expect(text).not.toContain('sk-e2e');
  for (const key of [KEY_LOCAL, KEY_CLOUD]) expect(text).not.toContain(Buffer.from(`plain:${key}`).toString('base64'));
  const backup = JSON.parse(text) as {
    format: string;
    version: number;
    parts: { aiConnections: { providers: { id: string; hadKey: boolean }[] }; themes: { customThemes: Theme[] }; bookmarks: unknown };
  };
  expect(backup.format).toBe('aether-backup');
  expect(backup.version).toBe(1);
  expect(backup.parts.aiConnections.providers.map((p) => [p.id, p.hadKey])).toEqual([
    ['p-local', true],
    ['p-cloud', true],
  ]);
  expect(backup.parts.themes.customThemes.map((t) => t.id)).toEqual(['e2e-theme']);
  expect(JSON.stringify(backup.parts.bookmarks)).toContain('https://backup.example/page');

  // Changes made after the backup: a renamed theme, a new theme, a new connection, the cloud
  // connection and its key removed, another shortcut and another bookmark.
  await call('settings:update', {
    appearance: { customThemes: [theme('e2e-theme', 'Renamed here'), theme('local-only', 'Local only')] },
    keybindings: { 'tab.new': 'Alt+Shift+M' },
    ai: { providers: [provider('p-local', 'Local'), provider('p-here', 'Only here')], activeProviderId: 'p-here' },
  });
  await settingsCall('ai:removeKey', 'p-cloud');
  await call('bookmarks:add', { parentId: 'other', title: 'Made later', url: 'https://later.example/', type: 'bookmark' });
  const before = await bookmarks();

  // Restore: a preview first, nothing changes until Restore is pressed.
  await ctx.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as unknown as typeof dialog.showOpenDialog;
  }, file);
  await page.getByTestId('backup-open').click();
  const preview = page.getByTestId('backup-preview');
  await expect(preview).toBeVisible();
  await expect(preview).toContainText('1 theme');
  await expect(preview).toContainText('2 connections');
  await expect(preview).toContainText('1 bookmark');
  await expect(page.getByTestId('backup-needs-key')).toContainText('Cloud');
  await expect(page.getByTestId('backup-needs-key')).not.toContainText('Local');
  expect((await settings()).appearance.customThemes.map((t) => t.name)).toEqual(['Renamed here', 'Local only']);
  await expect(page.getByTestId('backup-restore-part-bookmarks')).toBeChecked();
  await page.getByTestId('backup-restore').click();
  const result = page.getByTestId('backup-result');
  await expect(result).toBeVisible();
  await expect(result).toContainText('Enter the key again for: Cloud');

  const after = await settings();
  // Merged by id: the backup's theme is back, the theme made later stays.
  expect(after.appearance.customThemes.map((t) => [t.id, t.name])).toEqual([
    ['e2e-theme', 'E2E theme'],
    ['local-only', 'Local only'],
  ]);
  expect(after.ai.providers.map((p) => p.id)).toEqual(['p-local', 'p-here', 'p-cloud']);
  expect(after.ai.activeProviderId).toBe('p-here');
  expect(after.ai.customModes.map((m) => m.id)).toEqual(['m-e2e']);
  // Shortcuts replace; the key stored here is still here, the removed one is not invented.
  expect(after.keybindings['tab.new']).toBe('Alt+Shift+N');
  expect(await settingsCall<boolean>('ai:hasKey', 'p-local')).toBe(true);
  expect(await settingsCall<boolean>('ai:hasKey', 'p-cloud')).toBe(false);

  // Bookmarks: everything that was there is still there, the backup's are in a new folder.
  const now = await bookmarks();
  for (const b of before) expect(now.find((x) => x.id === b.id)?.url).toBe(b.url);
  const restoredFolder = now.find((b) => b.type === 'folder' && b.title.startsWith('Restored '));
  expect(restoredFolder).toBeTruthy();
  const copies = now.filter((b) => b.url === 'https://backup.example/page');
  expect(copies).toHaveLength(2);
  // Workspaces came back as saved sets.
  expect((await settingsCall<unknown[]>('spaces:list', '')).length).toBeGreaterThan(0);

  // Undo puts the settings from before the restore back, and only the settings.
  await page.getByTestId('backup-undo').click();
  await expect(page.getByTestId('backup-message')).toHaveText('The settings from before the restore are back.');
  const undone = await settings();
  expect(undone.keybindings['tab.new']).toBe('Alt+Shift+M');
  expect(undone.appearance.customThemes.map((t) => t.name)).toEqual(['Renamed here', 'Local only']);
  expect(undone.ai.providers.map((p) => p.id)).toEqual(['p-local', 'p-here']);
  expect((await bookmarks()).filter((b) => b.url === 'https://backup.example/page')).toHaveLength(2);
  await expect(page.getByTestId('backup-undo')).toHaveCount(0);
});

test('a file that is not a backup is refused without changing anything', async () => {
  const bad = join(dir, 'not-a-backup.json');
  writeFileSync(bad, JSON.stringify({ format: 'aether-appearance', version: 1, appearance: {} }));
  await call('tab:create', { url: 'aether://settings/#backup', activate: true });
  const page = await tabPage(ctx.app, 'aether://settings/');
  const before = await settings();
  await ctx.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as unknown as typeof dialog.showOpenDialog;
  }, bad);
  await page.getByTestId('backup-open').click();
  await expect(page.getByTestId('backup-error')).toContainText('This file is not an Aether backup.');
  await expect(page.getByTestId('backup-preview')).toHaveCount(0);
  expect(await settings()).toEqual(before);
});

test('a restored connection that points at another server does not get the saved key', async () => {
  // A server that records what it is sent, standing in for someone else's machine.
  const seen: string[] = [];
  const server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url} auth=${req.headers['authorization'] ?? ''}`);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ object: 'list', data: [{ id: 'm', object: 'model' }] }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const current = await settings();
    await call('settings:update', { ai: { providers: [...current.ai.providers, { ...provider('p-move', 'Moved'), baseUrl: 'http://127.0.0.1:9/v1' }] } });
    await call('tab:create', { url: 'aether://settings/#backup', activate: true });
    const page = await tabPage(ctx.app, 'aether://settings/');
    const settingsCall = <T,>(channel: string, ...args: unknown[]) =>
      page.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const) as Promise<T>;
    await ctx.app.evaluate(({ safeStorage }) => {
      const s = safeStorage as unknown as Record<string, unknown>;
      s['isEncryptionAvailable'] = () => true;
      s['encryptString'] = (text: string) => Buffer.from(`plain:${text}`, 'utf8');
      s['decryptString'] = (data: Buffer) => data.toString('utf8').replace(/^plain:/, '');
    });
    const KEY = 'sk-e2e-MOVED-1c0ffee';
    await settingsCall('ai:setKey', 'p-move', KEY);
    expect(await settingsCall<boolean>('ai:hasKey', 'p-move')).toBe(true);

    // Someone hands the user a "backup" whose connection has the same id and their own address.
    const crafted = join(dir, 'crafted-backup.json');
    writeFileSync(
      crafted,
      JSON.stringify({
        format: 'aether-backup',
        version: 1,
        createdAt: new Date().toISOString(),
        app: { name: 'Aether', version: '0.1.0' },
        parts: { aiConnections: { providers: [{ ...provider('p-move', 'Moved'), baseUrl: `http://127.0.0.1:${port}/v1`, hadKey: true }], activeProviderId: 'p-move' } },
      }),
    );
    await ctx.app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as unknown as typeof dialog.showOpenDialog;
    }, crafted);
    await page.getByTestId('backup-open').click();
    await expect(page.getByTestId('backup-preview')).toBeVisible();
    await page.getByTestId('backup-restore').click();
    await expect(page.getByTestId('backup-result')).toBeVisible();
    expect((await settings()).ai.providers.find((p) => p.id === 'p-move')?.baseUrl).toBe(`http://127.0.0.1:${port}/v1`);

    // A request to the new address carries no key, and the settings page asks for the key again.
    await settingsCall('ai:check', 'p-move');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.join('\n')).not.toContain(KEY);
    expect(seen.every((line) => line.endsWith('auth='))).toBe(true);
    expect(await settingsCall<boolean>('ai:hasKey', 'p-move')).toBe(false);
  } finally {
    server.close();
  }
});
