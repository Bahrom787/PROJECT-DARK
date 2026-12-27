/**
 * Aether 2.1: Aether Shield blocks listed servers and follows site settings; downloads are
 * grouped by kind; tab mouse actions follow the settings; system shortcuts are flagged.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url?.startsWith('/file.pdf')) {
      res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="report.pdf"' });
      res.end('%PDF-1.4 test');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    // One advertising server (EasyList) and one tracker (EasyPrivacy). Shield cancels both before
    // anything leaves the computer.
    res.end(`<title>Shop</title><p>Shop</p><img src="https://pagead2.googlesyndication.com/pixel.png"><script src="https://www.googletagmanager.com/gtm.js"></script>`);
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

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}
type Tab = { id: string; url: string };
const tabs = async () => (await call<{ tabs: Tab[] }>('state:get')).tabs;
type Info = { host: string; ads: number; trackers: number; siteMode: string; recent: { host: string }[] };

test('Shield blocks an advert and a tracker, shows them, and can be turned off for the site', async () => {
  const id = await call<string>('tab:create', { url: `${base}/shop` });
  await tabPage(ctx.app, `${base}/shop`);
  await expect.poll(async () => (await call<Info>('shield:tab', id)).ads + (await call<Info>('shield:tab', id)).trackers, { timeout: 10_000 }).toBe(2);
  const info = await call<Info>('shield:tab', id);
  expect(info).toMatchObject({ ads: 1, trackers: 1, siteMode: 'default' });
  expect(info.recent.map((r) => r.host).sort()).toEqual(['pagead2.googlesyndication.com', 'www.googletagmanager.com']);
  await expect(ctx.ui.getByTestId('shield-count')).toHaveText('2');
  await ctx.ui.getByTestId('shield-button').click();
  const popover = ctx.ui.getByTestId('shield-popover');
  await expect(popover).toContainText('1 adverts and 1 trackers');
  // The box shows the saved setting, so it changes a moment after the click.
  await popover.getByLabel('Allow everything on this site').click();
  await expect.poll(async () => (await call<{ shield: { sites: Record<string, string> } }>('settings:get')).shield.sites['127.0.0.1']).toBe('off');
  await popover.getByRole('button', { name: 'Reload to apply' }).click();
  // Local pages are not on the internet, but their requests to listed servers are; with the site
  // allowed, nothing is counted after the reload.
  await expect.poll(async () => (await call<Info>('shield:tab', id)).siteMode).toBe('off');
  await new Promise((r) => setTimeout(r, 1500));
  expect((await call<Info>('shield:tab', id)).ads).toBe(0);
  await call('shield:setSite', '127.0.0.1', 'default');
});

test('Settings show the lists and accept own rules', async () => {
  await call('tab:create', { url: 'aether://settings/#shield' });
  const page = await tabPage(ctx.app, 'aether://settings');
  const status = page.getByTestId('shield-status');
  await expect(status).toContainText('domain rules in use');
  await page.getByRole('textbox', { name: 'Your own rules' }).fill('ads.mysite.example\nnot a domain');
  await expect(page.getByText('Not understood, so not applied: lines 2.')).toBeVisible();
  await expect(page.getByTestId('shield-totals')).toContainText('trackers blocked');
});

test('downloads are grouped by kind and announced when done', async () => {
  await call('tab:navigate', null, `${base}/file.pdf`);
  await expect(ctx.ui.getByText(/Downloaded report.*\.pdf/)).toBeVisible({ timeout: 15_000 });
  await call('tab:create', { url: 'aether://downloads/' });
  const page = await tabPage(ctx.app, 'aether://downloads');
  const categories = page.getByTestId('download-categories');
  await expect(categories.locator('[data-category="documents"]')).toContainText('1');
  await categories.locator('[data-category="documents"]').click();
  await expect(page.getByTestId('download-item')).toHaveCount(1);
});

test('mouse actions on tabs follow the settings', async () => {
  // Top tabs, so the empty part of the tab bar exists.
  await call('settings:update', { appearance: { tabLayout: 'top' }, tabActions: { doubleClick: 'close', emptyDoubleClick: 'newTab' } });
  const id = await call<string>('tab:create', { url: `${base}/double` });
  await tabPage(ctx.app, `${base}/double`);
  const before = (await tabs()).length;
  await ctx.ui.locator('[role="tab"]', { hasText: 'Shop' }).last().dblclick();
  await expect.poll(async () => (await tabs()).some((t) => t.id === id)).toBe(false);
  expect((await tabs()).length).toBe(before - 1);
  const strip = ctx.ui.getByTestId('tab-strip');
  // The closed tab keeps its place until it has faded out; the empty part is there after that.
  await expect(strip.getByRole('tab')).toHaveCount(before - 1);
  const box = (await strip.boundingBox())!;
  // Right after the "New tab" button, wherever the tabs before it end: two clicks on the button
  // itself would open two tabs.
  const button = (await strip.getByRole('button', { name: 'New tab' }).boundingBox())!;
  const x = button.x + button.width + 12;
  expect(x).toBeLessThan(box.x + box.width);
  await ctx.ui.mouse.dblclick(x, box.y + box.height / 2);
  await expect.poll(async () => (await tabs()).length).toBe(before);
  await call('settings:update', { appearance: { tabLayout: 'left' }, tabActions: { doubleClick: 'none' } });
});

test('the shortcut editor flags keys the system keeps', async () => {
  await call('tab:create', { url: 'aether://settings/#shortcuts' });
  const page = await tabPage(ctx.app, 'aether://settings/#shortcuts');
  await expect(page.getByRole('heading', { name: 'Mouse actions' })).toBeVisible();
  // ui.reveal is Alt+Space; on Linux the list has Ctrl+Alt+Left/Right (workspaces).
  await expect(page.getByText(/The system may keep these keys/).first()).toBeVisible();
});
