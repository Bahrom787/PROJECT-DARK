/**
 * AI Performance Center and AI Benchmark against a stand-in for Magnitude's API (Mock API),
 * started by this test on 127.0.0.1. It answers the benchmark's tasks itself, one of them
 * wrongly, so the check of answers is tested along with the speeds the server reports. It says
 * nothing about the speed of a real model.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let origin = '';

const ANSWERS: [RegExp, string][] = [
  [/3x \+ 7 = 22/, 'Answer: x = 5'],
  [/x\^2 - 5x \+ 6/, 'Answer: x = 2, x = 3'],
  [/log_2/, 'Answer: x = 8'], // wrong on purpose
  [/legs 6 and 8/, 'Answer: 10'],
  [/radius 3/, 'Answer: 28.27'],
];

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/inference/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(
        JSON.stringify({ object: 'list', data: [{ id: 'qwen3-4b', object: 'model', name: 'Qwen3 4B', context_length: 8192, architecture: { input_modalities: ['text'], output_modalities: ['text'] } }] }),
      );
      return;
    }
    if (req.method === 'POST' && req.url === '/inference/v1/chat/completions') {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        const request = JSON.parse(body) as { messages: { role: string; content: unknown }[]; temperature?: number };
        const prompt = String(request.messages.at(-1)?.content ?? '');
        const answer = ANSWERS.find(([re]) => re.test(prompt))?.[1] ?? 'Answer: ?';
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const send = (p: unknown) => res.write(`data: ${JSON.stringify(p)}\n\n`);
        send({ choices: [{ delta: { content: answer } }] });
        send({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 40, completion_tokens: 6 }, timings: { prompt_per_second: 812.5, predicted_per_second: 61.2, prompt_n: 40, predicted_n: 6 } });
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

test('the AI Benchmark checks answers against a Magnitude connection and keeps prompt and generation speeds apart', async () => {
  const settings = await call<{ ai: Record<string, unknown> }>('settings:get');
  await call('settings:replaceSection', 'ai', {
    ...settings.ai,
    providers: [{ id: 'mag', kind: 'magnitude', name: 'Magnitude', baseUrl: origin, model: 'qwen3-4b' }],
    activeProviderId: 'mag',
  });
  await call('tab:create', { url: 'aether://performance/', activate: true });
  const page = await tabPage(ctx.app, 'aether://performance');
  await expect(page.getByRole('heading', { name: 'AI Benchmark' })).toBeVisible();
  const categories = page.getByRole('group', { name: 'Task categories' });
  for (const name of ['Logic', 'Programming', 'Reading comprehension']) await categories.getByLabel(name).uncheck();
  await expect(page.getByRole('group', { name: 'Connections to test' }).getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Run benchmark' }).click();

  const row = page.locator('tr', { hasText: 'qwen3-4b' }).filter({ hasText: 'of' }).first();
  await expect(row).toContainText('4 of 5', { timeout: 20_000 });
  await expect(row).toContainText('812.5 tok/s');
  await expect(row).toContainText('61.2 tok/s');
  await page.getByText(/Show 5 answers/).click();
  await expect(page.getByText('expected: x = 9')).toBeVisible();

  // The figures are kept as history on this computer, without any text.
  // Only the Performance page may read it, so ask from there.
  const history = (await page.evaluate(async () => (globalThis as unknown as { aether: Bridge }).aether.invoke('ai:history'))) as Record<string, unknown>[];
  expect(history.length).toBeGreaterThanOrEqual(5);
  expect(JSON.stringify(history)).not.toContain('Answer:');
  await expect(page.getByText('Measurement history')).toBeVisible();
});
