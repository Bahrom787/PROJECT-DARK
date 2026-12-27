/**
 * How long the screen assistant takes, and whether it leaves memory behind (npm run perf). Times
 * are from the outside: asking for a picture until it is on show, Send until the server has the
 * whole request, and reading the text. The model's own time is not part of it, the stand-in server
 * answers at once. The size of the screen is that of the display the test runs on.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { launch, tabPage, type Launched } from '../e2e/helpers';

const ROUNDS = Number(process.env['AETHER_PERF_ROUNDS'] ?? 12);
type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
let server: Server;
let ctx: Launched;
let base = '';
let bytes = 0;
let got: ((at: number) => void) | null = null;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/v1/models') return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"data":[{"id":"vl"}]}');
    if (req.method !== 'POST') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(`<title>Page</title><body style="font:18px sans-serif;margin:40px">${Array.from({ length: 24 }, (_, i) => `<p>${i + 1}. She went home early yesterday. Решите уравнение 4x = 3 и запишите ответ.</p>`).join('')}</body>`);
    bytes = 0;
    req.on('data', (c: Buffer) => (bytes += c.length));
    req.on('end', () => {
      got?.(Date.now());
      res.writeHead(200, { 'content-type': 'text/event-stream' }).end(`data: ${JSON.stringify({ choices: [{ delta: { content: '1. went' } }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ctx = await launch();
});
test.afterAll(async () => {
  await ctx?.close();
  server.closeAllConnections();
  server.close();
});

test('screen assistant', async () => {
  const call = <T>(channel: string, ...args: unknown[]) => ctx.ui.evaluate(([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const) as Promise<T>;
  const { ai } = await call<{ ai: object }>('settings:get');
  const params = { temperature: null, maxTokens: null, topP: null, contextLength: null, systemPrompt: '', stop: [], seed: null, repeatPenalty: null, topK: null, reasoningEffort: null, stream: null };
  await call('settings:replaceSection', 'ai', { ...ai, activeProviderId: 'p', providers: [{ id: 'p', kind: 'lmstudio', name: 'S', baseUrl: `${base}/v1`, model: 'vl', params, timeouts: { connectSec: 5, firstTokenSec: 30, idleSec: 30 } }] });
  await call('tab:create', { url: 'aether://settings/#screen-ai', activate: true });
  const settings = await tabPage(ctx.app, 'aether://settings/');
  await settings.evaluate(() => (globalThis as unknown as { aether: Bridge }).aether.invoke('screen:setActive', true));
  await call('tab:create', { url: `${base}/`, activate: true });
  await new Promise((r) => setTimeout(r, 1500));

  const memory = () =>
    ctx.app.evaluate(async ({ app }) => {
      const metrics = app.getAppMetrics();
      return { mainMb: Math.round(process.memoryUsage().rss / 2 ** 20), externalMb: Math.round(process.memoryUsage().external / 2 ** 20), processes: metrics.length, totalMb: Math.round(metrics.reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024) };
    });
  const shown: number[] = [];
  const sent: number[] = [];
  let after3 = await memory();
  for (let i = 0; i < ROUNDS; i++) {
    const opened = ctx.app.waitForEvent('window');
    const start = Date.now();
    await call('command:run', 'ai.screen');
    const page = await opened;
    // Looked for in every frame; a locator would look again only every half a second.
    await page.waitForFunction(() => (globalThis as unknown as { document: { querySelector: (s: string) => { complete: boolean; naturalWidth: number } | null } }).document.querySelector('[data-testid="screen-stage"] img')?.naturalWidth);
    shown.push(Date.now() - start);
    const arrived = new Promise<number>((resolve) => (got = resolve));
    const pressed = Date.now();
    await page.getByTestId('screen-send').click();
    sent.push((await arrived) - pressed);
    await expect(page.locator('[data-status="done"]')).toHaveCount(1);
    // Presses closer together than this count as one.
    await new Promise((r) => setTimeout(r, 450));
    await call('command:run', 'ai.screen');
    await expect.poll(() => ctx.app.windows().some((w) => w.url().startsWith('aether://screen'))).toBe(false);
    await new Promise((r) => setTimeout(r, 450));
    if (i === 2) after3 = await memory();
  }
  await new Promise((r) => setTimeout(r, 1500));
  const end = await memory();

  await call('command:run', 'ai.screen');
  const page = await tabPage(ctx.app, 'aether://screen');
  const reading = Date.now();
  await page.getByTestId('screen-read-text').click();
  await page.getByTestId('screen-text').waitFor({ timeout: 90_000 });
  const readMs = Date.now() - reading;
  await new Promise((r) => setTimeout(r, 1000));
  const afterReading = await memory();
  const screen = await ctx.app.evaluate(({ screen }) => screen.getPrimaryDisplay().size);
  const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const result = { screen, rounds: ROUNDS, shownMs: { median: median(shown), max: Math.max(...shown) }, sentMs: { median: median(sent), max: Math.max(...sent) }, requestKb: Math.round(bytes / 1024), readMs, after3, end, afterReading };
  writeFileSync(process.env['AETHER_PERF_SCREEN_OUT'] ?? 'perf-screen.json', JSON.stringify(result, null, 1));
  // A picture of a whole screen takes several MB; none may stay behind for each round.
  expect(end.processes).toBeLessThanOrEqual(after3.processes);
});
