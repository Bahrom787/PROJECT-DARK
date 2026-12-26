/**
 * 2.4.0-beta.2: one group for each point of the audit of beta.1 (docs/AUDIT_2.4.md, "beta.2").
 * The steps run with the real AI client against a stand-in server on 127.0.0.1 that answers as LM
 * Studio or as Magnitude; the assistant's own class runs with a stand-in for Electron.
 */
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getHeapSnapshot, setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newProviderConfig } from '@shared/ai';
import { translator } from '@shared/i18n';
import { chooseDisplay, pictureDestination, privateAreas, screenSystemPrompt, toPixels, type PictureEdit, type ReadLine, type ScreenDisplay, type ScreenState } from '@shared/screen-ai';
import { defaultSettings, parseSettingsLenient, type Settings } from '@shared/settings';
import { AiClient } from '../../src/main/ai/client';
import type { AiManager } from '../../src/main/ai/ai-manager';
import type { AppDatabase } from '../../src/main/db/database';

// ---------------- a stand-in for Electron ----------------

const electron = vi.hoisted(() => {
  const windows: { visible: boolean; destroyed: boolean; sent: unknown[] }[] = [];
  const keys = new Map<string, () => void>();
  const on = () => undefined;
  class BrowserWindow {
    visible = false;
    destroyed = false;
    sent: unknown[] = [];
    webContents = { on, setWindowOpenHandler: on, loadURL: async () => undefined, isLoading: () => false, send: (_c: string, state: unknown) => this.sent.push(state) };
    constructor() {
      windows.push(this);
    }
    on = on;
    setAlwaysOnTop = on;
    setVisibleOnAllWorkspaces = on;
    setBounds = on;
    moveTop = on;
    isVisible = () => this.visible;
    isDestroyed = () => this.destroyed;
    showInactive = () => void (this.visible = true);
    hide = () => void (this.visible = false);
    destroy = () => void (this.destroyed = true);
  }
  const display = { id: 1, label: 'M1', bounds: { x: 0, y: 0, width: 800, height: 600 }, workArea: { x: 0, y: 0, width: 800, height: 600 }, scaleFactor: 1 };
  const picture = { png: Buffer.from([0x89, 1, 2, 3]), wait: null as Promise<void> | null, taken: 0 };
  return {
    windows,
    keys,
    picture,
    module: {
      app: { getPath: () => '/nowhere', isPackaged: true },
      BrowserWindow,
      dialog: {},
      shell: {},
      session: { defaultSession: {} },
      systemPreferences: { getMediaAccessStatus: () => 'granted' },
      utilityProcess: {},
      nativeImage: {},
      globalShortcut: { register: (k: string, act: () => void) => (keys.set(k, act), true), unregister: (k: string) => keys.delete(k) },
      screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display], getCursorScreenPoint: () => ({ x: 0, y: 0 }), getDisplayNearestPoint: () => display },
      desktopCapturer: {
        getSources: async () => {
          picture.taken++;
          await picture.wait;
          return [{ display_id: '1', thumbnail: { isEmpty: () => false, toPNG: () => Buffer.from(picture.png) } }];
        },
      },
    },
  };
});
vi.mock('electron', () => electron.module);
const ocrDir = mkdtempSync(join(tmpdir(), 'aether-ocr-'));
vi.mock('../../src/main/paths', () => ({ PRELOAD_INTERNAL: '', get OCR_DIR() { return ocrDir; } }));
vi.mock('../../src/main/screen/ocr-process?modulePath', () => ({ default: '' }));
const { ScreenAssistant } = await import('../../src/main/managers/screen-assistant');
const { ScreenFlow } = await import('../../src/main/screen/screen-flow');
type FlowDeps = ConstructorParameters<typeof ScreenFlow>[0];

// ---------------- a stand-in server ----------------

interface Seen {
  url: string;
  model: string;
  images: number;
}
let server: Server;
let origin = '';
let seen: Seen[] = [];
let hold: Promise<void> | null = null;
/** What the server does with a chat request once it has all of it. */
let then: 'answer' | 'break' | 'web-page' = 'answer';
let bodies: string[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    const json = (body: unknown) => void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.url === '/v1/models') return json({ data: [{ id: 'qwen-vl' }, { id: 'text-only' }] });
    if (req.url === '/api/v0/models') return json({ data: [{ id: 'qwen-vl', type: 'vlm', state: 'loaded' }, { id: 'text-only', type: 'llm', state: 'loaded' }] });
    if (req.url === '/inference/v1/models') {
      const model = (id: string, input: string[]) => ({ id, name: id, context_length: 32768, architecture: { input_modalities: input, output_modalities: ['text'] }, supported_parameters: ['temperature'] });
      return json({ object: 'list', data: [model('qwen3-30b', ['text']), model('qwen3.5-9b-vl', ['text', 'image'])] });
    }
    if (req.method !== 'POST') return void res.writeHead(404).end();
    let size = '';
    req.on('data', (c: Buffer) => (size += c.toString()));
    req.on('end', () => {
      bodies.push(size);
      const body = JSON.parse(size) as { model: string; messages: { content: unknown }[] };
      size = '';
      seen.push({ url: req.url ?? '', model: body.model, images: JSON.stringify(body.messages).split('data:image/').length - 1 });
      void (hold ?? Promise.resolve()).then(() => {
        if (then === 'break') return void res.destroy();
        if (then === 'web-page') return void res.writeHead(200, { 'content-type': 'text/html' }).end('<h1>It works</h1>');
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: '**1.** Step 1: …' } }] })}\n\ndata: [DONE]\n\n`);
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
  rmSync(ocrDir, { recursive: true, force: true });
});
beforeEach(() => {
  seen = [];
  bodies = [];
  hold = null;
  then = 'answer';
  electron.windows.length = 0;
  electron.keys.clear();
  Object.assign(electron.picture, { wait: null, taken: 0 });
});

const ALL: PictureEdit = { crop: null, hide: [] };
const DISPLAYS: ScreenDisplay[] = [1, 2].map((id) => ({ id, name: `M${id}`, width: 800, height: 600, scale: 1, primary: id === 1, workArea: { x: 0, y: 0, width: 800, height: 600 } }));

function setup(o: { kind?: 'lmstudio' | 'magnitude'; model?: string; baseUrl?: string; deps?: Partial<FlowDeps>; displays?: ScreenDisplay[]; picture?: () => Buffer } = {}) {
  const settings = defaultSettings();
  settings.ai.providers = [newProviderConfig('p1', o.kind ?? 'lmstudio', { name: 'Server', baseUrl: o.baseUrl ?? (o.kind === 'magnitude' ? origin : `${origin}/v1`), model: o.model ?? (o.kind === 'magnitude' ? 'qwen3.5-9b-vl' : 'qwen-vl') })];
  settings.ai.activeProviderId = 'p1';
  const hosts: string[] = [];
  const client = new AiClient({
    fetch: (url, init) => {
      hosts.push(new URL(url).host);
      return fetch(url.replace(new URL(url).origin, origin), init);
    },
    provider: (id) => settings.ai.providers.find((p) => p.id === id),
    getKey: () => null,
    emit: () => undefined,
    emitStatus: () => undefined,
  });
  const state = { on: true };
  const taken: { display: number; picture: Buffer }[] = [];
  const states: ScreenState[] = [];
  const edits: PictureEdit[] = [];
  let n = 0;
  const flow = new ScreenFlow({
    active: () => state.on,
    settings: () => settings,
    language: () => 'Russian',
    t: (text) => text,
    displays: () => o.displays ?? DISPLAYS,
    cursorDisplay: () => 1,
    mayCapture: () => true,
    requestAccess: async () => undefined,
    capture: async (d) => {
      const picture = o.picture?.() ?? Buffer.from([0x89, 1, 2, 3]);
      taken.push({ display: d.id, picture });
      return picture;
    },
    edit: (picture, edit) => (edits.push(edit), Buffer.from(picture)),
    keep: async () => false,
    lastStatus: (id) => client.lastStatus(id) ?? null,
    check: (id) => client.check(id),
    ask: (request, onEvent) => client.complete(request, onEvent),
    cancel: (id) => client.cancel(id),
    chooseModel: () => undefined,
    changed: (s) => states.push(s),
    newId: () => String(++n),
    now: () => 1_000,
    ...o.deps,
  });
  const send = (edit = ALL) => flow.confirm(edit, flow.current().target?.address ?? '');
  /** Edits the connection as Settings does: a new value, then the notice of the change. */
  const change = (patch: { baseUrl?: string; kind?: 'magnitude' }) => {
    settings.ai.providers = settings.ai.providers.map((p) => ({ ...p, ...patch }));
    flow.connectionChanged();
  };
  return { flow, settings, state, taken, states, edits, send, hosts, change, client };
}

function assistant(stored: Record<string, unknown> = {}) {
  const db = { getJson: (k: string) => stored[k] ?? null, setJson: (k: string, v: unknown) => void (stored[k] = v) } as unknown as AppDatabase;
  const settings = defaultSettings();
  const it = new ScreenAssistant({
    db,
    settings: () => settings,
    save: () => undefined,
    ai: { status: () => null, check: async () => ({ state: 'offline', models: [] }) } as unknown as AiManager,
    translator: () => translator('en'),
    restart: () => undefined,
    openSettings: () => undefined,
  });
  return { it, stored, settings };
}

// ---------------- the ten points ----------------

describe('1. off until the user turns it on', () => {
  it('takes no keys, no picture and opens no window after an installation', async () => {
    const { it: a } = assistant();
    a.applyShortcut();
    a.pressed();
    await a.newPicture(null);
    expect(a.active).toBe(false);
    expect(electron.keys.size).toBe(0);
    expect(electron.picture.taken).toBe(0);
    expect(electron.windows).toHaveLength(0);
  });
  it('is off after an update from beta.1 too, where it was on without being asked for', () => {
    const settings = parseSettingsLenient({ screenAi: { enabled: true, mode: 'answers', fontSize: 18 } });
    expect(settings.screenAi).not.toHaveProperty('enabled');
    expect(settings.screenAi).toMatchObject({ fontSize: 18, firstMode: 'explain' });
    const { it: a, stored } = assistant({ 'screenAi.permissions': [{ providerId: 'p1', origin: 'https://api.example.com', name: 'A', at: 1 }] });
    expect(a.active).toBe(false);
    // "Always send" of beta.1 is gone with it.
    expect(stored['screenAi.permissions']).toBeNull();
  });
  it('turned on, it takes its keys; turned off, it gives them back', () => {
    const { it: a } = assistant();
    a.setActive(true);
    expect([...electron.keys.keys()]).toHaveLength(1);
    a.setActive(false);
    expect(electron.keys.size).toBe(0);
  });
});

describe('2. the picture is shown before any model gets it', () => {
  it('a model on this computer waits for Send as well', async () => {
    const { flow, send } = setup();
    await flow.open();
    expect(flow.current()).toMatchObject({ phase: 'review', target: { network: 'this-device' } });
    expect(seen).toHaveLength(0);
    await send();
    expect(seen).toHaveLength(1);
  });
  it('only what is left after the edit is sent, and the whole picture is overwritten', async () => {
    const { flow, send, edits, taken } = setup({ deps: { edit: () => Buffer.from([0xff, 7]) } });
    void edits;
    await flow.open();
    const whole = taken[0]!.picture;
    await send({ crop: { x: 0, y: 0, width: 0.5, height: 0.5 }, hide: [] });
    expect([...whole]).toEqual([0, 0, 0, 0]);
    expect(flow.currentPicture()).toEqual(Buffer.from([0xff, 7]));
  });
  it('nothing is sent when the edit fails', async () => {
    const { flow, send } = setup({
      deps: {
        edit: () => {
          throw new Error('broken');
        },
      },
    });
    await flow.open();
    await send();
    expect(seen).toHaveLength(0);
    expect(flow.current()).toMatchObject({ phase: 'review', message: 'broken' });
  });
  it('a marked area covers every pixel it touches', () => {
    expect(toPixels({ x: 0.105, y: 0.105, width: 0.1, height: 0.1 }, 100, 100)).toEqual({ x: 10, y: 10, width: 11, height: 11 });
    expect(toPixels({ x: 0.99, y: 0, width: 0.01, height: 1 }, 100, 50)).toEqual({ x: 99, y: 0, width: 1, height: 50 });
  });
});

describe('3. another monitor is never taken by itself', () => {
  const fixed = { id: 9, name: 'Gone', width: 800, height: 600, unique: true };
  it('the chosen one is not connected: nothing is taken until the user picks one', async () => {
    const { flow, settings, taken } = setup();
    Object.assign(settings.screenAi, { display: 'fixed', fixedDisplay: fixed });
    await flow.open();
    expect(taken).toEqual([]);
    expect(flow.current()).toMatchObject({ phase: 'no-monitor', takenAt: null, displays: [{ id: 1 }, { id: 2 }] });
    await flow.open(2);
    expect(taken.map((x) => x.display)).toEqual([2]);
  });
  it('one picked in the window that is unplugged before the click is not replaced either', async () => {
    const { flow, taken } = setup({ displays: [DISPLAYS[0]!] });
    await flow.open(2);
    expect(taken).toEqual([]);
    expect(flow.current().phase).toBe('no-monitor');
  });
});

describe('4. turning it off while a picture is taken', () => {
  it('shows nothing, sends nothing and overwrites the picture', async () => {
    let go = () => {};
    const gate = new Promise<void>((resolve) => (go = resolve));
    const picture = Buffer.from([0x89, 1, 2, 3]);
    const { flow, state, states } = setup({ deps: { capture: () => gate.then(() => picture) } });
    const opening = flow.open();
    state.on = false;
    go();
    await opening;
    expect(states.every((s) => s.phase === 'closed')).toBe(true);
    expect(flow.isOpen).toBe(false);
    expect([...picture]).toEqual([0, 0, 0, 0]);
  });
  it('the same in the assistant itself: its window is never shown and is gone', async () => {
    let go = () => {};
    electron.picture.wait = new Promise<void>((resolve) => (go = resolve));
    const { it: a } = assistant();
    a.setActive(true);
    const opening = a.newPicture(null);
    await vi.waitFor(() => expect(electron.picture.taken).toBe(1));
    a.setActive(false);
    go();
    await opening;
    expect(a.state().phase).toBe('closed');
    expect(electron.windows.length).toBeGreaterThan(0);
    expect(electron.windows.every((w) => w.destroyed && !w.visible)).toBe(true);
  });
  it('off and on again meanwhile: the picture of before is not shown', async () => {
    let go = () => {};
    electron.picture.wait = new Promise<void>((resolve) => (go = resolve));
    const { it: a } = assistant();
    a.setActive(true);
    const opening = a.newPicture(null);
    await vi.waitFor(() => expect(electron.picture.taken).toBe(1));
    a.setActive(false);
    a.setActive(true);
    go();
    await opening;
    expect(a.state().phase).toBe('closed');
  });
});

describe('5. consent is for one exact address', () => {
  const REMOTE = 'https://api.example.com/v1';
  it('Send for the address the window showed does not send to another one', async () => {
    const { flow, settings, hosts } = setup({ baseUrl: REMOTE });
    await flow.open();
    const shown = flow.current().target!.address;
    settings.ai.providers = settings.ai.providers.map((p) => ({ ...p, baseUrl: 'https://api.example.com/v2' }));
    await flow.confirm(ALL, shown);
    expect(hosts).toEqual([]);
    expect(flow.current()).toMatchObject({ phase: 'review', moved: true, target: { address: 'https://api.example.com/v2' } });
  });
  it('a change of the path, the kind or the key ends it: the next question asks first', async () => {
    for (const how of ['path', 'kind', 'key'] as const) {
      const { flow, send, change } = setup({ baseUrl: REMOTE });
      await flow.open();
      await send();
      seen = [];
      if (how === 'path') change({ baseUrl: 'https://api.example.com/v1/other' });
      else if (how === 'kind') change({ kind: 'magnitude' });
      else flow.connectionChanged('p1');
      await flow.ask('Why?');
      expect(flow.current().phase, how).toBe('review');
      expect(seen, how).toHaveLength(0);
    }
  });
  it('changing back does not bring it back', async () => {
    const { flow, send, change } = setup({ baseUrl: REMOTE });
    await flow.open();
    await send();
    change({ baseUrl: 'https://other.example.net/v1' });
    change({ baseUrl: REMOTE });
    seen = [];
    await flow.ask('Why?');
    expect(flow.current().phase).toBe('review');
    expect(seen).toHaveLength(0);
  });
  it('a picture still waiting its turn is called off when the address changes', async () => {
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    const { flow, send, change, client } = setup();
    const chat = client.complete({ requestId: 'chat', providerId: 'p1', messages: [{ role: 'user', content: 'hi' }] });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    await flow.open();
    const sending = send();
    await vi.waitFor(() => expect(flow.current().delivery?.status).toBe('queued'));
    change({ baseUrl: `${origin}/other/v1` });
    release();
    await Promise.all([chat, sending]);
    expect(seen.map((x) => x.images)).toEqual([0]);
    expect(flow.current().delivery?.status).toBe('not-sent');
  });
  it('an unrelated change of the settings does not end it', async () => {
    const { flow, send, change } = setup();
    await flow.open();
    await send();
    change({});
    await flow.ask('Why?');
    expect(flow.current().phase).toBe('answer');
    expect(seen).toHaveLength(2);
  });
});

describe('6. nothing of the picture stays', () => {
  it('its bytes are overwritten when the window closes, and the window is destroyed', async () => {
    const { flow, taken, send } = setup();
    await flow.open();
    await send();
    const sent = flow.currentPicture()!;
    flow.close();
    expect([...taken[0]!.picture, ...sent].every((b) => b === 0)).toBe(true);
    expect(flow.currentPicture()).toBeNull();
    const { it: a } = assistant();
    a.setActive(true);
    await a.newPicture(null);
    expect(a.state().phase).toBe('no-connection');
    a.steps.close();
    expect(electron.windows.every((w) => w.destroyed)).toBe(true);
  });
  it('after closing, a search of the whole program memory finds no copy of what was sent', async () => {
    setFlagsFromString('--expose-gc');
    const gc = runInNewContext('gc') as () => void;
    /** Counts copies in the heap; the text looked for is kept backwards so it does not find itself. */
    const copies = async (backwards: string) => {
      for (let i = 0; i < 5; i++) {
        gc();
        await new Promise((r) => setTimeout(r, 20));
      }
      let text = '';
      let found = 0;
      for await (const chunk of getHeapSnapshot()) {
        text = text.slice(-200) + String(chunk);
        const forwards = [...backwards].reverse().join('');
        if (text.includes(forwards)) found++;
      }
      return found;
    };
    const backwards: string[] = [];
    const { flow, send } = setup({
      picture: () => {
        const p = Buffer.concat([Buffer.from([0x89]), randomBytes(3000)]);
        backwards.push([...p.toString('base64').slice(100, 160)].reverse().join(''));
        return p;
      },
    });
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    await flow.open();
    const sending = send();
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    // While it is being sent there are copies, so the search can find one.
    expect(await copies(backwards[0]!)).toBeGreaterThan(0);
    release();
    await sending;
    expect(flow.current().turns[0]?.status).toBe('done');
    flow.close();
    seen = [];
    bodies = [];
    expect(await copies(backwards[0]!)).toBe(0);
  }, 60_000);
});

describe('7. the window says where the picture is', () => {
  it('taken and not sent, sending, sent, with the address and the time', async () => {
    const { flow, send, states } = setup();
    await flow.open();
    expect(flow.current()).toMatchObject({ takenAt: 1_000, delivery: null });
    await send();
    const steps = states.map((s) => s.delivery?.status).filter((x, i, all) => x && x !== all[i - 1]);
    expect(steps).toEqual(['sending', 'sent']);
    expect(flow.current().delivery).toMatchObject({ status: 'sent', address: `${origin}/v1`, at: 1_000 });
  });
  it('waiting behind another request is not called sent, and stopping it there leaves it not sent', async () => {
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    const { flow, send, client } = setup();
    const chat = client.complete({ requestId: 'chat', providerId: 'p1', messages: [{ role: 'user', content: 'hi' }] });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    await flow.open();
    const sending = send();
    await vi.waitFor(() => expect(flow.current().delivery?.status).toBe('queued'));
    flow.stop();
    release();
    await Promise.all([chat, sending]);
    expect(flow.current().delivery?.status).toBe('not-sent');
    expect(seen).toHaveLength(1);
  });
  it('a server that is off: not delivered', async () => {
    const { flow, send } = setup({ deps: { ask: async () => ({ text: '', reasoning: '', error: { code: 'unreachable', message: 'off' } }) } });
    await flow.open();
    await send();
    expect(flow.current()).toMatchObject({ delivery: { status: 'failed' }, turns: [{ status: 'error' }] });
  });
});

describe('8. text read on this computer', () => {
  const line = (text: string, y: number): ReadLine => ({ text, words: text.split(' ').map((w, i) => ({ text: w, box: { x: i * 0.1, y, width: 0.09, height: 0.02 } })) });
  it('suggests hiding addresses, phone and card numbers, passwords and keys', () => {
    for (const text of ['почта ivan.petrov@example.com', 'mail ivan. petrov@example.com today', 'Тел. +998 90 123-45-67', 'карта 4111 1111 1111 1111', 'пароль: hunter22', 'key sk-ant-abcdefghijklmnopqrstuvwxyz']) expect(privateAreas([line(text, 0.5)]), text).toHaveLength(1);
    const [area] = privateAreas([line('Tel. +998 90 123-45-67 home', 0.5)]);
    expect(area!.x).toBeCloseTo(0.097);
    expect(area!.x + area!.width).toBeCloseTo(0.393);
  });
  it('leaves tasks and ordinary numbers alone', () => {
    for (const text of ['3. She went home early', '5. 4x − 3 = 0', 'В 2026 году продали 1 250 000 билетов', '12.5 + 7.25 = 19.75', 'Пн 14 Вт 27 Ср 9']) expect(privateAreas([line(text, 0.5)]), text).toEqual([]);
  });
});

describe('9. explanations step by step come first', () => {
  it('are what the window shows first and what the model is asked for', async () => {
    const { flow, send } = setup();
    await flow.open();
    expect(flow.current().mode).toBe('explain');
    await send();
    const prompt = screenSystemPrompt('explain', 'Russian', false);
    expect(prompt).toContain('each step on a line of its own');
    // The answer comes after the steps, so there is something to think about first.
    expect(prompt.indexOf('step by step')).toBeLessThan(prompt.indexOf('Finish the task with its answer'));
  });
});

describe('10. the assistant stays visible', () => {
  it('nothing in Aether hides a window from capture or gets around protected content', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    for (const file of files) {
      const code = readFileSync(join('src', file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/setContentProtection|contentProtection|WDA_EXCLUDEFROMCAPTURE|setExcludedFromShownWindowsMenu|setTitle\(['"](?!Aether)/);
    }
  });
});

describe('Magnitude and LM Studio', () => {
  it('both get the picture at their own chat address, after Send', async () => {
    for (const [kind, url, model] of [['magnitude', '/inference/v1/chat/completions', 'qwen3.5-9b-vl'], ['lmstudio', '/v1/chat/completions', 'qwen-vl']] as const) {
      seen = [];
      const { flow, send } = setup({ kind });
      await flow.open();
      expect(flow.current()).toMatchObject({ phase: 'review', target: { vision: true } });
      await send();
      expect(seen).toEqual([{ url, model, images: 1 }]);
      expect(flow.current().turns).toMatchObject([{ status: 'done' }]);
    }
  });
  it('a text model of either is named before the picture is even looked over, with those that read pictures', async () => {
    for (const [kind, model, choice] of [['magnitude', 'qwen3-30b', 'qwen3.5-9b-vl'], ['lmstudio', 'text-only', 'qwen-vl']] as const) {
      const { flow } = setup({ kind, model });
      await flow.open();
      expect(flow.current()).toMatchObject({ phase: 'no-vision', choices: [choice] });
      expect(seen).toHaveLength(0);
    }
  });
  it('the settings of both connections are left as they were', () => {
    const before = { ai: { providers: [{ ...newProviderConfig('m', 'magnitude', { name: 'PC', baseUrl: 'http://127.0.0.1:10100', model: 'qwen3-30b' }), params: { ...newProviderConfig('m', 'magnitude').params, reasoningEffort: 'high' as const } }], activeProviderId: 'm' } } as unknown as Settings;
    expect(parseSettingsLenient(before).ai.providers).toEqual(before.ai.providers);
  });
});

describe('found in the review of these fixes', () => {
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it('a picture that arrived is never called not sent or not delivered later', async () => {
    const { flow, send, client } = setup();
    await flow.open();
    await send();
    expect(flow.current().delivery?.status).toBe('sent');
    // A question that waits behind a chat and is stopped there.
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    const chat = client.complete({ requestId: 'chat', providerId: 'p1', messages: [{ role: 'user', content: 'hi' }] });
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    const asking = flow.ask('Why?');
    await vi.waitFor(() => expect(flow.current().turns).toHaveLength(2));
    expect(flow.current().delivery?.status).toBe('sent');
    flow.stop();
    await asking;
    expect(flow.current().delivery?.status).toBe('sent');
    release();
    await chat;
  });
  it('a server that breaks off may have the picture; one that answers with something else has it', async () => {
    then = 'break';
    const a = setup();
    await a.flow.open();
    await a.send();
    expect(a.flow.current()).toMatchObject({ delivery: { status: 'maybe' }, turns: [{ status: 'error' }] });
    then = 'web-page';
    const b = setup();
    await b.flow.open();
    await b.send();
    expect(b.flow.current()).toMatchObject({ delivery: { status: 'sent' }, turns: [{ status: 'error' }] });
  });
  it('stopped before any answer: the server may have it. Not connected at all: not delivered', async () => {
    hold = new Promise(() => undefined);
    const a = setup();
    await a.flow.open();
    const sending = a.send();
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(a.flow.current().delivery?.status).toBe('sending');
    a.flow.stop();
    await sending;
    expect(a.flow.current().delivery?.status).toBe('maybe');
    const refused = Object.assign(new TypeError('fetch failed'), { cause: new Error('connect ECONNREFUSED 127.0.0.1:1') });
    const { flow } = a;
    flow.close();
    const client = new AiClient({ fetch: async () => Promise.reject(refused), provider: () => a.settings.ai.providers[0], getKey: () => null, emit: () => undefined, emitStatus: () => undefined });
    const b = setup({ deps: { check: async () => Promise.reject(refused), ask: (r, on) => client.complete(r, on) } });
    await b.flow.open();
    await b.send();
    expect(b.flow.current().delivery?.status).toBe('failed');
  });
  it('a second server is listed next to the first, not instead of it', async () => {
    const { flow, send, change } = setup();
    await flow.open();
    await send();
    change({ baseUrl: `${origin}/inference/v1` });
    await flow.ask('Why?');
    await send();
    expect(flow.current().earlier).toMatchObject([{ status: 'sent', address: `${origin}/v1` }]);
    expect(flow.current().delivery).toMatchObject({ status: 'sent', address: `${origin}/inference/v1` });
  });
  it('answers from before a new look at the picture do not go to the next server', async () => {
    const { flow, send, change } = setup();
    await flow.open();
    await send();
    change({ baseUrl: `${origin}/inference/v1` });
    await flow.ask('Why?');
    expect(flow.current().phase).toBe('review');
    await send({ crop: null, hide: [{ x: 0, y: 0, width: 0.5, height: 0.5 }] });
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('Why?');
    expect(bodies[1]).not.toContain('Step 1: …');
  });
  it('Send pressed under an earlier picture does not send the new one', async () => {
    const { flow } = setup();
    await flow.open();
    const { picture, target } = flow.current();
    await flow.open();
    await flow.confirm(ALL, target!.address, picture);
    expect(seen).toHaveLength(0);
    expect(flow.current().phase).toBe('review');
  });
  it('a question asked while another answer is written is refused, so the window can keep it', async () => {
    const { flow, send } = setup();
    await flow.open();
    expect(flow.canAsk).toBe(false);
    await send();
    expect(flow.canAsk).toBe(true);
    const other = flow.setMode('answers');
    expect(flow.canAsk).toBe(false);
    await other;
    expect(flow.canAsk).toBe(true);
  });
  it('a monitor that now has the number of the chosen one is not taken for it', () => {
    const want = { id: 2, name: 'DELL', width: 800, height: 600, unique: true };
    const pick = (displays: ScreenDisplay[], fixedDisplay: typeof want | null = want) => chooseDisplay(displays, { display: 'fixed', fixedDisplay }, 1);
    expect(pick(DISPLAYS)).toEqual({ display: null, missing: true });
    expect(pick([DISPLAYS[1]!, { ...DISPLAYS[0]!, name: 'DELL' }])).toMatchObject({ display: { id: 1 } });
    expect(pick([{ ...DISPLAYS[1]!, name: 'DELL', width: 1024 }])).toMatchObject({ display: { id: 2 } });
    expect(pick(DISPLAYS, null)).toEqual({ display: null, missing: true });
  });
  it('a cloud model of an Ollama in the network is named with both addresses', () => {
    expect(pictureDestination('http://192.168.1.20:11434/v1', 'qwen3-vl:235b-cloud')).toEqual({ address: 'http://192.168.1.20:11434/v1 → https://ollama.com', network: 'internet' });
  });
  it('a request stopped in the queue is let go at once, not when the one before it ends', async () => {
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    const { client } = setup();
    const chat = client.complete({ requestId: 'chat', providerId: 'p1', messages: [{ role: 'user', content: 'hi' }] });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    const second = client.complete({ requestId: 'second', providerId: 'p1', messages: [{ role: 'user', content: 'x' }] });
    const third = client.complete({ requestId: 'third', providerId: 'p1', messages: [{ role: 'user', content: 'y' }] });
    client.cancel('second');
    expect(await second).toMatchObject({ cancelled: true });
    expect(client.metrics().queued).toBe(1);
    release();
    expect((await chat).text).not.toBe('');
    expect((await third).text).not.toBe('');
    expect(seen).toHaveLength(2);
  });
  it('reading the text ends with its picture, also when the process was still starting', async () => {
    for (const name of ['rus', 'eng', 'uzb']) writeFileSync(join(ocrDir, `${name}.traineddata.gz`), gzipSync('x'));
    writeFileSync(join(ocrDir, 'tesseract.wasm'), 'x');
    const children: (EventEmitter & { kill: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> })[] = [];
    Object.assign(electron.module.utilityProcess, { fork: () => (children.push(Object.assign(new EventEmitter(), { kill: vi.fn(), postMessage: vi.fn() })), children.at(-1)) });
    Object.assign(electron.module.nativeImage, { createFromBuffer: () => ({ getSize: () => ({ width: 10, height: 10 }) }) });
    const { it: a, settings } = assistant();
    settings.ai.providers = [newProviderConfig('p1', 'openai-compatible', { name: 'S', baseUrl: 'https://api.example.com/v1', model: 'm' })];
    a.setActive(true);
    await a.newPicture(null);
    expect(a.state().phase).toBe('review');
    const reading = a.readText().then(() => 'read', () => 'stopped');
    await vi.waitFor(() => expect(children).toHaveLength(1));
    await a.newPicture(null);
    expect(await reading).toBe('stopped');
    children[0]!.kill.mockClear();
    children[0]!.emit('spawn');
    await flush();
    expect(children[0]!.postMessage).not.toHaveBeenCalled();
    expect(children[0]!.kill).toHaveBeenCalled();
    a.setActive(false);
  });
});
