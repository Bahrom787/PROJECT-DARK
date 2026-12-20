/**
 * Aether 2.1: browser modes (Gaming with Ctrl+Shift+G, Lite Mode) and the Memory Manager, in the
 * real app: what the UI draws, that each mode keeps its own look across a restart, and that the
 * Memory Manager puts background tabs to sleep but never one the user keeps awake.
 */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { realKeyPress, tabPage } from './helpers';

let server: Server;
let base = '';
const userData = mkdtempSync(join(tmpdir(), 'aether-modes-'));
let app: ElectronApplication;
let ui: Page;

async function start(): Promise<void> {
  app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, AETHER_E2E: '1' } });
  ui = await app.firstWindow();
  await ui.waitForLoadState('domcontentloaded');
}

test.beforeAll(async () => {
  server = createServer((req, res) => void res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>Page ${req.url}</title><p>${req.url}</p>`));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await start();
});

test.afterAll(async () => {
  await app?.close().catch(() => undefined);
  server.closeAllConnections();
  server.close();
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ui.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}
type Settings = { browserModes: { active: string }; appearance: { themeId: string; accent: string | null }; performance: { effectsQuality: string; lite: boolean } };
type Tab = { id: string; url: string; sleeping: boolean; keepAwake?: boolean };
const settings = () => call<Settings>('settings:get');
const tabs = async () => (await call<{ tabs: Tab[] }>('state:get')).tabs;

test('Gaming changes the look, shows the memory figures and turns off again', async () => {
  await expect(ui.getByRole('button', { name: /Browser mode: Standard/ })).toBeVisible();
  await call('mode:set', 'gaming');
  await expect.poll(async () => (await settings()).browserModes.active).toBe('gaming');
  const root = ui.locator('html');
  await expect(root).toHaveAttribute('data-effects', 'low');
  await expect(root).toHaveAttribute('data-motion', 'reduced');
  await expect.poll(() => ui.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ae-accent').trim()")).toBe('#39ff88');
  const hud = ui.getByTestId('game-hud');
  await expect(hud).toBeVisible();
  await expect(hud).toContainText(/Aether \d+[.,]\d GB/);
  await expect(hud).toContainText(/CPU \d+%/);

  // Ctrl+Shift+G: through the X server where xdotool exists, else the same command.
  if (!realKeyPress(app, 'ctrl+shift+g')) await call('command:run', 'mode.gaming');
  await expect.poll(async () => (await settings()).browserModes.active).toBe('standard');
  await expect(hud).toHaveCount(0);
  await expect(root).toHaveAttribute('data-motion', 'full');
});

test('each mode keeps its own look after a restart', async () => {
  await call('mode:set', 'coding');
  await call('settings:update', { appearance: { accent: '#ff8800' } });
  await call('mode:set', 'standard');
  expect((await settings()).appearance.accent).toBeNull();
  await call('mode:set', 'coding');
  await app.close();
  await start();
  const s = await settings();
  expect(s.browserModes.active).toBe('coding');
  expect(s.appearance.accent).toBe('#ff8800');
  expect(s.appearance.themeId).toBe('tokyo-night');
  await call('mode:set', 'standard');
  expect((await settings()).appearance.accent).toBeNull();
});

test('Lite Mode lowers the effects of the browser UI', async () => {
  await call('settings:update', { performance: { effectsQuality: 'high', lite: true } });
  await expect(ui.locator('html')).toHaveAttribute('data-effects', 'low');
  await expect(ui.getByTestId('shader-background')).toHaveCount(0);
  await call('settings:update', { performance: { lite: false } });
  await expect(ui.locator('html')).toHaveAttribute('data-effects', 'high');
});

test('the Memory Manager sleeps background tabs, except a tab kept awake', async () => {
  for (const name of ['one', 'two', 'three']) await call('tab:create', { url: `${base}/${name}` });
  await expect.poll(async () => (await tabs()).filter((t) => t.url.startsWith(base)).length).toBe(3);
  // Back to a fourth page, so the three are in the background.
  await call('tab:create', { url: `${base}/front` });
  for (const name of ['one', 'two', 'three', 'front']) await tabPage(app, `${base}/${name}`);
  const kept = (await tabs()).find((t) => t.url === `${base}/two`)!;
  await call('perf:keepAwake', kept.id, true);
  expect((await tabs()).find((t) => t.id === kept.id)?.keepAwake).toBe(true);
  // Ten minutes later in the main process: Gaming's "aggressive" preset sleeps after 5 minutes.
  await app.evaluate(() => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + 10 * 60_000;
  });
  await call('mode:set', 'gaming');
  await expect.poll(async () => (await tabs()).filter((t) => t.url.startsWith(base) && t.sleeping).map((t) => t.url).sort(), { timeout: 15_000 }).toEqual([`${base}/one`, `${base}/three`]);
  expect((await tabs()).find((t) => t.url === `${base}/front`)?.sleeping).toBe(false);
  expect((await tabs()).find((t) => t.id === kept.id)?.sleeping).toBe(false);
  await call('mode:set', 'standard');
});

test('the Performance page lists the modes and the Memory Manager', async () => {
  await call('tab:create', { url: 'aether://performance/' });
  const page = await tabPage(app, 'aether://performance');
  await expect(page.getByTestId('browser-modes').locator('[data-mode]')).toHaveCount(6);
  await page.getByTestId('browser-modes').locator('[data-mode="study"]').click();
  await expect.poll(async () => (await settings()).browserModes.active).toBe('study');
  await expect(page.getByTestId('browser-modes').locator('[data-mode="study"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('memory-tabs').getByTestId('memory-tab').first()).toBeVisible();
  await page.getByLabel('Site to keep awake').fill('example.org');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByTestId('sleep-exceptions')).toContainText('example.org');
  await page.getByTestId('browser-modes').locator('[data-mode="standard"]').click();
});
