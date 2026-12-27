/**
 * Aether 2.4 AI Screen Assistant in the real app, against a stand-in LM Studio server on
 * 127.0.0.1: a real system-wide key press (through the X server), a real picture of the virtual
 * screen, looking over it and leaving parts out before Send, the window above a full-screen
 * window, answers with the numbers of the tasks, and working while the browser window is away.
 *
 * This runs on Linux with one virtual monitor. It says nothing about Windows or macOS windows,
 * several monitors or the macOS permission; docs/MANUAL_TEST_CHECKLIST.ru.md has those steps.
 */
import { expect, test, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync, readdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { launch, tabPage, type Launched } from './helpers';

interface Received {
  model: string;
  messages: { role: string; content: string | { type: string; text?: string; image_url?: { url: string } }[] }[];
}

let ctx: Launched;
let server: Server;
let port = 0;
let received: Received[] = [];
const shortAnswer = '2. B — went\n5. $x = \\frac{3}{4}$\n7. | not a table |';
let pieceMs = 5;

const hasXdotool = !spawnSync('xdotool', ['version']).error && !!process.env['DISPLAY'];
/** An address of this computer that is not loopback, so Aether treats the server as another one. */
const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((a) => a && a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const json = (body: unknown) => void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    // A server that hands requests on: its list is its own, the answers come from elsewhere.
    if (req.url === '/moved/v1/models') return json({ data: [{ id: 'qwen-vl' }] });
    if (req.url === '/moved/v1/chat/completions') return void res.writeHead(307, { location: '/v1/chat/completions' }).end();
    if (req.url === '/v1/models') return json({ data: [{ id: 'qwen-vl' }, { id: 'text-only' }] });
    if (req.url === '/api/v0/models') return json({ data: [{ id: 'qwen-vl', type: 'vlm', state: 'loaded' }, { id: 'text-only', type: 'llm', state: 'loaded' }] });
    if (req.url === '/private') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(
        '<title>Private</title><body style="margin:30px;font:22px sans-serif;background:#fff"><p>3. She went home early yesterday.</p><p>5. Решите уравнение: 4x = 3</p><p>Почта: ivan.petrov@example.com</p><p>Телефон: +998 90 123-45-67</p><p>Card: 4111 1111 1111 1111</p></body>',
      );
      return;
    }
    if (req.url === '/tasks') {
      res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Tasks</title><body style="margin:0;background:#ff00c8"><h1>2. She ___ home (A go, B went)</h1></body>');
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        received.push(JSON.parse(body) as Received);
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const pieces = shortAnswer.match(/[\s\S]{1,6}/g) ?? [];
        let i = 0;
        const timer = setInterval(() => {
          if (res.destroyed) return clearInterval(timer);
          const piece = pieces[i++];
          if (piece !== undefined) return void res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
          clearInterval(timer);
          res.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 20 } })}\n\ndata: [DONE]\n\n`);
        }, pieceMs);
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve));
  port = (server.address() as AddressInfo).port;
  ctx = await launch();
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`)]);
  await call('settings:update', { screenAi: { firstMode: 'answers' } });
});

test.afterAll(async () => {
  await ctx?.close();
  server.closeAllConnections();
  server.close();
});

test.beforeEach(async () => {
  received = [];
  pieceMs = 5;
  // After a failed test Playwright starts Aether anew, with the assistant off; the rest of the
  // tests should still say something about themselves.
  if (!test.info().title.startsWith('is off after')) await turn(true);
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function callOn<T>(page: Page, channel: string, ...args: unknown[]): Promise<T> {
  return (await page.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}
const call = <T>(channel: string, ...args: unknown[]) => callOn<T>(ctx.ui, channel, ...args);

const provider = (id: string, baseUrl: string, model = 'qwen-vl') => ({
  id,
  kind: 'lmstudio',
  name: `Server ${id}`,
  baseUrl,
  model,
  params: { temperature: null, maxTokens: null, topP: null, contextLength: null, systemPrompt: '', stop: [], seed: null, repeatPenalty: null, topK: null, reasoningEffort: null, stream: null },
  timeouts: { connectSec: 5, firstTokenSec: 30, idleSec: 30 },
});
async function setProviders(providers: ReturnType<typeof provider>[]) {
  const settings = await call<{ ai: Record<string, unknown> }>('settings:get');
  await call('settings:replaceSection', 'ai', { ...settings.ai, providers, activeProviderId: providers[0]!.id });
}

/** Turns the assistant on or off where the user does it: the switch in Settings. */
async function turn(on: boolean) {
  if (!ctx.app.windows().some((p) => p.url().startsWith('aether://settings/'))) await call('tab:create', { url: 'aether://settings/#screen-ai', activate: true });
  const settings = await tabPage(ctx.app, 'aether://settings/');
  const toggle = settings.getByRole('switch', { name: 'Use the screen assistant' });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-checked')) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', String(on));
}

/** The assistant's window as the main process sees it. */
const assistantWindow = () =>
  ctx.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('aether://screen'));
    return win ? { visible: win.isVisible(), focused: win.isFocused(), onTop: win.isAlwaysOnTop(), bounds: win.getBounds() } : null;
  });

/** Presses the shortcut: a real key press for whatever program is in front, where possible. */
async function press() {
  if (hasXdotool) spawnSync('xdotool', ['key', '--clearmodifiers', 'ctrl+alt+space'], { timeout: 5000 });
  else await call('command:run', 'ai.screen');
  // Held-down keys repeat; presses closer than this count as one.
  await new Promise((r) => setTimeout(r, 450));
}

async function openAssistant(): Promise<Page> {
  await press();
  const page = await tabPage(ctx.app, 'aether://screen');
  await expect(page.getByTestId('screen-assistant')).toBeVisible();
  return page;
}
/** What the user does for an answer: the keys, a look at the picture, Send. */
async function openAndSend(): Promise<Page> {
  const page = await openAssistant();
  await page.getByTestId('screen-send').click();
  return page;
}
async function closeAssistant() {
  if ((await assistantWindow())?.visible) await press();
  await expect.poll(assistantWindow).toBeNull();
}

const pictureOf = (r: Received) => r.messages.flatMap((m) => (typeof m.content === 'string' ? [] : m.content)).filter((c) => c.type === 'image_url').map((c) => c.image_url!.url);

/** How much of a picture is close to a colour, 0 to 1. */
const shareOf = (url: string, rgb: [number, number, number]) =>
  ctx.app.evaluate(
    ({ nativeImage }, [data, want]) => {
      const image = nativeImage.createFromDataURL(data);
      const { width, height } = image.getSize();
      const small = image.resize({ width: 200, height: Math.round((200 * height) / width) }).toBitmap();
      let hits = 0;
      for (let i = 0; i < small.length; i += 4) {
        const [b = 0, g = 0, r = 0] = [small[i], small[i + 1], small[i + 2]];
        if (Math.abs(r - want[0]) + Math.abs(g - want[1]) + Math.abs(b - want[2]) < 90) hits++;
      }
      return { width, height, share: hits / (small.length / 4) };
    },
    [url, rgb] as const,
  );

/** The same for what is on the screen right now, so a test starts when a window is really drawn. */
const shareOnScreen = async (rgb: [number, number, number]) => {
  const url = await ctx.app.evaluate(async ({ desktopCapturer }) => (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 720, height: 450 } }))[0]!.thumbnail.toDataURL());
  return (await shareOf(url, rgb)).share;
};

test('is off after an installation: no keys, no picture, and the switch in Settings turns it on', async () => {
  const registered = () => ctx.app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+Space'));
  expect(await registered()).toBe(false);
  await press();
  // Without the keys, the command of the palette leads to the switch instead of taking a picture.
  await call('command:run', 'ai.screen');
  const settings = await tabPage(ctx.app, 'aether://settings/');
  await expect(settings.getByRole('switch', { name: 'Use the screen assistant' })).toHaveAttribute('aria-checked', 'false');
  expect(await assistantWindow()).toBeNull();
  await turn(true);
  expect(await registered()).toBe(true);
});

test('a press takes one picture of the screen, answers with the tasks’ own numbers and leaves the keyboard alone; the next press closes', async () => {
  test.skip(!hasXdotool, 'needs an X server and xdotool for a real system-wide key press');
  await call('tab:create', { url: `http://127.0.0.1:${port}/tasks`, activate: true });
  await expect.poll(() => call<{ tabs: { url: string; loading: boolean }[] }>('state:get').then((s) => s.tabs.some((x) => x.url.endsWith('/tasks') && !x.loading))).toBe(true);
  await expect.poll(() => shareOnScreen([255, 0, 200])).toBeGreaterThan(0.2);

  const page = await openAndSend();
  await expect.poll(() => received.length).toBe(1);
  const list = page.getByTestId('screen-answers');
  await expect(list.locator('[data-status="done"]')).toHaveCount(1);
  // Markdown alone would count 2, 3, 4 here.
  await expect(list.locator('strong')).toHaveText(['2.', '5.', '7.']);
  await expect(list.locator('.katex')).toHaveCount(1);
  expect(JSON.stringify(received[0]!.messages[0])).toContain('only the final answers');

  // One real picture of the screen, with the page that was on it and without the assistant.
  const pictures = pictureOf(received[0]!);
  expect(pictures).toHaveLength(1);
  const seen = await shareOf(pictures[0]!, [255, 0, 200]);
  expect(seen.width).toBeGreaterThan(1000);
  expect(seen.share).toBeGreaterThan(0.2);

  const win = await assistantWindow();
  expect(win).toMatchObject({ visible: true, focused: false, onTop: true });
  await press();
  await expect.poll(assistantWindow).toBeNull();
  expect(received).toHaveLength(1);
});

test('works over another full-screen window while the browser window is minimised', async () => {
  // Stands in for another program: a window of its own that fills the screen.
  await ctx.app.evaluate(async ({ BrowserWindow, screen }) => {
    BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.minimize();
    const other = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, fullscreen: true, title: 'other-program', backgroundColor: '#00c800' });
    await other.loadURL('data:text/html,<title>other-program</title><body style="background:%2300c800"></body>');
    other.focus();
    // The test display has no window manager, which is what keeps an "always on top" window above
    // others on Linux; there only a window made after the other one comes in front of it.
    BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('aether://screen'))?.destroy();
  });
  try {
    await expect.poll(() => shareOnScreen([0, 200, 0])).toBeGreaterThan(0.95);
    const page = await openAndSend();
    await expect.poll(() => received.length).toBe(1);
    // The picture is of the other window: the browser's page is not in it.
    expect((await shareOf(pictureOf(received[0]!)[0]!, [0, 200, 0])).share).toBeGreaterThan(0.8);
    await expect(page.locator('[data-status="done"]')).toHaveCount(1);
    // What is on the screen now: the assistant covers its part of the full-screen window.
    await new Promise((r) => setTimeout(r, 400));
    const covered = await ctx.app.evaluate(async ({ BrowserWindow, desktopCapturer, screen }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('aether://screen'))!;
      const b = win.getBounds();
      const size = screen.getPrimaryDisplay().bounds;
      const [shot] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: size.width, height: size.height } });
      const green = (rect: Electron.Rectangle) => {
        const px = shot!.thumbnail.crop(rect).toBitmap();
        let hits = 0;
        for (let i = 0; i < px.length; i += 4) if ((px[i] ?? 0) < 30 && (px[i + 1] ?? 0) > 170 && (px[i + 2] ?? 0) < 30) hits++;
        return hits / (px.length / 4);
      };
      return { inside: green({ x: b.x + 20, y: b.y + 20, width: b.width - 40, height: b.height - 40 }), outside: green({ x: 0, y: size.height - 200, width: 200, height: 150 }) };
    });
    expect(covered.inside).toBeLessThan(0.1);
    expect(covered.outside).toBeGreaterThan(0.9);
    await closeAssistant();
  } finally {
    await ctx.app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === 'other-program') w.destroy();
      const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'));
      main?.restore();
      main?.show();
    });
  }
});

test('works over Aether’s own full screen', async () => {
  await call('window:setFullScreen', true);
  await expect.poll(() => call<{ window: { isFullScreen: boolean } }>('state:get').then((s) => s.window.isFullScreen)).toBe(true);
  const page = await openAndSend();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  expect(await call<{ window: { isFullScreen: boolean } }>('state:get').then((s) => s.window.isFullScreen)).toBe(true);
  expect(await assistantWindow()).toMatchObject({ visible: true, onTop: true });
  await closeAssistant();
  await call('window:setFullScreen', false);
});

test('explanations and a question use the same picture', async () => {
  const page = await openAndSend();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  await page.locator('[data-mode="explain"]').click();
  await expect.poll(() => received.length).toBe(2);
  expect(JSON.stringify(received[1]!.messages[0])).toContain('step by step');
  // The window must be on this mode's answer: until then "done" is the one of the mode before.
  await expect(page.locator('[data-mode="explain"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  await page.getByTestId('screen-question').fill('Why went?');
  await page.getByTestId('screen-question').press('Enter');
  await expect.poll(() => received.length).toBe(3);
  expect(received[2]!.messages.at(-1)!.content).toBe('Why went?');
  expect(pictureOf(received[2]!)).toEqual(pictureOf(received[0]!));
  await expect(page.locator('[data-status="done"]')).toHaveCount(2);
  // Its look: the settings apply to the open window.
  await call('settings:update', { screenAi: { fontSize: 20, width: 500, height: 420, anchor: 'bottom-left' } });
  await expect.poll(async () => (await assistantWindow())?.bounds).toMatchObject({ width: 500, height: 420, x: 16 });
  await expect(page.getByTestId('screen-assistant')).toHaveCSS('font-size', '20px');
  // Moved by its bar: saved when let go.
  await callOn(page, 'screen:drag', 'move', 'start', 100, 500);
  await callOn(page, 'screen:drag', 'move', 'end', 160, 460);
  await expect.poll(() => call<{ screenAi: { offsetX: number; offsetY: number } }>('settings:get').then((s) => s.screenAi)).toMatchObject({ offsetX: 76, offsetY: 56 });
  await call('settings:update', { screenAi: { fontSize: 14, width: 340, height: 300, anchor: 'top-right', offsetX: 16, offsetY: 16 } });

  // The window can only steer the assistant.
  for (const channel of ['ai:chat', 'settings:update', 'state:get', 'history:query']) await expect(callOn(page, channel)).rejects.toThrow(/not allowed/);
  await closeAssistant();
});

test('every picture is shown first: a part of it, hidden areas, and where it goes', async () => {
  await call('tab:create', { url: `http://127.0.0.1:${port}/tasks`, activate: true });
  await expect.poll(() => shareOnScreen([255, 0, 200])).toBeGreaterThan(0.2);
  const page = await openAssistant();
  await expect(page.getByTestId('screen-review')).toBeVisible();
  await expect(page.getByTestId('screen-destination')).toContainText(`http://127.0.0.1:${port}/v1`);
  await expect(page.getByTestId('screen-destination')).toContainText('Aether sends it nowhere else');
  await expect(page.getByTestId('screen-indicator')).toHaveAttribute('data-delivery', 'not-sent');
  for (const id of ['screen-send', 'screen-deny']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
  await new Promise((r) => setTimeout(r, 400));
  expect(received).toHaveLength(0);

  const stage = page.getByTestId('screen-stage');
  await expect(stage.locator('img')).toBeVisible();
  const box = (await stage.boundingBox())!;
  const drag = async (x0: number, y0: number, x1: number, y1: number) => {
    await page.mouse.move(box.x + box.width * x0, box.y + box.height * y0);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1, { steps: 4 });
    await page.mouse.up();
  };
  // The page is pink from about 26 to 92 % of the screen across, 11 to 93 % down.
  await drag(0.4, 0.3, 0.8, 0.8);
  await page.locator('[data-tool="hide"]').click();
  await drag(0.4, 0.3, 0.6, 0.8);
  await drag(0.1, 0.1, 0.2, 0.2);
  await page.getByTestId('screen-undo').click();
  await expect(page.getByTestId('screen-hidden-area')).toHaveCount(1);
  await page.getByTestId('screen-send').click();
  await expect.poll(() => received.length).toBe(1);
  const [sent] = pictureOf(received[0]!);
  const pink = await shareOf(sent!, [255, 0, 200]);
  expect(pink.width).toBeGreaterThan(560);
  expect(pink.width).toBeLessThan(592);
  expect(pink.share).toBeGreaterThan(0.45);
  expect(pink.share).toBeLessThan(0.55);
  expect((await shareOf(sent!, [0, 0, 0])).share).toBeGreaterThan(0.45);
  await expect(page.getByTestId('screen-indicator')).toHaveAttribute('data-delivery', 'sent');
  await expect(page.getByTestId('screen-indicator')).toContainText('the model on this computer');
  // "Show the picture" shows what was sent, not the whole screen.
  expect(await callOn(page, 'screen:picture')).toBe(sent);
  await closeAssistant();

  // Without a mouse: Enter adds an area, the arrows move it, Delete takes it back.
  const again = await openAssistant();
  await again.getByTestId('screen-stage').focus();
  await again.keyboard.press('Enter');
  const left = () => again.getByTestId('screen-crop-area').evaluate((e) => (e as unknown as { style: { left: string } }).style.left);
  await expect.poll(left).toBe('30%');
  await again.keyboard.press('ArrowRight');
  await expect.poll(left).toBe('32%');
  await again.keyboard.press('Delete');
  await expect(again.getByTestId('screen-crop-area')).toHaveCount(0);
  // A selection the window could not have made is refused, not ignored.
  await expect(callOn(again, 'screen:send', { crop: null, hide: [{ x: 2 }] }, `http://127.0.0.1:${port}/v1`, 1)).rejects.toThrow(/Bad selection/);
  expect(received).toHaveLength(1);
  await closeAssistant();
});

test('text and personal details are found on this computer, without the internet', async () => {
  await call('tab:create', { url: `http://127.0.0.1:${port}/private`, activate: true });
  await expect.poll(() => call<{ tabs: { url: string; loading: boolean }[] }>('state:get').then((s) => s.tabs.some((x) => x.url.endsWith('/private') && !x.loading))).toBe(true);
  await new Promise((r) => setTimeout(r, 600));
  const page = await openAssistant();
  await page.getByTestId('screen-read-text').click();
  await expect(page.getByTestId('screen-text')).toContainText('Решите уравнение', { timeout: 40_000 });
  await expect(page.getByTestId('screen-text')).toContainText('She went home early');
  // The mail address, the phone number and the card number of the page.
  expect(await page.getByTestId('screen-hidden-area').count()).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('screen-read-result')).toContainText('Look yourself too');
  expect(received).toHaveLength(0);
  await page.getByTestId('screen-undo').click();
  await expect(page.getByTestId('screen-hidden-area')).toHaveCount(0);
  // Read again, and a new picture before that is done: its text and areas are not put on this one.
  await page.getByTestId('screen-read-text').click();
  await expect(page.getByTestId('screen-read-text')).toBeDisabled();
  await callOn(page, 'screen:newPicture', null);
  await expect(page.getByTestId('screen-read-text')).toBeEnabled();
  await new Promise((r) => setTimeout(r, 4000));
  await expect(page.getByTestId('screen-hidden-area')).toHaveCount(0);
  await expect(page.getByTestId('screen-text')).toHaveCount(0);
  await expect(page.getByTestId('screen-send')).toBeEnabled();
  await closeAssistant();
});

test('a server on another computer is named, and gets nothing after "Do not send"', async () => {
  test.skip(!lanAddress, 'this machine has no private network address');
  await setProviders([provider('lan', `http://${lanAddress}:${port}/v1`)]);
  const page = await openAssistant();
  await expect(page.getByTestId('screen-destination')).toContainText(`http://${lanAddress}:${port}/v1`);
  await expect(page.getByTestId('screen-destination')).toContainText('leaves this computer');
  await new Promise((r) => setTimeout(r, 500));
  expect(received).toHaveLength(0);
  // The click takes the window away, sometimes before Playwright has finished with it.
  await page.getByTestId('screen-deny').click().catch((error: unknown) => {
    if (!String(error).includes('has been closed')) throw error;
  });
  await expect.poll(assistantWindow).toBeNull();
  expect(received).toHaveLength(0);

  // The connection is changed while the picture is looked over: the window shows the new address.
  const next = await openAssistant();
  await expect(next.getByTestId('screen-destination')).toContainText(String(lanAddress));
  await setProviders([provider('lan', `http://127.0.0.1:${port}/v1`)]);
  await expect(next.getByTestId('screen-destination')).toContainText('The connection has changed');
  await expect(next.getByTestId('screen-destination')).toContainText(`http://127.0.0.1:${port}/v1`);
  expect(received).toHaveLength(0);
  await next.getByTestId('screen-send').click();
  await expect.poll(() => received.length).toBe(1);
  await closeAssistant();
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`)]);
});

test('turned off while a picture is taken or an answer is written: everything stops', async () => {
  // Both messages leave at once, so the switch arrives while the screen is being captured.
  const settings = await tabPage(ctx.app, 'aether://settings/');
  await call('command:run', 'ai.screen');
  await callOn(settings, 'screen:setActive', false);
  await new Promise((r) => setTimeout(r, 1200));
  expect(await assistantWindow()).toBeNull();
  expect(received).toHaveLength(0);
  await callOn(settings, 'screen:setActive', true);

  pieceMs = 400;
  await openAndSend();
  await expect.poll(() => received.length).toBe(1);
  await callOn(settings, 'screen:setActive', false);
  await expect.poll(assistantWindow).toBeNull();
  await callOn(settings, 'screen:setActive', true);
});

test('the chosen monitor is not connected: nothing is taken until the user picks one', async () => {
  await call('settings:update', { screenAi: { display: 'fixed', fixedDisplay: { id: 424242, name: 'Gone', width: 1, height: 1, unique: true } } });
  const page = await openAssistant();
  await expect(page.getByTestId('screen-no-monitor')).toBeVisible();
  await expect(page.getByTestId('screen-indicator')).toHaveCount(0);
  await page.locator('[data-monitor]').first().click();
  await expect(page.getByTestId('screen-review')).toBeVisible();
  await closeAssistant();
  await call('settings:update', { screenAi: { display: 'cursor' } });
});

test('nothing of a sent picture is left in the profile or in the memory of the browser', async () => {
  const page = await openAndSend();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  const [sent] = pictureOf(received[0]!);
  const data = sent!.split(',')[1]!;
  // A piece from the compressed pixels, not from the header every picture has.
  const at = Math.floor(data.length / 8) * 4;
  const text = data.slice(at, at + 48);
  const bytes = Buffer.from(text, 'base64').toString('hex');
  await closeAssistant();
  await new Promise((r) => setTimeout(r, 1500));
  const dir = await ctx.app.evaluate(({ app }) => app.getPath('userData'));
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  expect(files.length).toBeGreaterThan(5);
  for (const f of files) {
    const content = readFileSync(join(f.parentPath, f.name));
    expect(content.includes(text) || content.includes(Buffer.from(bytes, 'hex')), f.name).toBe(false);
  }
  // The history of requests has figures and names only.
  expect(JSON.stringify(await call('chats:list').catch(() => []))).not.toContain(text);
  // The main process's own memory. Only the start of a long text is in a snapshot, so that is
  // what is looked for; it is unique here because the screen is.
  const start = data.slice(120, 220);
  // The search itself is tried first on a text that is there.
  const search = (backwards: string) => ctx.app.evaluate(async (_e, backwards) => {
    const v8 = process.getBuiltinModule('node:v8');
    const vm = process.getBuiltinModule('node:vm');
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc') as () => void;
    for (let i = 0; i < 5; i++) {
      gc();
      await new Promise((r) => setTimeout(r, 50));
    }
    let tail = '';
    let found = 0;
    for await (const chunk of v8.getHeapSnapshot()) {
      tail = tail.slice(-300) + String(chunk);
      if (tail.includes([...backwards].reverse().join(''))) found++;
    }
    return found;
  }, backwards);
  const planted = 'planted-'.repeat(12);
  await ctx.app.evaluate((_e, text) => void ((globalThis as unknown as { planted: string }).planted = text), planted);
  expect(await search([...planted].reverse().join(''))).toBeGreaterThan(0);
  expect(await search([...start].reverse().join(''))).toBe(0);
});

test('a server cannot redirect the picture to another address', async () => {
  await setProviders([provider('moved', `http://127.0.0.1:${port}/moved/v1`)]);
  const page = await openAndSend();
  await expect(page.locator('[data-status="error"]')).toHaveCount(1);
  expect(received).toHaveLength(0);
  await closeAssistant();
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`)]);
});

test('a model that reads only text is named, and one with vision is offered', async () => {
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`, 'text-only')]);
  const page = await openAssistant();
  await expect(page.getByTestId('screen-no-vision')).toContainText('text-only');
  expect(received).toHaveLength(0);
  await page.locator('[data-model="qwen-vl"]').click();
  await page.getByTestId('screen-send').click();
  await expect.poll(() => received.length).toBe(1);
  expect(received[0]!.model).toBe('qwen-vl');
  await closeAssistant();
  await call('settings:update', { screenAi: { providerId: null, model: '' } });
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`)]);
});

test('pictures are kept only when the user turns that on, and can be deleted', async () => {
  if (!ctx.app.windows().some((p) => p.url().startsWith('aether://settings/'))) await call('tab:create', { url: 'aether://settings/#screen-ai', activate: true });
  const settings = await tabPage(ctx.app, 'aether://settings/');
  const info = () => callOn<{ keepScreenshots: boolean; saved: { count: number }; shortcut: { registered: boolean } }>(settings, 'screen:info');
  expect(await info()).toMatchObject({ keepScreenshots: false, saved: { count: 0 }, shortcut: { registered: true } });
  await settings.getByRole('switch', { name: 'Keep every picture on this computer' }).click();
  await expect.poll(async () => (await info()).keepScreenshots).toBe(true);
  await openAndSend();
  await expect.poll(async () => (await info()).saved.count).toBe(1);
  await closeAssistant();
  await callOn(settings, 'screen:setKeep', false);
  await openAndSend();
  await closeAssistant();
  expect((await info()).saved.count).toBe(1);
  await callOn(settings, 'screen:clearSaved');
  expect((await info()).saved.count).toBe(0);
});

test('another shortcut replaces the first, and turning the assistant off frees the keys', async () => {
  test.skip(!hasXdotool, 'needs an X server and xdotool for a real system-wide key press');
  const registered = (keys: string) => ctx.app.evaluate(({ globalShortcut }, k) => globalShortcut.isRegistered(k), keys);
  expect(await registered('Control+Alt+Space')).toBe(true);
  const keybindings = (await call<{ keybindings: Record<string, unknown> }>('settings:get')).keybindings;
  await call('settings:replaceSection', 'keybindings', { ...keybindings, 'ai.screen': 'CmdOrCtrl+Alt+J' });
  expect(await registered('Control+Alt+Space')).toBe(false);
  expect(await registered('Control+Alt+J')).toBe(true);
  await turn(false);
  expect(await registered('Control+Alt+J')).toBe(false);
  await press();
  expect(await assistantWindow()).toBeNull();
  await call('settings:replaceSection', 'keybindings', keybindings);
  await turn(true);
  expect(await registered('Control+Alt+Space')).toBe(true);
});

test('keeps working after the browser window is closed, when the user turned that on', async () => {
  await call('settings:update', { screenAi: { background: true } });
  const mainVisible = () => ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.isVisible() ?? null);
  await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.close());
  await expect.poll(mainVisible).toBe(false);
  if (hasXdotool) {
    const page = await openAndSend();
    await expect(page.locator('[data-status="done"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect.poll(mainVisible).toBe(true);
    await closeAssistant();
  } else {
    await ctx.app.evaluate(({ app }) => app.emit('activate'));
  }
  await call('settings:update', { screenAi: { background: false } });
});
