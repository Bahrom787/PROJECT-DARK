/**
 * Performance (stage 7): the effects quality setting reaches the UI, the animated background keeps
 * one WebGL context across state updates, and the Performance Center reports processes and puts
 * inactive tabs to sleep on request.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';

test.beforeAll(async () => {
  server = createServer((req, res) => void res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>Page ${req.url}</title><p>${req.url}</p>`));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ctx = await launch();
});

test.afterAll(async () => {
  await ctx?.close();
  server.closeAllConnections();
  server.close();
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}
type Canvas = { marked?: boolean; getContext: (type: 'webgl') => { isContextLost: () => boolean } | null };
type Tab = { id: string; url: string; sleeping: boolean; loading: boolean };
const tabs = async () => (await call<{ tabs: Tab[] }>('state:get')).tabs;

test('the effects quality setting changes what the browser UI draws', async () => {
  const root = ctx.ui.locator('html');
  await call('settings:update', { performance: { effectsQuality: 'off' } });
  await expect(root).toHaveAttribute('data-effects', 'off');
  await expect(ctx.ui.getByTestId('gradient-background')).toBeVisible();
  await expect(ctx.ui.getByTestId('shader-background')).toHaveCount(0);

  await call('settings:update', { performance: { effectsQuality: 'low' } });
  await expect(root).toHaveAttribute('data-effects', 'low');
  await expect(ctx.ui.getByTestId('shader-background')).toHaveCount(0);

  await call('settings:update', { performance: { effectsQuality: 'high' } });
  await expect(root).toHaveAttribute('data-effects', 'high');
});

test('the animated background keeps its canvas while the browser state changes', async () => {
  await call('settings:update', { performance: { effectsQuality: 'high' } });
  const canvas = ctx.ui.getByTestId('shader-background');
  // Without WebGL (some virtual displays) the background falls back to the gradient by design.
  const hasShader = await canvas
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hasShader, 'WebGL is not available on this display');
  await canvas.evaluate((el) => ((el as unknown as Canvas).marked = true));
  for (let n = 0; n < 4; n++) await call('tab:create', { url: `${base}/bg${n}`, activate: n % 2 === 0 });
  await expect.poll(async () => (await tabs()).filter((t) => t.url.includes('/bg') && !t.loading).length).toBe(4);
  // Same element, and its WebGL context is still alive: before the fix every state update
  // released the context, which stopped the shader and left the gradient fallback.
  await expect(canvas).toHaveCount(1);
  expect(await canvas.evaluate((el) => (el as unknown as Canvas).marked === true)).toBe(true);
  expect(await canvas.evaluate((el) => (el as unknown as Canvas).getContext('webgl')?.isContextLost())).toBe(false);
});

test('the Performance Center shows processes and puts inactive tabs to sleep', async () => {
  for (let n = 0; n < 3; n++) await call('tab:create', { url: `${base}/sleepy${n}`, activate: false });
  await expect.poll(async () => (await tabs()).filter((t) => t.url.includes('/sleepy') && !t.loading).length, { timeout: 15_000 }).toBe(3);
  await call('tab:create', { url: 'aether://performance/', activate: true });
  const page = await tabPage(ctx.app, 'aether://performance');
  const stats = page.getByTestId('perf-stats');
  await expect(stats).toContainText('Processes');
  await expect(stats).toContainText('Start-up');
  await expect(page.getByTestId('perf-tab').first()).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: 'Sleep inactive tabs now' }).click();
  await expect(page.getByTestId('perf-message')).toContainText('put to sleep');
  const after = await tabs();
  expect(after.filter((t) => t.url.includes('/sleepy')).every((t) => t.sleeping)).toBe(true);
  expect(after.find((t) => t.url.startsWith('aether://performance'))?.sleeping).toBe(false);

  // Choosing the effects quality on the page is saved like any other setting.
  await page.getByLabel('Visual effects quality').selectOption('medium');
  await expect.poll(async () => (await call<{ performance: { effectsQuality: string } }>('settings:get')).performance.effectsQuality).toBe('medium');
});
