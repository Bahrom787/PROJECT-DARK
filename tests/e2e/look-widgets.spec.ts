/**
 * Aether 2.1: Contour Engine, clock faces, the widget panel and Quick Access, in the real app.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';

test.beforeAll(async () => {
  server = createServer((req, res) => void res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>Site ${req.url}</title><p>${req.url}</p>`));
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
type Tab = { id: string; url: string; workspaceId: string };
type State = { tabs: Tab[]; splits: { tabIds: string[] }[]; activeWorkspaceId: string; workspaces: { id: string; name: string }[] };
const state = () => call<State>('state:get');
const css = (selector: string, prop: string) => ctx.ui.evaluate(`getComputedStyle(document.querySelector('${selector}')).${prop}`) as Promise<string>;

test('a contour preset and an element change apply at once to the browser window', async () => {
  const before = await css('[data-contour="activeTab"]', 'boxShadow');
  await call('settings:update', { appearance: { contours: { preset: 'neon' } } });
  await expect(ctx.ui.locator('html')).toHaveAttribute('data-contours', 'neon');
  await expect.poll(() => css('[data-contour="activeTab"]', 'boxShadow')).not.toBe(before);
  // The active tab glows: an outer shadow with a spread.
  expect(await css('[data-contour="activeTab"]', 'boxShadow')).toMatch(/rgba?\(.+\) 0px 0px \d+px \d+px/);
  await call('settings:update', { appearance: { contours: { elements: { sidebar: { width: 3, color: '#ff0000', radius: 20 } } } } });
  await expect.poll(() => css('[data-contour="sidebar"]', 'boxShadow')).toContain('rgba(255, 0, 0, 0.85) 0px 0px 0px 3px inset');
  expect(await css('[data-contour="sidebar"]', 'borderTopLeftRadius')).toBe('20px');
  // A gradient ring is drawn by a pseudo-element.
  await call('settings:update', { appearance: { contours: { preset: 'gradient' } } });
  await expect.poll(() => ctx.ui.evaluate(`getComputedStyle(document.querySelector('[data-contour="window"]'), '::before').backgroundImage`)).toMatch(/linear-gradient/);
  // Back to the theme's own look.
  await call('settings:update', { appearance: { contours: { preset: 'default', elements: {} } } });
  await call('settings:replaceSection', 'appearance', { ...(await call<{ appearance: Record<string, unknown> }>('settings:get')).appearance, contours: { preset: 'default', all: (await call<{ appearance: { contours: { all: unknown } } }>('settings:get')).appearance.contours.all, elements: {} } });
  await expect.poll(() => css('[data-contour="activeTab"]', 'boxShadow')).toBe(before);
});

test('Aether Studio has a Contours tab that edits one element', async () => {
  await call('tab:create', { url: 'aether://studio/' });
  const studio = await tabPage(ctx.app, 'aether://studio');
  await studio.getByRole('button', { name: 'Contours' }).click();
  await studio.getByTestId('contour-presets').locator('[data-preset="soft"]').click();
  await expect.poll(async () => (await call<{ appearance: { contours: { preset: string } } }>('settings:get')).appearance.contours.preset).toBe('soft');
  await studio.getByTestId('contour-elements').locator('[data-element="address"]').click();
  await studio.getByRole('slider', { name: 'Thickness' }).fill('4');
  await expect.poll(async () => (await call<{ appearance: { contours: { elements: Record<string, { width?: number }> } } }>('settings:get')).appearance.contours.elements['address']?.width).toBe(4);
  await expect(studio.getByRole('button', { name: 'Same as the rest' })).toBeVisible();
  await studio.getByRole('button', { name: 'Same as the rest' }).click();
  await expect.poll(async () => (await call<{ appearance: { contours: { elements: Record<string, unknown> } } }>('settings:get')).appearance.contours.elements['address']).toBeUndefined();
});

test('the new tab clock changes face and time zone', async () => {
  await call('tab:create', { url: 'aether://newtab/' });
  const page = await tabPage(ctx.app, 'aether://newtab');
  const clock = page.getByTestId('newtab-clock');
  await expect(clock).toHaveAttribute('data-face', 'digital');
  const dashboard = (await call<{ dashboard: Record<string, unknown> & { clock: Record<string, unknown> } }>('settings:get')).dashboard;
  for (const face of ['analog', 'flip', 'oled', 'glass', 'neon', 'world', 'focus']) {
    await call('settings:replaceSection', 'dashboard', { ...dashboard, clock: { ...dashboard.clock, face, timeZone: 'Asia/Tokyo', secondZone: 'Europe/London' } });
    await expect(clock).toHaveAttribute('data-face', face);
    if (face === 'world') {
      await expect(clock).toContainText('Tokyo');
      await expect(clock).toContainText('London');
    }
  }
  await call('settings:replaceSection', 'dashboard', { ...dashboard, clock: { ...dashboard.clock, face: 'digital' } });
});

test('the widget panel opens with one click, reorders, hides and keeps its note', async () => {
  await ctx.ui.getByRole('button', { name: 'Widgets', exact: true }).click();
  const panel = ctx.ui.getByTestId('widget-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('panel-clock')).toBeVisible();
  await expect(panel.getByTestId('panel-ram')).toContainText(/GB/);
  await expect(panel.getByTestId('panel-vram')).toHaveCount(0);
  await panel.getByTestId('widget-panel-edit').click();
  await panel.getByRole('button', { name: 'Move Calendar up' }).click();
  await expect.poll(async () => (await call<{ widgetPanel: { items: { type: string }[] } }>('settings:get')).widgetPanel.items[0]?.type).toBe('calendar');
  await panel.getByRole('button', { name: 'Hide Stopwatch' }).click();
  await panel.getByTestId('widget-panel-edit').click();
  await expect(panel.getByTestId('panel-stopwatch')).toHaveCount(0);
  await panel.getByRole('textbox', { name: 'Quick note' }).fill('Buy milk');
  await expect.poll(async () => (await call<{ widgetPanel: { note: string } }>('settings:get')).widgetPanel.note).toBe('Buy milk');
  // Timer
  await panel.getByTestId('panel-pomodoro').getByRole('button', { name: 'Start' }).click();
  await expect(panel.getByTestId('panel-pomodoro-time')).not.toHaveText('25:00', { timeout: 3000 });
  await ctx.ui.getByRole('button', { name: 'Widgets', exact: true }).click();
  await expect(panel).toHaveCount(0);
});

test('Quick Access pins a site, switches to its tab, opens it in Split View and in its own workspace', async () => {
  const s = await call<{ quickAccess: { enabled: boolean; items: unknown[]; groups: unknown[] } }>('settings:get');
  const url = `${base}/app`;
  await call('settings:replaceSection', 'quickAccess', { ...s.quickAccess, items: [{ id: 'q1', title: 'Test app', url, icon: 'T', color: null, groupId: null, open: 'tab', workspaceId: null }] });
  const pin = ctx.ui.getByTestId('quick-access').getByRole('button', { name: 'Test app' });
  await expect(pin).toBeVisible();
  await pin.click();
  await expect.poll(async () => (await state()).tabs.filter((t) => t.url === url).length).toBe(1);
  await pin.click();
  // A second click switches to the same tab instead of opening another.
  await expect.poll(async () => (await state()).tabs.filter((t) => t.url === url).length).toBe(1);
  await call('quick:open', 'q1', 'split');
  await expect.poll(async () => (await state()).splits.length).toBe(1);
  await call('quick:open', 'q1', 'workspace');
  await expect.poll(async () => (await state()).workspaces.some((w) => w.name === 'Test app')).toBe(true);
  const st = await state();
  const ws = st.workspaces.find((w) => w.name === 'Test app')!;
  expect(st.activeWorkspaceId).toBe(ws.id);
  expect(st.tabs.some((t) => t.workspaceId === ws.id && t.url === url)).toBe(true);
  // Refused: addresses that are not web pages.
  await expect(call('settings:replaceSection', 'quickAccess', { ...s.quickAccess, items: [{ id: 'bad', title: 'Bad', url: 'file:///etc/passwd', icon: null, color: null, groupId: null, open: 'tab', workspaceId: null }] })).rejects.toThrow();
  await expect(call('quick:open', 'missing')).rejects.toThrow();
});

test('2.3 Studio: quick changes are kept, undo and redo walk back a slider drag, a field resets, the menu stays', async () => {
  await call('settings:reset', 'appearance');
  await call('tab:create', { url: 'aether://studio/', activate: true });
  const studio = await tabPage(ctx.app, 'aether://studio');
  await studio.getByRole('button', { name: 'Colour & glass' }).click();
  const blur = studio.locator('input[type=range]').nth(1);
  // A fast drag (many changes in a row) and a type change right after: nothing is lost.
  for (const v of ['10', '20', '30', '44']) await blur.fill(v);
  await studio.getByRole('button', { name: 'Background' }).click();
  await studio.getByRole('button', { name: 'Solid' }).click();
  await expect.poll(() => call<{ appearance: { blur: number; background: { type: string; value: string } } }>('settings:get').then((s) => [s.appearance.blur, s.appearance.background.type, s.appearance.background.value])).toEqual([44, 'solid', '#101318']);

  // Undo takes back the background, then the whole blur drag in one step; redo brings it back.
  await studio.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => call<{ appearance: { background: { type: string } } }>('settings:get').then((s) => s.appearance.background.type)).toBe('shader');
  await studio.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => call<{ appearance: { blur: number } }>('settings:get').then((s) => s.appearance.blur)).not.toBe(44);
  await studio.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(() => call<{ appearance: { blur: number } }>('settings:get').then((s) => s.appearance.blur)).toBe(44);

  // The field's own reset puts the default back.
  await studio.getByRole('button', { name: 'Colour & glass' }).click();
  await studio.locator('[data-reset="blur"]').click();
  await expect.poll(() => call<{ appearance: { blur: number } }>('settings:get').then((s) => s.appearance.blur)).not.toBe(44);
  await expect(studio.locator('[data-reset="blur"]')).toHaveCount(0);

  // Even a change that leaves the menu out keeps it, so Settings stay reachable.
  await call('settings:update', { appearance: { toolbarItems: ['back'] } });
  const items = await call<{ appearance: { toolbarItems: string[] } }>('settings:get').then((s) => s.appearance.toolbarItems);
  expect(items).toEqual(expect.arrayContaining(['address', 'menu']));
  await call('settings:reset', 'appearance');
});
