/**
 * Aether 2.2 Ambient AI HUD against a stand-in OpenAI-compatible server on 127.0.0.1 that writes
 * its answer slowly. The main check: the user keeps working with the page (focus, typed text,
 * selection, scroll) while the HUD shows and streams an answer. Also: the HUD's own channels,
 * moving and resizing, a picture of part of the page, and moving a chat with the answer still
 * being written to the side panel without a second request.
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';
let pageUrl = '';
const received: { model: string; messages: { role: string; content: string }[]; reasoning_effort?: string; max_tokens?: number }[] = [];

const PIECES = 24;
const PIECE_MS = 120;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'slow-model' }] }));
      return;
    }
    if (req.method === 'GET' && req.url === '/page') {
      const filler = Array.from({ length: 60 }, (_, i) => `<p>Paragraph ${i + 1} about photosynthesis and light.</p>`).join('');
      res
        .writeHead(200, { 'content-type': 'text/html' })
        .end(`<title>Study page</title><input id="field" value="chlorophyll" style="width:300px"><p id="topic">Photosynthesis turns light into chemical energy.</p>${filler}`);
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        received.push(JSON.parse(body));
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        let i = 0;
        const timer = setInterval(() => {
          if (res.destroyed) return clearInterval(timer);
          if (i < PIECES) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: `w${i} ` } }] })}\n\n`);
            i++;
            return;
          }
          clearInterval(timer);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 30, completion_tokens: PIECES } })}\n\n`);
          res.end('data: [DONE]\n\n');
        }, PIECE_MS);
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}/v1`;
  pageUrl = `http://127.0.0.1:${port}/page`;
  ctx = await launch();
});

test.afterAll(async () => {
  // Put the field back as the page wrote it, so closing the app does not ask about typed text.
  const page = ctx?.app.windows().find((p) => p.url() === pageUrl);
  await page
    ?.evaluate(() => {
      const f = (globalThis as unknown as { document: { getElementById: (id: string) => { value: string; defaultValue: string } | null } }).document.getElementById('field');
      if (f) f.value = f.defaultValue;
    })
    .catch(() => undefined);
  await ctx?.close();
  server.closeAllConnections();
  server.close();
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
/** The bits of the page's DOM the test touches (the test files are compiled without DOM types). */
interface Field {
  id: string;
  value: string;
  defaultValue: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  focus: () => void;
  setSelectionRange: (a: number, b: number) => void;
}
interface PageGlobals {
  document: { getElementById: (id: string) => Field | null; activeElement: Field | null };
  scrollY: number;
  innerWidth: number;
  scrollTo: (x: number, y: number) => void;
}
async function callOn<T>(page: Page, channel: string, ...args: unknown[]): Promise<T> {
  return (await page.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}
const call = <T>(channel: string, ...args: unknown[]) => callOn<T>(ctx.ui, channel, ...args);

/** The URL of the web contents that has the keyboard, as the main process sees it. */
const focusedUrl = () =>
  ctx.app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => !w.isDestroyed() && w.isFocused())?.getURL() ?? null);

async function pageState(page: Page) {
  return page.evaluate(() => {
    const w = globalThis as unknown as PageGlobals;
    const el = w.document.activeElement;
    return { active: el?.id || null, value: el?.value ?? null, start: el?.selectionStart ?? null, end: el?.selectionEnd ?? null, scroll: Math.round(w.scrollY) };
  });
}

test('the page keeps the keyboard, its selection and its scroll while the HUD streams an answer', async () => {
  const settings = await call<{ ai: Record<string, unknown> }>('settings:get');
  await call('settings:replaceSection', 'ai', {
    ...settings.ai,
    providers: [
      {
        id: 'local',
        kind: 'openai-compatible',
        name: 'Test server',
        baseUrl: base,
        model: 'slow-model',
        params: { temperature: null, maxTokens: null, topP: null, contextLength: null, systemPrompt: '', stop: [], seed: null, repeatPenalty: null, topK: null, reasoningEffort: null, stream: null },
        timeouts: { connectSec: 5, firstTokenSec: 30, idleSec: 30 },
      },
    ],
    activeProviderId: 'local',
  });
  await call('tab:create', { url: pageUrl, activate: true });
  const page = await tabPage(ctx.app, pageUrl);
  await page.waitForLoadState('domcontentloaded');
  await expect.poll(() => call<{ tabs: { url: string; loading: boolean }[] }>('state:get').then((s) => s.tabs.some((t) => t.url === pageUrl && !t.loading))).toBe(true);

  // The user is working on the page: typing in a field, part of it selected, scrolled down.
  await page.evaluate(() => {
    const w = globalThis as unknown as PageGlobals;
    const f = w.document.getElementById('field');
    f?.focus();
    f?.setSelectionRange(0, 11);
    w.scrollTo(0, 400);
  });
  await ctx.app.evaluate(({ BrowserWindow, webContents }, url) => {
    BrowserWindow.getAllWindows()[0]?.focus();
    webContents.getAllWebContents().find((w) => w.getURL() === url)?.focus();
  }, pageUrl);
  await expect.poll(focusedUrl).toBe(pageUrl);
  const before = await pageState(page);
  expect(before).toMatchObject({ active: 'field', start: 0, end: 11, scroll: 400 });

  // The HUD appears without taking the keyboard.
  await call('hud:toggle', false);
  const hud = await tabPage(ctx.app, 'aether://hud');
  await expect(hud.getByTestId('ai-hud')).toBeVisible();
  expect(await focusedUrl()).toBe(pageUrl);
  expect(await call<{ visible: boolean }>('hud:state')).toMatchObject({ visible: true, fullscreen: false });
  // The page was not resized: the tab still fills its area.
  const pageWidth = await page.evaluate(() => (globalThis as unknown as PageGlobals).innerWidth);

  // Explain the selection: a server on this computer, so it is sent at once.
  // The click gives the HUD the keyboard for a moment; sending hands it back to the page.
  await hud.locator('[data-action="explain"]').click();
  await expect.poll(focusedUrl).toBe(pageUrl);
  await expect.poll(() => received.length).toBe(1);
  const first = received[0]!;
  expect(first.messages.some((m) => m.content.includes('<<<BEGIN UNTRUSTED WEB PAGE>>>') && m.content.includes('chlorophyll'))).toBe(true);
  expect(first.messages[0]?.content).toMatch(/small floating window/);

  // While the answer is being written, the user goes on typing on the page.
  await expect(hud.getByTestId('hud-messages')).toContainText('w2');
  // Showing and streaming changed nothing on the page.
  expect(await pageState(page)).toMatchObject({ active: 'field', start: 0, end: 11, scroll: 400 });
  await page.keyboard.press('End');
  await page.keyboard.type(' leaf');
  const during = await pageState(page);
  expect(during.active).toBe('field');
  expect(during.value).toBe('chlorophyll leaf');
  expect(await focusedUrl()).toBe(pageUrl);
  await expect(hud.getByTestId('hud-messages')).toContainText(`w${PIECES - 1}`, { timeout: 15_000 });
  await expect(hud.getByTestId('hud-stats')).toContainText(/first token/);
  expect(await page.evaluate(() => (globalThis as unknown as PageGlobals).innerWidth)).toBe(pageWidth);

  // Typing in the HUD needs a click; after sending, the keyboard goes back to the page.
  // The test's click comes over DevTools, not from the system, so the window system's focus
  // change that follows a real click is made here; the HUD keeps it because a click came first.
  await hud.getByTestId('hud-input').click();
  await ctx.app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => w.getURL().startsWith('aether://hud'))?.focus());
  await new Promise((r) => setTimeout(r, 400));
  expect(await focusedUrl()).toMatch(/^aether:\/\/hud/);
  await hud.getByTestId('hud-input').fill('One more thing?');
  await hud.getByTestId('hud-input').press('Enter');
  await expect.poll(focusedUrl).toBe(pageUrl);
  const scrolled = during.scroll;
  expect(await pageState(page)).toMatchObject({ active: 'field', value: 'chlorophyll leaf', scroll: scrolled });
  await expect.poll(() => received.length).toBe(2);

  // Move the chat to the side panel while the answer is still being written: no new request.
  await expect(hud.getByTestId('hud-messages')).toContainText('w1');
  await hud.getByRole('button', { name: 'Continue in the side panel' }).click();
  await expect(ctx.ui.locator('[data-role="assistant"]').last()).toContainText(`w${PIECES - 1}`, { timeout: 15_000 });
  await expect(ctx.ui.locator('[data-role="user"]').last()).toContainText('One more thing?');
  expect(received.length).toBe(2);
  expect(await call<{ visible: boolean }>('hud:state')).toMatchObject({ visible: false });
});

test('the HUD moves, resizes, pins, goes full screen and only uses its own channels', async () => {
  if (!ctx.app.windows().some((p) => p.url() === pageUrl)) await call('tab:create', { url: pageUrl, activate: true });
  await tabPage(ctx.app, pageUrl);
  await call('hud:toggle', false);
  const hud = await tabPage(ctx.app, 'aether://hud');
  await expect(hud.getByTestId('ai-hud')).toBeVisible();
  const size = () => hud.evaluate(() => ({ w: (globalThis as unknown as { innerWidth: number }).innerWidth, h: (globalThis as unknown as { innerHeight: number }).innerHeight }));
  await expect.poll(size).toEqual({ w: 380, h: 440 });

  await callOn(hud, 'hud:drag', 'move', 'start', 500, 500);
  await callOn(hud, 'hud:drag', 'move', 'end', 400, 560);
  await callOn(hud, 'hud:drag', 'resize', 'start', 100, 100);
  await callOn(hud, 'hud:drag', 'resize', 'end', 60, 150);
  await expect.poll(() => call<{ hud: { offsetX: number; offsetY: number; width: number; height: number } }>('settings:get').then((s) => s.hud)).toMatchObject({ offsetX: 116, offsetY: 76, width: 420, height: 490 });
  await expect.poll(size).toEqual({ w: 420, h: 490 });

  await hud.getByRole('button', { name: 'Pin over every tab' }).click();
  await expect.poll(() => call<{ hud: { pinned: boolean } }>('settings:get').then((s) => s.hud.pinned)).toBe(true);

  await callOn(hud, 'hud:fullscreen', true);
  const pageWidth = await (await tabPage(ctx.app, pageUrl)).evaluate(() => (globalThis as unknown as PageGlobals).innerWidth);
  await expect.poll(async () => (await size()).w).toBe(pageWidth);
  await callOn(hud, 'hud:fullscreen', false);
  await expect.poll(size).toEqual({ w: 420, h: 490 });

  // A picture of part of the page, for a model that accepts pictures.
  const shot = await callOn<string | null>(hud, 'hud:capture', { x: 10, y: 10, width: 200, height: 120 });
  expect(shot).toMatch(/^data:image\/png;base64,/);
  const selection = await callOn<{ source: string; text: string }>(hud, 'hud:context', 'page');
  expect(selection.text).toContain('Photosynthesis turns light');

  // Channels outside the HUD's set are refused.
  await expect(callOn(hud, 'history:query', '', 10, 0)).rejects.toThrow(/not allowed/);
  await expect(callOn(hud, 'ai:setKey', 'local', 'x')).rejects.toThrow(/not allowed/);
  // The page under the HUD cannot reach the HUD's channels.
  const page = await tabPage(ctx.app, pageUrl);
  expect(await page.evaluate(() => typeof (globalThis as unknown as { aether?: unknown }).aether)).toBe('undefined');

  await hud.getByRole('button', { name: 'Close AI HUD' }).click();
  await expect.poll(() => call<{ visible: boolean }>('hud:state')).toMatchObject({ visible: false });
});

test('2.3: size buttons, a cut-off drag goes back, and the HUD may only change the AI section', async () => {
  if (!ctx.app.windows().some((p) => p.url() === pageUrl)) await call('tab:create', { url: pageUrl, activate: true });
  await tabPage(ctx.app, pageUrl);
  await call('hud:toggle', false);
  const hud = await tabPage(ctx.app, 'aether://hud');
  await expect(hud.getByTestId('ai-hud')).toBeVisible();
  const size = () => hud.evaluate(() => ({ w: (globalThis as unknown as { innerWidth: number }).innerWidth, h: (globalThis as unknown as { innerHeight: number }).innerHeight }));
  const hudSettings = () => call<{ hud: { size: string; offsetX: number; offsetY: number; width: number; height: number } }>('settings:get').then((s) => s.hud);

  // The size button: compact (no quick actions), then standard, then expanded.
  await callOn(hud, 'hud:update', { size: 'standard', width: 380, height: 440 });
  await hud.getByTestId('hud-size').click();
  await expect.poll(hudSettings).toMatchObject({ size: 'expanded', width: 600, height: 680 });
  await hud.getByTestId('hud-size').click();
  await expect.poll(hudSettings).toMatchObject({ size: 'compact', width: 300, height: 220 });
  await expect(hud.getByRole('toolbar', { name: 'Quick actions' })).toBeHidden();
  await hud.getByTestId('hud-size').click();
  await expect.poll(size).toEqual({ w: 380, h: 440 });

  // A drag cut off before the pointer is let go: the HUD goes back and nothing is saved.
  const before = await hudSettings();
  await callOn(hud, 'hud:drag', 'move', 'start', 500, 500);
  await callOn(hud, 'hud:drag', 'move', 'move', 300, 650);
  await callOn(hud, 'hud:drag', 'move', 'cancel', 300, 650);
  await callOn(hud, 'hud:drag', 'move', 'end', 300, 650);
  expect(await hudSettings()).toMatchObject({ offsetX: before.offsetX, offsetY: before.offsetY });
  // Resizing by the corner leaves the size buttons.
  await callOn(hud, 'hud:drag', 'resize', 'start', 100, 100);
  await callOn(hud, 'hud:drag', 'resize', 'end', 60, 130);
  await expect.poll(hudSettings).toMatchObject({ size: 'custom' });

  // The HUD may replace the AI section (connections), not any other.
  const settings = await call<{ privacy: unknown; ai: unknown }>('settings:get');
  await expect(callOn(hud, 'settings:replaceSection', 'privacy', settings.privacy)).rejects.toThrow(/HUD/);
  await callOn(hud, 'settings:replaceSection', 'ai', settings.ai);

  await hud.getByRole('button', { name: 'Close AI HUD' }).click();
  await expect.poll(() => call<{ visible: boolean }>('hud:state')).toMatchObject({ visible: false });
});

test('2.3: the AI Control Center shows the connection, its models and this computer; routing marks the answer', async () => {
  await call('tab:create', { url: 'aether://settings/#ai-center', activate: true });
  const page = await tabPage(ctx.app, 'aether://settings/');
  await expect(page.getByRole('heading', { name: 'AI Control Center' })).toBeVisible();
  // The test server is on this computer, so it is checked without a press.
  const row = page.locator('[data-provider="local"]');
  await expect(row).toContainText('Test server');
  await expect(row).toContainText('1 model');
  await expect(page.getByTestId('aicc-models')).toContainText('slow-model');
  await expect(page.getByTestId('aicc-ram')).toContainText('free of');

  // Smart Model Routing: a math question goes to the Math mode, and the answer says so.
  await page.getByRole('switch', { name: 'Smart Model Routing' }).or(page.getByLabel('Smart Model Routing')).first().click();
  await expect.poll(() => call<{ ai: { smartRouting: boolean } }>('settings:get').then((s) => s.ai.smartRouting)).toBe(true);
  await call('hud:toggle', true);
  const hud = await tabPage(ctx.app, 'aether://hud');
  await hud.getByTestId('hud-input').fill('Solve x^2 - 5x + 6 = 0');
  const before = received.length;
  await hud.getByTestId('hud-send').click();
  await expect.poll(() => received.length).toBe(before + 1);
  expect(received[before]!.messages[0]!.content).toContain('mathematics teacher');
  await expect(hud.getByTestId('ai-routed').last()).toContainText('Math');
  await hud.getByRole('button', { name: 'Stop' }).first().click().catch(() => undefined);
  await callOn(hud, 'hud:hide');
  await call('settings:update', { ai: { smartRouting: false } });
});
