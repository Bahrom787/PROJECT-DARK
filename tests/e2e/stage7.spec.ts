/**
 * Aether 2.0 stage 7: typed text is not lost silently, workspaces with their own start page and
 * AI choice, the weather widget (against a stand-in for Open-Meteo started by this test) and
 * the visible way out of window fullscreen. No real weather service or model is used.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let origin = '';
const weatherRequests: string[] = [];

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '';
    if (url.startsWith('/v1/search')) {
      weatherRequests.push(url);
      res.writeHead(200, { 'content-type': 'application/json' }).end(
        JSON.stringify({ results: [{ name: 'Tashkent', admin1: 'Tashkent', country: 'Uzbekistan', latitude: 41.26465, longitude: 69.21627 }] }),
      );
      return;
    }
    if (url.startsWith('/v1/forecast')) {
      weatherRequests.push(url);
      res.writeHead(200, { 'content-type': 'application/json' }).end(
        JSON.stringify({
          current: { time: '2026-12-19T17:00', temperature_2m: 3.4, apparent_temperature: 0.9, weather_code: 3, wind_speed_10m: 7.2 },
          daily: { temperature_2m_max: [6.1], temperature_2m_min: [-1.2] },
        }),
      );
      return;
    }
    if (url === '/form') {
      res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Form</title><textarea id="t"></textarea>');
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env['AETHER_TEST_WEATHER_URL'] = origin;
  ctx = await launch();
});

test.afterAll(async () => {
  await ctx?.close();
  server?.closeAllConnections();
  server?.close();
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
type Snapshot = { tabs: { id: string; url: string; workspaceId: string; sleeping: boolean }[]; workspaces: { id: string; startPage?: string | null; aiMode?: string | null; tabLayout?: string | null }[]; activeWorkspaceId: string };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}
/** Answers the next native question box with the given button (0 = first). */
async function answerDialogs(button: number): Promise<void> {
  await ctx.app.evaluate(({ dialog }, b) => {
    (dialog as unknown as { showMessageBoxSync: () => number }).showMessageBoxSync = () => b;
  }, button);
}

test('closing a tab with typed text asks first, and such a tab does not sleep', async () => {
  const id = await call<string>('tab:create', { url: `${origin}/form`, activate: true });
  const page = await tabPage(ctx.app, `${origin}/form`);
  await page.locator('#t').fill('A long answer I have not sent yet');

  // Sleeping is refused while the text is there (from the Performance page, as the user would).
  await call('tab:create', { url: 'aether://performance/', activate: true });
  const perf = await tabPage(ctx.app, 'aether://performance');
  const slept = await perf.evaluate(async (tabId) => (globalThis as unknown as { aether: Bridge }).aether.invoke('perf:sleepTab', tabId), id);
  expect(slept).toBe(false);
  await call('tab:activate', id);

  await answerDialogs(1); // Keep open
  await call('tab:close', id);
  await new Promise((r) => setTimeout(r, 1500));
  expect((await call<Snapshot>('state:get')).tabs.some((t) => t.id === id)).toBe(true);

  await answerDialogs(0); // Close anyway
  await call('tab:close', id);
  await expect.poll(async () => (await call<Snapshot>('state:get')).tabs.some((t) => t.id === id), { timeout: 10_000 }).toBe(false);
});

test('a workspace opens its own start page in new tabs and keeps its AI mode', async () => {
  await call('tab:create', { url: 'aether://settings/', activate: true });
  const settings = await tabPage(ctx.app, 'aether://settings');
  const invoke = (channel: string, ...args: unknown[]) =>
    settings.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const);
  const wsId = (await call<Snapshot>('state:get')).activeWorkspaceId;
  await invoke('workspace:update', wsId, { startPage: `${origin}/form`, aiMode: 'coding', tabLayout: 'top' });
  const ws = (await call<Snapshot>('state:get')).workspaces.find((w) => w.id === wsId);
  expect(ws).toMatchObject({ startPage: `${origin}/form`, aiMode: 'coding', tabLayout: 'top' });
  // Something that is not a web address becomes a search, never a script.
  await invoke('workspace:update', wsId, { startPage: 'javascript:alert(1)' });
  expect((await call<Snapshot>('state:get')).workspaces.find((w) => w.id === wsId)?.startPage).toMatch(/^https:\/\//);
  await invoke('workspace:update', wsId, { startPage: `${origin}/form` });

  const id = await call<string>('tab:create', {});
  await expect.poll(async () => (await call<Snapshot>('state:get')).tabs.find((t) => t.id === id)?.url).toBe(`${origin}/form`);
  // The UI shows a horizontal tab strip for this workspace.
  await expect(ctx.ui.getByRole('button', { name: 'New tab' }).first()).toBeVisible();
  await invoke('workspace:update', wsId, { startPage: null, aiMode: null, tabLayout: null });
});

test('the weather widget finds a typed city and shows its weather', async () => {
  const s = await call<{ dashboard: Record<string, unknown> & { widgets: unknown[] } }>('settings:get');
  await call('settings:replaceSection', 'dashboard', {
    ...s.dashboard,
    minimal: false,
    widgets: [{ id: 'weather', type: 'weather', x: 0, y: 0, w: 6, h: 2 }],
    weather: { place: null, units: 'celsius' },
  });
  await call('tab:create', { url: 'aether://newtab/', activate: true });
  const page = await tabPage(ctx.app, 'aether://newtab');
  await page.getByLabel('City for the weather').fill('Tashkent');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByRole('button', { name: /Tashkent, Tashkent, Uzbekistan/ }).click();
  const widget = page.getByTestId('weather');
  await expect(widget).toContainText('3°C', { timeout: 10_000 });
  await expect(widget).toContainText('Overcast');
  await expect(widget).toContainText('Open-Meteo');
  // Only the chosen place went out: its coordinates, nothing about this computer.
  const forecast = weatherRequests.find((u) => u.startsWith('/v1/forecast')) ?? '';
  expect(forecast).toContain('latitude=41.2647');
  expect(forecast).toContain('longitude=69.2163');
});

test('window fullscreen shows a button that leaves it', async () => {
  await call('command:run', 'fullscreen.window');
  await expect.poll(async () => (await call<{ window: { isFullScreen: boolean } }>('state:get')).window.isFullScreen, { timeout: 10_000 }).toBe(true);
  const exit = ctx.ui.getByRole('button', { name: 'Exit fullscreen' });
  await expect(exit).toBeVisible();
  await exit.click();
  await expect.poll(async () => (await call<{ window: { isFullScreen: boolean } }>('state:get')).window.isFullScreen, { timeout: 10_000 }).toBe(false);
});
