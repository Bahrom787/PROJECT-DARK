/**
 * Runs the AI client against a local HTTP server that answers the way Magnitude's API is
 * documented (github.com/magnitudedev/magnitude docs/api): /health, /inference/v1/models with
 * model details, streamed chat with llama.cpp-style timings and coded errors. This is a test
 * double for the server only (Mock API); it says nothing about real Magnitude speed.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newProviderConfig } from '@shared/ai';
import type { AiStreamEvent } from '@shared/ipc';
import { AiClient } from '../../src/main/ai/client';
import { apiBaseUrl, buildChatRequest, parseModelDetails, parseTimings } from '../../src/main/ai/providers';
import { classifyHttpError } from '../../src/main/ai/errors';

let server: Server;
let origin = '';
const bodies: Record<string, unknown>[] = [];

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c: Buffer) => (data += c.toString()));
    req.on('end', () => resolve(data));
  });
}

const MODELS = {
  object: 'list',
  data: [
    {
      id: 'qwen3-30b-a3b-q4',
      object: 'model',
      created: 0,
      owned_by: 'magnitude',
      name: 'Qwen3 30B A3B',
      description: '',
      context_length: 32768,
      architecture: { input_modalities: ['text'], output_modalities: ['text'] },
      supported_parameters: ['temperature', 'top_p', 'top_k', 'max_tokens', 'reasoning_effort'],
      reasoning: { supported_efforts: ['low', 'medium', 'high'], default_effort: 'medium', default_enabled: true, mandatory: false },
      top_provider: { context_length: 32768, max_completion_tokens: 8192 },
    },
    {
      id: 'qwen3.5-9b-vl',
      object: 'model',
      created: 0,
      owned_by: 'lmstudio',
      name: 'Qwen3.5 9B',
      description: '',
      context_length: 65536,
      architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
      supported_parameters: ['temperature'],
      top_provider: { context_length: 65536, max_completion_tokens: 8192 },
    },
  ],
};

beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/health') return void res.writeHead(200).end('ok');
    if (req.method === 'GET' && req.url === '/inference/v1/models') {
      return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(MODELS));
    }
    if (req.method === 'POST' && req.url === '/inference/v1/chat/completions') {
      const body = JSON.parse(await readBody(req)) as Record<string, unknown>;
      bodies.push(body);
      if (body['model'] === 'too-big') {
        res.writeHead(503, { 'content-type': 'application/json' });
        return void res.end(JSON.stringify({ error: { type: 'server_error', code: 'memory_shortage', message: 'short' } }));
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const write = (p: unknown) => res.write(`data: ${JSON.stringify(p)}\n\n`);
      write({ choices: [{ delta: { reasoning_content: 'Think.' } }] });
      write({ choices: [{ delta: { content: '4' } }] });
      write({
        choices: [{ delta: {}, finish_reason: 'stop' }],
        usage: { prompt_tokens: 20, completion_tokens: 3 },
        timings: { cache_n: 4, prompt_n: 16, prompt_ms: 40, prompt_per_second: 400, time_to_first_token_ms: 55, predicted_n: 3, predicted_ms: 60, predicted_per_second: 50 },
      });
      res.write('data: [DONE]\n\n');
      return void res.end();
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

function setup(baseUrl: string, model = 'qwen3-30b-a3b-q4') {
  const provider = newProviderConfig('mag', 'magnitude', { baseUrl, model });
  const events: AiStreamEvent[] = [];
  const client = new AiClient({
    fetch: (url, init) => fetch(url, init),
    provider: (id) => (id === 'mag' ? provider : undefined),
    getKey: () => null,
    emit: (e) => events.push(e),
    emitStatus: () => undefined,
  });
  return { client, provider, events };
}

describe('Magnitude addresses', () => {
  it('uses /inference/v1 when only the server is given, and keeps a full address as typed', () => {
    expect(apiBaseUrl('magnitude', 'http://127.0.0.1:10100')).toBe('http://127.0.0.1:10100/inference/v1');
    expect(apiBaseUrl('magnitude', 'http://127.0.0.1:10100/inference/v1')).toBe('http://127.0.0.1:10100/inference/v1');
    expect(apiBaseUrl('lmstudio', 'http://127.0.0.1:1234')).toBe('http://127.0.0.1:1234/v1');
  });
});

describe('Magnitude model list', () => {
  it('reads name, context length, images and reasoning efforts without guessing', () => {
    const [a, b] = parseModelDetails(MODELS);
    expect(a).toMatchObject({ id: 'qwen3-30b-a3b-q4', name: 'Qwen3 30B A3B', maxContext: 32768, vision: false, reasoningEfforts: ['low', 'medium', 'high'] });
    expect(b).toMatchObject({ vision: true, maxContext: 65536 });
    expect(b?.reasoningEfforts).toBeUndefined();
    expect(parseModelDetails({ data: [{ id: 'plain' }] })).toEqual([]);
  });
  it('connects at the address shown in Magnitude and lists its models', async () => {
    const status = await setup(origin).client.check('mag');
    expect(status.state).toBe('online');
    expect(status.models.map((m) => m.id)).toEqual(['qwen3-30b-a3b-q4', 'qwen3.5-9b-vl']);
    expect(status.models[1]?.vision).toBe(true);
  });
});

describe('Magnitude chat', () => {
  it('streams the answer and keeps the server’s prompt and generation speeds apart from Aether’s own', async () => {
    const { client, events } = setup(`${origin}/inference/v1`);
    await client.chat({ requestId: 'r', providerId: 'mag', messages: [{ role: 'user', content: '2+2?' }] });
    expect(events.filter((e) => e.type === 'delta').map((e) => (e.type === 'delta' ? e.text : '')).join('')).toBe('4');
    expect(events.some((e) => e.type === 'reasoning')).toBe(true);
    const done = events.find((e) => e.type === 'done');
    expect(done && done.type === 'done' ? done.stats : null).toMatchObject({ promptTokens: 20, completionTokens: 3, promptTokensPerSecond: 400, serverTokensPerSecond: 50, cachedTokens: 4 });
  });
  it('explains a memory shortage in plain words', async () => {
    const { client, events } = setup(origin, 'too-big');
    await client.chat({ requestId: 'm', providerId: 'mag', messages: [{ role: 'user', content: 'Hi' }] });
    const error = events.find((e) => e.type === 'error');
    expect(error).toMatchObject({ code: 'out-of-memory' });
    expect(error && error.type === 'error' ? error.message : '').toMatch(/Magnitude could not get enough memory/);
  });
  it('sends top_k and reasoning_effort only to servers that accept them', () => {
    const params = { topK: 40, reasoningEffort: 'low' as const };
    const body = (kind: Parameters<typeof buildChatRequest>[0]) => JSON.parse(buildChatRequest(kind, 'https://x.example/v1', 'k', 'm', [{ role: 'user', content: 'x' }], { params }).body ?? '{}') as Record<string, unknown>;
    expect(body('magnitude')).toMatchObject({ top_k: 40, reasoning_effort: 'low' });
    expect(body('openai')).toMatchObject({ reasoning_effort: 'low' });
    expect(body('openai')['top_k']).toBeUndefined();
    expect(body('openrouter')).toMatchObject({ reasoning: { effort: 'low' } });
    expect(body('deepseek')['reasoning_effort']).toBeUndefined();
  });
});

describe('reasoning effort the model lists (Aether 2.2)', () => {
  it('sends an effort the model lists and leaves out one it does not', async () => {
    const { client, provider } = setup(origin);
    await client.check('mag');
    bodies.length = 0;
    await client.chat({ requestId: 'e1', providerId: 'mag', messages: [{ role: 'user', content: 'x' }], params: { reasoningEffort: 'high' } });
    await client.chat({ requestId: 'e2', providerId: 'mag', messages: [{ role: 'user', content: 'x' }], params: { reasoningEffort: 'xhigh' } });
    expect(bodies[0]).toMatchObject({ reasoning_effort: 'high' });
    expect(bodies[1]?.['reasoning_effort']).toBeUndefined();
    // A model the server lists no efforts for keeps the connection's own setting, as before.
    provider.model = 'qwen3.5-9b-vl';
    await client.chat({ requestId: 'e3', providerId: 'mag', messages: [{ role: 'user', content: 'x' }], params: { reasoningEffort: 'low' } });
    expect(bodies[2]).toMatchObject({ reasoning_effort: 'low' });
  });
});

describe('server timings and error codes', () => {
  it('keeps only real numbers from timings', () => {
    expect(parseTimings({ prompt_per_second: 123.456, predicted_per_second: 'fast', predicted_n: -1 })).toEqual({ promptPerSecond: 123.5 });
    expect(parseTimings(null)).toBeUndefined();
  });
  it('maps Magnitude’s error codes', () => {
    const ctx = { kind: 'magnitude' as const, name: 'Magnitude', baseUrl: origin, model: 'x' };
    expect(classifyHttpError(503, JSON.stringify({ error: { code: 'memory_shortage', message: 'short' } }), ctx).code).toBe('out-of-memory');
    expect(classifyHttpError(500, JSON.stringify({ error: { code: 'model_not_installed', message: 'x' } }), ctx).code).toBe('model-not-found');
    expect(classifyHttpError(500, JSON.stringify({ error: { code: 'device_lost', message: 'x' } }), ctx).code).toBe('server');
  });
});
