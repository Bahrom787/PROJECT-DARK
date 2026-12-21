/**
 * AI Studio (aether://code) and PDF page text, against a stand-in model server (Mock API)
 * started by this test. No real model runs here.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let origin = '';
const prompts: string[] = [];
const FIXED = '<!doctype html>\n<html>\n  <body>\n    <h1>Fixed by the assistant</h1>\n  </body>\n</html>';

test.beforeAll(async () => {
  const pdf = readFileSync(join(process.cwd(), 'tests', 'fixtures', 'hello.pdf'));
  server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/doc.pdf') {
      res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf);
      return;
    }
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'qwen3-coder' }] }));
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        const r = JSON.parse(body) as { messages: { content: string }[] };
        prompts.push(r.messages.map((m) => m.content).join('\n---\n'));
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const send = (p: unknown) => res.write(`data: ${JSON.stringify(p)}\n\n`);
        send({ choices: [{ delta: { content: 'The button has no handler target. Corrected file:\n\n```html\n' } }] });
        send({ choices: [{ delta: { content: `${FIXED}\n\`\`\`\n` } }] });
        res.end('data: [DONE]\n\n');
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ctx = await launch();
});

test.afterAll(async () => {
  await ctx?.close();
  server?.closeAllConnections();
  server?.close();
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}

test('AI Studio edits with Monaco, previews in a sandbox and applies a proposed change after a comparison', async () => {
  const settings = await call<{ ai: Record<string, unknown> }>('settings:get');
  await call('settings:replaceSection', 'ai', {
    ...settings.ai,
    providers: [{ id: 'lm', kind: 'lmstudio', name: 'LM Studio', baseUrl: `${origin}/v1`, model: 'qwen3-coder' }],
    activeProviderId: 'lm',
  });
  await call('command:run', 'code.open');
  const page = await tabPage(ctx.app, 'aether://code');
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  let previewLoads = 0;
  page.on('framenavigated', (f) => {
    if (f.url().startsWith('aether://preview')) previewLoads++;
  });

  // Monaco loads under the page's CSP, with its workers.
  const editor = page.locator('.monaco-editor').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('Hello from AI Studio');

  // The preview runs the page's own script in a sandboxed frame.
  await page.getByRole('button', { name: 'Preview' }).click();
  const frame = page.frameLocator('[data-testid="code-preview"]');
  await expect(frame.locator('h1')).toHaveText('Hello from AI Studio', { timeout: 20_000 });
  // The heading shows before app.js has run. Click only once the frame has finished loading,
  // so that the button's listener is attached.
  const readyState = () =>
    frame.locator('html').evaluate(() => (globalThis as unknown as { document: { readyState: string } }).document.readyState);
  await expect.poll(readyState, { timeout: 20_000 }).toBe('complete');
  // On loaded CI runners a click on the preview's button was lost now and then (the heading
  // never changed), and it does not happen locally. Clicking again is harmless, because the
  // script only sets the heading, so the test still proves that the button's script runs.
  // How often the preview frame loaded and how many clicks it took are logged for the next look.
  let clicks = 0;
  await expect(async () => {
    clicks++;
    await frame.locator('#b').click();
    await expect(frame.locator('h1')).toHaveText('Clicked', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  if (clicks > 1) console.warn(`AI Studio preview: ${clicks} clicks needed, preview frame loaded ${previewLoads} times`);
  // The frame has no access to Aether: it is an opaque origin with no bridge.
  const isolated = await page.evaluate(() => {
    type Frame = { contentWindow: { document?: unknown } | null };
    const f = (globalThis as unknown as { document: { querySelector: (s: string) => Frame | null } }).document.querySelector('[data-testid="code-preview"]');
    try {
      return f?.contentWindow?.document === undefined || f?.contentWindow?.document === null;
    } catch {
      return true;
    }
  });
  expect(isolated).toBe(true);
  await page.getByRole('button', { name: 'Preview' }).click();

  // The assistant proposes a whole file; it goes in only after the comparison.
  await page.getByRole('button', { name: 'Find bugs' }).click();
  await expect(page.getByTestId('code-answer')).toContainText('Corrected file', { timeout: 15_000 });
  expect(prompts.at(-1)).toContain('Find bugs');
  expect(prompts.at(-1)).toContain('Hello from AI Studio'); // the file went as untrusted content
  await page.getByRole('button', { name: 'Review change 1 for index.html' }).click();
  await expect(page.getByTestId('code-diff')).toBeVisible();
  await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('Hello from AI Studio'); // not applied yet
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByTestId('code-diff')).toHaveCount(0);
  await expect(page.locator('[data-testid="code-editor"] .view-lines').first()).toContainText('Fixed by the assistant');
  await expect(page.getByText('Applied to the editor.')).toBeVisible();

  // Ctrl+Z takes the change back.
  await page.locator('[data-testid="code-editor"] .view-lines').first().click();
  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-testid="code-editor"] .view-lines').first()).toContainText('Hello from AI Studio');

  expect(errors.filter((e) => /Content Security Policy|Refused to/i.test(e))).toEqual([]);
});

test('the text of a PDF page goes to the assistant', async () => {
  const id = await call<string>('tab:create', { url: `${origin}/doc.pdf`, activate: true });
  await expect
    .poll(async () => (await call<{ text: string }>('ai:pageContent', id).catch(() => ({ text: '' }))).text, { timeout: 20_000 })
    .toContain('Hello PDF');
});
