/**
 * Many tabs and a long session in a short time: 40 tabs opened, switched through three times,
 * put to sleep and woken, then closed. Checks that nothing is left behind (pages, per-tab
 * state) and that the browser still answers. Local test pages only; no network.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';
const COUNT = 40;

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
type Snap = { tabs: { id: string; url: string; sleeping: boolean; loading: boolean }[] };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}
const liveTabPages = () => ctx.app.evaluate(({ webContents }, prefix) => webContents.getAllWebContents().filter((wc) => !wc.isDestroyed() && wc.getURL().startsWith(prefix)).length, base);

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const n = (req.url ?? '/').replace(/\D/g, '') || '0';
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><title>Page ${n}</title><h1>Page ${n}</h1><p>${'text '.repeat(2000)}</p>`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ctx = await launch();
});
test.afterAll(async () => {
  await ctx?.close();
  server?.close();
});

test(`${COUNT} tabs: open, switch, sleep, wake and close without leftovers`, async () => {
  test.setTimeout(240_000);
  const ids: string[] = [];
  for (let i = 0; i < COUNT; i++) ids.push(await call<string>('tab:create', { url: `${base}/p${i}`, activate: false }));
  await expect.poll(async () => (await call<Snap>('state:get')).tabs.filter((t) => t.url.startsWith(base) && !t.loading).length, { timeout: 60_000 }).toBe(COUNT);

  // Switch through every tab three times.
  for (let round = 0; round < 3; round++) for (const id of ids) await call('tab:activate', id);

  // The Performance page puts the inactive ones to sleep; all but the visible one go.
  await call('tab:create', { url: 'aether://performance/', activate: true });
  const perf = await tabPage(ctx.app, 'aether://performance');
  const invoke = <T,>(channel: string, ...args: unknown[]) =>
    perf.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const) as Promise<T>;
  const slept = await invoke<string[]>('perf:sleepInactive');
  expect(slept.length).toBeGreaterThanOrEqual(COUNT - 1);
  await expect.poll(liveTabPages, { timeout: 30_000 }).toBeLessThanOrEqual(1);

  // Waking brings a page back with its address.
  await call('tab:activate', ids[7]);
  await expect.poll(async () => (await call<Snap>('state:get')).tabs.find((t) => t.id === ids[7])?.sleeping, { timeout: 15_000 }).toBe(false);
  await expect.poll(async () => (await call<Snap>('state:get')).tabs.find((t) => t.id === ids[7])?.url).toBe(`${base}/p7`);

  // Close them all.
  for (const id of ids) await call('tab:close', id);
  await expect.poll(async () => (await call<Snap>('state:get')).tabs.filter((t) => t.url.startsWith(base)).length, { timeout: 30_000 }).toBe(0);
  await expect.poll(liveTabPages, { timeout: 30_000 }).toBe(0);
  const overview = await invoke<{ leakedTabState: number; unresponsive: string[]; crashed: string[] }>('perf:overview');
  expect(overview.leakedTabState).toBe(0);
  expect(overview.unresponsive).toEqual([]);
  expect(overview.crashed).toEqual([]);

  // Still answering.
  const id = await call<string>('tab:create', { url: `${base}/after`, activate: true });
  await expect.poll(async () => (await call<Snap>('state:get')).tabs.find((t) => t.id === id)?.loading, { timeout: 15_000 }).toBe(false);
});
