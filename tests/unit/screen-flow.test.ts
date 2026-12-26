/**
 * The steps of the AI Screen Assistant with the real AI client against a stand-in server on
 * 127.0.0.1: one picture for each press, nothing sent off the computer without permission, models
 * that cannot read pictures, modes, follow-up questions and closing.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newProviderConfig } from '@shared/ai';
import type { ScreenDisplay, ScreenPermission, ScreenState } from '@shared/screen-ai';
import { defaultSettings, type AiProviderConfig, type Settings } from '@shared/settings';
import type { AiChatMessage } from '@shared/ipc';
import { AiClient } from '../../src/main/ai/client';
import { classifyMessage } from '../../src/main/ai/errors';
import { fitToContext } from '../../src/main/ai/providers';
import { ScreenFlow, screenModel, type ScreenFlowDeps } from '../../src/main/screen/screen-flow';

interface Body {
  model: string;
  messages: { role: string; content: string | { type: string; text?: string; image_url?: { url: string } }[] }[];
}

let server: Server;
let base = '';
let requests: Body[] = [];
/** What the stand-in server answers next. */
let reply: { pieces: string[]; status?: number; error?: string; hang?: boolean } = { pieces: ['2. B\n', '5. $x = 3$'] };
const MODELS = [
  { id: 'text-only', type: 'llm', state: 'loaded' },
  { id: 'qwen-vl', type: 'vlm', state: 'loaded' },
  { id: 'gemma-vision', type: 'vlm', state: 'not-loaded' },
];

beforeAll(async () => {
  server = createServer((req, res) => {
    const json = (status: number, body: unknown) => void res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.url === '/v1/models') {
      return json(200, { data: [...MODELS, { id: 'mystery' }].map(({ id }) => ({ id })) });
    }
    if (req.url === '/api/v0/models') return json(200, { data: MODELS });
    let text = '';
    req.on('data', (c: Buffer) => (text += c.toString()));
    req.on('end', () => {
      requests.push(JSON.parse(text) as Body);
      if (reply.error) return json(reply.status ?? 400, { error: { message: reply.error } });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const piece of reply.pieces) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      if (!reply.hang) res.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  requests = [];
  reply = { pieces: ['2. B\n', '5. $x = 3$'] };
});

const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';
const DISPLAYS: ScreenDisplay[] = [1, 2].map((id) => ({ id, name: `M${id}`, width: 800, height: 600, scale: 1, primary: id === 1, workArea: { x: 0, y: 0, width: 800, height: 600 } }));

/** Everything the flow needs; the "internet" is the same stand-in server behind a pretend address. */
function setup(o: { provider?: Partial<AiProviderConfig>; none?: boolean; deps?: Partial<ScreenFlowDeps>; screenAi?: Partial<Settings['screenAi']> } = {}) {
  const provider = newProviderConfig('p1', 'lmstudio', { name: 'Server', baseUrl: base, model: 'qwen-vl', ...o.provider });
  const settings = defaultSettings();
  settings.ai.providers = o.none ? [] : [provider];
  settings.ai.activeProviderId = 'p1';
  Object.assign(settings.screenAi, o.screenAi);
  const states: ScreenState[] = [];
  const allowed: ScreenPermission[] = [];
  const hosts: string[] = [];
  const client = new AiClient({
    fetch: (url, init) => {
      const u = new URL(url);
      hosts.push(u.host);
      const local = new URL(base);
      return fetch(url.replace(u.origin, local.origin), init);
    },
    provider: (id) => settings.ai.providers.find((p) => p.id === id),
    getKey: () => null,
    emit: () => undefined,
    emitStatus: () => undefined,
  });
  let n = 0;
  const captured: number[] = [];
  const keep = vi.fn(async () => false);
  const flow = new ScreenFlow({
    settings: () => settings,
    language: () => 'Russian',
    t: (text) => text,
    displays: () => DISPLAYS,
    cursorDisplay: () => 1,
    mayCapture: () => true,
    requestAccess: async () => undefined,
    capture: async (d) => {
      captured.push(d.id);
      return { picture: PICTURE, thumbnail: 'data:image/jpeg;base64,AA==' };
    },
    keep,
    permissions: () => allowed,
    allowAlways: (p) => allowed.push(p),
    lastStatus: (id) => client.lastStatus(id) ?? null,
    check: (id) => client.check(id),
    ask: (request, onEvent) => client.complete(request, onEvent),
    cancel: (id) => client.cancel(id),
    chooseModel: (providerId, model) => Object.assign(settings.screenAi, { providerId, model }),
    changed: (state) => states.push(state),
    newId: () => String(++n),
    ...o.deps,
  });
  return { flow, settings, states, allowed, captured, hosts, keep, client };
}

const pictures = (b: Body) => b.messages.flatMap((m) => (typeof m.content === 'string' ? [] : m.content.filter((c) => c.type === 'image_url')));
const REMOTE = { baseUrl: 'https://api.example.com/v1' };

describe('a press of the shortcut', () => {
  it('takes one picture, sends it to the model on this computer and shows the numbered answers', async () => {
    const { flow, captured, states } = setup();
    await flow.toggle();
    expect(captured).toEqual([1]);
    expect(requests).toHaveLength(1);
    expect(pictures(requests[0]!)).toHaveLength(1);
    expect(requests[0]!.model).toBe('qwen-vl');
    expect(JSON.stringify(requests[0]!.messages[0])).toContain('only the final answers');
    expect(flow.current()).toMatchObject({ phase: 'answer', mode: 'answers', turns: [{ status: 'done', text: '2. B\n5. $x = 3$' }], target: { network: 'this-device', vision: true } });
    // The window opens only after the picture was taken, so it is never in it.
    expect(states[0]).toMatchObject({ phase: 'working' });
  });
  it('closes the window on the second press and forgets the picture and the answers', async () => {
    const { flow, captured } = setup();
    await flow.toggle();
    await flow.toggle();
    expect(flow.current()).toMatchObject({ phase: 'closed', turns: [], thumbnail: null });
    expect(flow.currentPicture()).toBeNull();
    expect(captured).toEqual([1]);
    await flow.toggle();
    expect(captured).toEqual([1, 1]);
  });
  it('called off while the picture is being taken: nothing is shown or sent', async () => {
    let release: (() => void) | undefined;
    const { flow, states } = setup({
      deps: { capture: () => new Promise((resolve) => (release = () => resolve({ picture: PICTURE, thumbnail: '' }))) },
    });
    const opening = flow.toggle();
    await flow.toggle();
    release!();
    await opening;
    expect(states).toEqual([]);
    expect(requests).toHaveLength(0);
    expect(flow.isOpen).toBe(false);
  });
  it('stops an answer that is being written', async () => {
    reply = { pieces: ['1. a'], hang: true };
    const { flow } = setup();
    const opening = flow.toggle();
    await vi.waitFor(() => expect(flow.current().turns[0]?.status).toBe('writing'));
    await flow.toggle();
    await opening;
    expect(flow.current().phase).toBe('closed');
  });
  it('uses the monitor asked for in the window for a new picture', async () => {
    const { flow, captured } = setup();
    await flow.open();
    await flow.open(2);
    expect(captured).toEqual([1, 2]);
    expect(flow.current().display).toMatchObject({ id: 2, index: 2 });
  });
  it('says so when macOS has not allowed it, when there is no picture and when there is no connection', async () => {
    const access = vi.fn(async () => undefined);
    const denied = setup({ deps: { mayCapture: () => false, requestAccess: access } });
    await denied.flow.open();
    expect(denied.flow.current().phase).toBe('permission');
    expect(access).toHaveBeenCalledTimes(1);
    expect(denied.captured).toEqual([]);
    const broken = setup({ deps: { capture: () => Promise.reject(new Error('no picture')) } });
    await broken.flow.open();
    expect(broken.flow.current()).toMatchObject({ phase: 'capture-failed', message: 'no picture' });
    const none = setup({ none: true });
    await none.flow.open();
    expect(none.flow.current().phase).toBe('no-connection');
    expect(requests).toHaveLength(0);
  });
});

describe('a server that is not this computer', () => {
  it('gets nothing at all, not even a check, before the user allows it', async () => {
    const { flow, hosts } = setup({ provider: REMOTE });
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { host: 'api.example.com', network: 'internet' } });
    expect(flow.current().thumbnail).toBeTruthy();
    expect(hosts).toEqual([]);
    expect(requests).toHaveLength(0);
  });
  it('allowed once: this picture only', async () => {
    const { flow, allowed } = setup({ provider: REMOTE });
    await flow.open();
    await flow.allow(false);
    expect(requests).toHaveLength(1);
    expect(allowed).toEqual([]);
    // The other mode and a question use the same picture, so they are covered.
    await flow.setMode('explain');
    await flow.ask('Why?');
    expect(requests).toHaveLength(3);
    // A new picture is asked about again.
    await flow.open();
    expect(flow.current().phase).toBe('consent');
    expect(requests).toHaveLength(3);
  });
  it('allowed always: until its address changes', async () => {
    const { flow, allowed, settings } = setup({ provider: REMOTE });
    await flow.open();
    await flow.allow(true);
    expect(allowed).toMatchObject([{ providerId: 'p1', origin: 'https://api.example.com' }]);
    await flow.open();
    expect(requests).toHaveLength(2);
    settings.ai.providers[0]!.baseUrl = 'https://other.example.net/v1';
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { host: 'other.example.net' } });
    expect(requests).toHaveLength(2);
  });
  it('a connection changed while the question is on screen is asked about again', async () => {
    const { flow, settings, hosts, allowed } = setup({ provider: REMOTE });
    await flow.open();
    settings.ai.providers[0]!.baseUrl = 'https://other.example.net/v1';
    await flow.allow(true);
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { host: 'other.example.net' } });
    expect(hosts).toEqual([]);
    expect(allowed).toEqual([]);
  });
  it('in the home network needs permission too', async () => {
    const { flow } = setup({ provider: { baseUrl: 'http://192.168.1.20:1234/v1' } });
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { network: 'private-network' } });
  });
});

describe('models that cannot read pictures', () => {
  it('known from the server’s list: nothing is sent, and models with vision are offered', async () => {
    const { flow, settings } = setup({ provider: { model: 'text-only' } });
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'no-vision', choices: expect.arrayContaining(['qwen-vl', 'gemma-vision']) });
    expect(requests).toHaveLength(0);
    await flow.useModel('not-offered');
    expect(requests).toHaveLength(0);
    await flow.useModel('gemma-vision');
    expect(requests[0]!.model).toBe('gemma-vision');
    expect(flow.current().phase).toBe('answer');
    // Only the assistant uses it; the connection keeps its own model for chats.
    expect(settings.ai.providers[0]!.model).toBe('text-only');
  });
  it('found out from the server’s refusal', async () => {
    reply = { pieces: [], error: 'image input is not supported - hint: if this is unexpected, you may need to provide the mmproj' };
    const { flow } = setup({ provider: { model: 'mystery' } });
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'no-vision', turns: [] });
  });
  it('found out when the server dropped the picture without a word', async () => {
    reply = { pieces: ['NO_', 'PICTURE'] };
    const { flow } = setup({ provider: { model: 'mystery' } });
    await flow.open();
    expect(flow.current().phase).toBe('no-vision');
  });
  it('with no model chosen anywhere, one that reads pictures is taken', () => {
    const settings = defaultSettings();
    const provider = newProviderConfig('p1', 'lmstudio', { model: '' });
    const status = { providerId: 'p1', state: 'online' as const, baseUrl: '', checkedAt: 0, models: [{ id: 'a', vision: false, loaded: true }, { id: 'b', vision: true }, { id: 'c', vision: true, loaded: true }] };
    expect(screenModel(settings, provider, status)).toBe('c');
    // A model picked for another connection does not count on this one.
    settings.screenAi.providerId = 'other';
    settings.screenAi.model = 'x';
    expect(screenModel(settings, provider, status)).toBe('c');
  });
});

describe('modes and questions', () => {
  it('explains the same picture and shows an answer already written without asking again', async () => {
    const { flow, captured } = setup();
    await flow.open();
    reply = { pieces: ['**2. B**\nBecause…'] };
    await flow.setMode('explain');
    expect(captured).toEqual([1]);
    expect(JSON.stringify(requests[1]!.messages[0])).toContain('Explain in Russian');
    expect(flow.current()).toMatchObject({ mode: 'explain', turns: [{ text: '**2. B**\nBecause…' }] });
    await flow.setMode('answers');
    expect(flow.current().turns[0]!.text).toContain('5. $x = 3$');
    expect(requests).toHaveLength(2);
  });
  it('starts with explanations when Settings say so', async () => {
    const { flow } = setup({ screenAi: { mode: 'explain' } });
    await flow.open();
    expect(flow.current().mode).toBe('explain');
  });
  it('answers a question about the picture with what was said before', async () => {
    const { flow } = setup();
    await flow.open();
    reply = { pieces: ['Because of the past tense.'] };
    await flow.ask('  Why B?  ');
    const texts = requests[1]!.messages.map((m) => (typeof m.content === 'string' ? m.content : (m.content[0]!.text ?? '')));
    expect(texts.at(-1)).toBe('Why B?');
    expect(texts).toContain('2. B\n5. $x = 3$');
    expect(pictures(requests[1]!)).toHaveLength(1);
    expect(flow.current().turns).toMatchObject([{ question: '' }, { question: 'Why B?', text: 'Because of the past tense.' }]);
  });
  it('switching while the answer is written stops the first and does not mix them', async () => {
    reply = { pieces: ['1. a'], hang: true };
    const { flow } = setup();
    const opening = flow.open();
    await vi.waitFor(() => expect(flow.current().turns[0]?.status).toBe('writing'));
    reply = { pieces: ['explained'] };
    await flow.setMode('explain');
    await opening;
    expect(flow.current()).toMatchObject({ mode: 'explain', turns: [{ status: 'done', text: 'explained' }] });
    // Back again: the cut-off answer is written anew.
    reply = { pieces: ['1. whole'] };
    await flow.setMode('answers');
    expect(flow.current().turns).toMatchObject([{ status: 'done', text: '1. whole' }]);
  });
  it('an error is shown, and trying again sends the same picture', async () => {
    reply = { pieces: [], error: 'busy', status: 500 };
    const { flow, captured } = setup();
    await flow.open();
    expect(flow.current().turns).toMatchObject([{ status: 'error' }]);
    reply = { pieces: ['1. ok'] };
    await flow.retry();
    expect(flow.current().turns).toMatchObject([{ status: 'done', text: '1. ok' }]);
    expect(captured).toEqual([1]);
  });
  it('a server that is off is reported from the check, before anything is sent', async () => {
    const { flow } = setup({ deps: { check: async () => ({ providerId: 'p1', state: 'offline', baseUrl: base, checkedAt: 0, models: [], code: 'unreachable', message: 'LM Studio is not answering' }) } });
    await flow.open();
    expect(flow.current().turns).toMatchObject([{ status: 'error', error: 'LM Studio is not answering', code: 'unreachable' }]);
    expect(requests).toHaveLength(0);
  });
  it('leaves the connection’s chat instructions out', async () => {
    const { flow, settings } = setup();
    settings.ai.providers[0]!.params.systemPrompt = 'Always answer with a long essay.';
    await flow.open();
    expect(JSON.stringify(requests[0])).not.toContain('long essay');
  });
});

describe('found in the audit before the merge', () => {
  /** Edits the connection the way Settings does: a new settings value, not a changed one. */
  const moveTo = (settings: Settings, baseUrl: string) => (settings.ai.providers = settings.ai.providers.map((p) => ({ ...p, baseUrl })));

  it('a connection moved to the internet while the server is checked: the user is asked, nothing is sent', async () => {
    const s = setup({ deps: { check: async (id) => (moveTo(s.settings, REMOTE.baseUrl), s.client.check(id)) } });
    await s.flow.open();
    expect(s.flow.current()).toMatchObject({ phase: 'consent', target: { host: 'api.example.com' } });
    expect(requests).toHaveLength(0);
  });
  it('a connection moved while the picture waits behind another request: the user is asked, nothing is sent', async () => {
    const { flow, client, settings } = setup();
    reply = { pieces: ['a long chat'], hang: true };
    const chat = client.complete({ requestId: 'chat', providerId: 'p1', messages: [{ role: 'user', content: 'hi' }] });
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    reply = { pieces: ['1. a'] };
    const opening = flow.open();
    await vi.waitFor(() => expect(flow.current().turns[0]?.status).toBe('waiting'));
    moveTo(settings, REMOTE.baseUrl);
    client.cancel('chat');
    await Promise.all([chat, opening]);
    expect(requests).toHaveLength(1);
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { host: 'api.example.com' }, turns: [] });
    await flow.allow(false);
    expect(flow.current().turns).toMatchObject([{ status: 'done', text: '1. a' }]);
  });
  it('a server cannot hand the picture on to another address', async () => {
    const other = createServer((_req, res) => res.end('data: [DONE]\n\n'));
    const got = vi.fn();
    other.on('request', got);
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    const from = createServer((req, res) => void req.resume().on('end', () => res.writeHead(307, { location: `http://127.0.0.1:${(other.address() as AddressInfo).port}/v1/chat/completions` }).end()));
    await new Promise<void>((resolve) => from.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${(from.address() as AddressInfo).port}`;
    const provider = newProviderConfig('p1', 'lmstudio', { name: 'Server', baseUrl: `${origin}/v1`, model: 'qwen-vl' });
    const client = new AiClient({ fetch, provider: () => provider, getKey: () => null, emit: () => undefined, emitStatus: () => undefined });
    const result = await client.complete({ requestId: 'r', providerId: 'p1', model: 'qwen-vl', messages: [{ role: 'user', content: 'x', images: [PICTURE] }], onlyTo: origin });
    expect(result.error).toBeTruthy();
    expect(got).not.toHaveBeenCalled();
    from.close();
    other.close();
  });
  it('an Ollama model that runs on ollama.com is asked about, although Ollama is on this computer', async () => {
    const { flow, allowed } = setup({ provider: { kind: 'ollama', model: 'qwen3-vl:235b-cloud' } });
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'consent', target: { host: 'ollama.com', network: 'internet' } });
    expect(requests).toHaveLength(0);
    await flow.allow(true);
    expect(requests).toHaveLength(1);
    expect(allowed).toMatchObject([{ origin: 'https://ollama.com' }]);
  });
  it('going back to finished answers while the other mode is being prepared shows them', async () => {
    let gate: Promise<void> | null = null;
    const s = setup({ deps: { check: async (id) => (await gate, s.client.check(id)) } });
    await s.flow.open();
    reply = { pieces: [], error: 'busy', status: 500 };
    await s.flow.setMode('explain');
    expect(s.flow.current().turns).toMatchObject([{ status: 'error' }]);
    let open = () => {};
    gate = new Promise((resolve) => (open = resolve));
    const retry = s.flow.retry();
    await s.flow.setMode('answers');
    const sent = requests.length;
    open();
    await retry;
    expect(s.flow.current()).toMatchObject({ phase: 'answer', mode: 'answers', turns: [{ status: 'done' }] });
    expect(requests).toHaveLength(sent);
  });
  it('pressing Try again twice for a question keeps the first answer and asks the question once', async () => {
    let gate: Promise<void> | null = null;
    const s = setup({ deps: { check: async (id) => (await gate, s.client.check(id)) } });
    await s.flow.open();
    reply = { pieces: [], error: 'busy', status: 500 };
    await s.flow.ask('Why?');
    let open = () => {};
    gate = new Promise((resolve) => (open = resolve));
    reply = { pieces: ['Because.'] };
    const sent = requests.length;
    const first = s.flow.retry();
    await s.flow.retry();
    expect(s.flow.current().turns).toMatchObject([{ status: 'done' }, { question: 'Why?', status: 'waiting' }]);
    open();
    await first;
    expect(requests).toHaveLength(sent + 1);
    expect(s.flow.current().turns).toMatchObject([{ question: '', status: 'done' }, { question: 'Why?', text: 'Because.' }]);
  });
  it('Stop works before the question has left', async () => {
    let gate: Promise<void> | null = null;
    const s = setup({ deps: { check: async (id) => (await gate, s.client.check(id)) } });
    await s.flow.open();
    reply = { pieces: [], error: 'busy', status: 500 };
    await s.flow.ask('Why?');
    let open = () => {};
    gate = new Promise((resolve) => (open = resolve));
    const sent = requests.length;
    const retry = s.flow.retry();
    s.flow.stop();
    open();
    await retry;
    expect(requests).toHaveLength(sent);
    expect(s.flow.current().turns).toMatchObject([{ status: 'done' }, { question: 'Why?', status: 'stopped' }]);
  });
  it('a long conversation leaves out old answers, never the picture', () => {
    const messages: AiChatMessage[] = [
      { role: 'system', content: 'rules' },
      { role: 'user', content: 'screen', images: [PICTURE] },
      { role: 'assistant', content: 'x'.repeat(20_000) },
      { role: 'user', content: 'Why?' },
    ];
    expect(fitToContext(messages, 2048, 512, true)).toEqual({ messages: [messages[0], messages[1], messages[3]], dropped: 1 });
    expect(fitToContext(messages, 2048, 512)).toEqual({ messages: [messages[0], messages[3]], dropped: 2 });
  });
  it('knows how servers say that a model cannot read pictures, and what is not that', () => {
    const code = (text: string) => classifyMessage(text, { kind: 'openai-compatible', name: 'S', baseUrl: base })?.code;
    for (const text of ['Invalid content type. image_url is only supported by certain models.', 'unknown variant `image_url`, expected `text`', 'This model does not support images', 'image input is not supported - hint: provide the mmproj']) expect(code(text), text).toBe('no-vision');
    for (const text of ['The image format is not supported', 'Image size is not supported']) expect(code(text), text).not.toBe('no-vision');
  });
  it('says when a picture the user wanted to keep could not be written', async () => {
    const { flow } = setup({ deps: { keep: async () => Promise.reject(new Error('ENOSPC')) } });
    await flow.open();
    expect(flow.current()).toMatchObject({ kept: 'failed', turns: [{ status: 'done' }] });
  });
});

describe('keeping pictures', () => {
  it('is left to the user’s choice, and the window says when one was kept', async () => {
    const off = setup();
    await off.flow.open();
    expect(off.flow.current().kept).toBe(false);
    const on = setup({ deps: { keep: async () => true } });
    await on.flow.open();
    expect(on.flow.current().kept).toBe(true);
  });
});
