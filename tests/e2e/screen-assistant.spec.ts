/**
 * Aether 2.4 AI Screen Assistant in the real app, against a stand-in LM Studio server on
 * 127.0.0.1: a real system-wide key press (through the X server), a real picture of the virtual
 * screen, the window above a full-screen window, answers with the numbers of the tasks, the
 * question before a picture leaves the computer, and working while the browser window is away.
 *
 * This runs on Linux with one virtual monitor. It says nothing about Windows or macOS windows,
 * several monitors or the macOS permission; docs/MANUAL_TEST_CHECKLIST.ru.md has those steps.
 */
import { expect, test, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { launch, tabPage, type Launched } from './helpers';

interface Received {
  model: string;
  messages: { role: string; content: string | { type: string; text?: string; image_url?: { url: string } }[] }[];
}

let ctx: Launched;
let server: Server;
let port = 0;
let received: Received[] = [];
const answer = '2. B — went\n5. $x = \\frac{3}{4}$\n7. | not a table |';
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
        const pieces = answer.match(/[\s\S]{1,6}/g) ?? [];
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
});

test.afterAll(async () => {
  await ctx?.close();
  server.closeAllConnections();
  server.close();
});

test.beforeEach(() => {
  received = [];
  pieceMs = 5;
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
async function closeAssistant() {
  if ((await assistantWindow())?.visible) await press();
  await expect.poll(async () => (await assistantWindow())?.visible ?? false).toBe(false);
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

test('a press takes one picture of the screen, answers with the tasks’ own numbers and leaves the keyboard alone; the next press closes', async () => {
  test.skip(!hasXdotool, 'needs an X server and xdotool for a real system-wide key press');
  await call('tab:create', { url: `http://127.0.0.1:${port}/tasks`, activate: true });
  await expect.poll(() => call<{ tabs: { url: string; loading: boolean }[] }>('state:get').then((s) => s.tabs.some((x) => x.url.endsWith('/tasks') && !x.loading))).toBe(true);
  await expect.poll(() => shareOnScreen([255, 0, 200])).toBeGreaterThan(0.2);

  const page = await openAssistant();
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
  await expect.poll(async () => (await assistantWindow())?.visible).toBe(false);
  await expect(page.getByTestId('screen-assistant')).toHaveCount(0);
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
    const page = await openAssistant();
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
  const page = await openAssistant();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  expect(await call<{ window: { isFullScreen: boolean } }>('state:get').then((s) => s.window.isFullScreen)).toBe(true);
  expect(await assistantWindow()).toMatchObject({ visible: true, onTop: true });
  await closeAssistant();
  await call('window:setFullScreen', false);
});

test('explanations and a question use the same picture', async () => {
  const page = await openAssistant();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  await page.locator('[data-mode="explain"]').click();
  await expect.poll(() => received.length).toBe(2);
  expect(JSON.stringify(received[1]!.messages[0])).toContain('explain in short steps');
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

test('a picture leaves this computer only after the user says so', async () => {
  test.skip(!lanAddress, 'this machine has no private network address');
  await setProviders([provider('lan', `http://${lanAddress}:${port}/v1`)]);
  const page = await openAssistant();
  await expect(page.getByTestId('screen-consent')).toContainText(`${lanAddress}:${port}`);
  await expect(page.getByTestId('screen-consent').locator('img')).toBeVisible();
  // The choices are on screen at the standard size, without scrolling.
  for (const id of ['screen-allow-once', 'screen-allow-always', 'screen-deny']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
  await new Promise((r) => setTimeout(r, 500));
  expect(received).toHaveLength(0);
  await page.getByTestId('screen-deny').click();
  await expect.poll(async () => (await assistantWindow())?.visible).toBe(false);
  expect(received).toHaveLength(0);

  await openAssistant();
  await page.getByTestId('screen-allow-once').click();
  await expect.poll(() => received.length).toBe(1);
  await closeAssistant();
  await openAssistant();
  await page.getByTestId('screen-allow-always').click();
  await expect.poll(() => received.length).toBe(2);
  await closeAssistant();
  await openAssistant();
  await expect.poll(() => received.length).toBe(3);
  await closeAssistant();

  // Listed in Settings, and taken back there.
  await call('tab:create', { url: 'aether://settings/#screen-ai', activate: true });
  const settings = await tabPage(ctx.app, 'aether://settings/');
  await expect(settings.getByText(`http://${lanAddress}:${port}`)).toBeVisible();
  await settings.getByRole('button', { name: 'Ask again' }).click();
  await expect(settings.getByText('None: Aether asks every time.')).toBeVisible();
  await openAssistant();
  await expect(page.getByTestId('screen-consent')).toBeVisible();
  await closeAssistant();
  await setProviders([provider('local', `http://127.0.0.1:${port}/v1`)]);
});

test('a server cannot redirect the picture to another address', async () => {
  await setProviders([provider('moved', `http://127.0.0.1:${port}/moved/v1`)]);
  const page = await openAssistant();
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
  await openAssistant();
  await expect.poll(async () => (await info()).saved.count).toBe(1);
  await closeAssistant();
  await callOn(settings, 'screen:setKeep', false);
  await openAssistant();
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
  await call('settings:update', { screenAi: { enabled: false } });
  expect(await registered('Control+Alt+J')).toBe(false);
  await press();
  expect((await assistantWindow())?.visible ?? false).toBe(false);
  await call('settings:replaceSection', 'keybindings', keybindings);
  await call('settings:update', { screenAi: { enabled: true } });
  expect(await registered('Control+Alt+Space')).toBe(true);
});

test('keeps working after the browser window is closed, when the user turned that on', async () => {
  await call('settings:update', { screenAi: { background: true } });
  const mainVisible = () => ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.isVisible() ?? null);
  await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.close());
  await expect.poll(mainVisible).toBe(false);
  if (hasXdotool) {
    const page = await openAssistant();
    await expect(page.locator('[data-status="done"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect.poll(mainVisible).toBe(true);
    await closeAssistant();
  } else {
    await ctx.app.evaluate(({ app }) => app.emit('activate'));
  }
  await call('settings:update', { screenAi: { background: false } });
});
