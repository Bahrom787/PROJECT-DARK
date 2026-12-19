/**
 * Math Tutor against a stand-in model server (Mock API) started by this test. The stand-in
 * gives a solution with one extraneous root left in, and the page's math engine must catch it:
 * the check comes from Aether, not from the model.
 */
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
let server: Server;
let base = '';
const prompts: string[] = [];

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'qwen3-30b-a3b' }] }));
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
        send({ choices: [{ delta: { content: 'Возведём в квадрат: $x + 3 = (x - 3)^2$, откуда $x^2 - 7x + 6 = 0$.\n\n' } }] });
        send({ choices: [{ delta: { content: 'Check: sqrt(x + 3) = x - 3\nAnswer: x = 6, x = 1' } }] });
        res.end('data: [DONE]\n\n');
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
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

test('the Math Tutor solves with the model and its engine catches an extraneous root', async () => {
  const settings = await call<{ ai: Record<string, unknown> }>('settings:get');
  await call('settings:replaceSection', 'ai', {
    ...settings.ai,
    providers: [{ id: 'lm', kind: 'lmstudio', name: 'LM Studio', baseUrl: base, model: 'qwen3-30b-a3b' }],
    activeProviderId: 'lm',
  });
  await call('command:run', 'math.open').catch(() => call('tab:create', { url: 'aether://math/', activate: true }));
  const page = await tabPage(ctx.app, 'aether://math');
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.getByLabel('Task', { exact: true }).fill('√(x+3) = x − 3');
  await page.getByRole('button', { name: 'Solve step by step' }).click();
  const engine = page.getByTestId('math-engine').first();
  await expect(engine).toContainText('6: correct, the equation holds', { timeout: 15_000 });
  await expect(engine).toContainText('1: outside the domain'.replace('outside the domain', 'the equation does not hold'));
  await expect(engine).toContainText('[-3; +∞)');
  // The Math mode's instructions and the step-by-step request went to the model.
  expect(prompts.at(-1)).toMatch(/Solve step by step|check every root by substitution/);
  expect(prompts.at(-1)).toContain('√(x+3) = x − 3');

  // The method of intervals, checked by the engine alone.
  await page.getByLabel('Task', { exact: true }).fill('(x - 2)/(x + 1) >= 0');
  await page.getByLabel('My answer').fill('(-inf; -1) U [2; +inf)');
  await expect(page.getByText('The answer (-inf; -1) U [2; +inf) matches.')).toBeVisible();

  // A graph is drawn by JSXGraph, and a derivative is checked.
  await page.getByLabel('Function to draw').fill('x^2 - 4x + 3');
  await expect(page.getByTestId('math-graph').locator('svg').first()).toBeVisible({ timeout: 10_000 });
  await page.getByLabel('Derivative to check').fill('2x - 4');
  await expect(page.getByTestId('derivative-check')).toContainText('Correct');
  expect(errors.filter((e) => /Content Security Policy|eval/i.test(e))).toEqual([]);
});
