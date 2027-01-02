/**
 * Stands in for the Swift side in Node, so the real logic bundle (the file the app runs) is
 * tested without a Mac. Files, the database, encryption and the network are real; pages are
 * played: every address "loads" and reports what WKWebView would.
 */
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

type Args = Record<string, unknown>;
export interface FakePage {
  id: number;
  kind: string;
  profile: string;
  url: string;
  title: string;
  entries: { url: string; title: string }[];
  index: number;
  visible: boolean;
  bounds: Args | null;
  closed: boolean;
  /** Events sent to the page, by channel. */
  sent: { channel: string; payload: unknown }[];
}

export class FakeIphone {
  readonly root = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-ios-'));
  readonly pages = new Map<number, FakePage>();
  readonly posts: { method: string; args: Args }[] = [];
  readonly logs: string[] = [];
  readonly failures: string[] = [];
  /** Answers of pages to scripts: a function by what the script contains. */
  readonly scripts: [RegExp, unknown][] = [];
  /** The user's answers to questions (button numbers) and files they pick. */
  answers: number[] = [];
  picked: string[] = [];
  exported: { name: string; bytes: Buffer }[] = [];
  compiled = new Map<string, string>();
  private readonly databases: DatabaseSync[] = [];
  private readonly key = crypto.randomBytes(32);
  private readonly timers = new Map<number, NodeJS.Timeout>();
  private readonly calls = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private readonly requests = new Map<number, AbortController>();
  private context: { aetherHost: { receive(type: string, json: string): void; timer(id: number): void } } | null = null;
  private nextCall = 1;
  languages = ['ru-RU'];

  constructor(private readonly bundle: string) {
    for (const d of ['data', 'documents/Downloads', 'tmp']) fs.mkdirSync(path.join(this.root, d), { recursive: true });
  }

  real(p: string): string {
    if (!/^\/(data|documents|tmp|export|folders|app)(\/|$)/.test(p)) throw Object.assign(new Error(`Not a path of the app: ${p}`), { code: 'EACCES' });
    return path.join(this.root, path.normalize(p));
  }

  /** Runs the bundle with nothing but the language itself around it, as JavaScriptCore does. */
  start(): void {
    const host = {
      sync: (method: string, args: string) => this.answer(() => this.call(method, JSON.parse(args) as Args)),
      post: (method: string, args: string) => {
        const a = JSON.parse(args) as Args;
        this.posts.push({ method, args: a });
        this.posted(method, a);
      },
      request: (id: number, method: string, args: string) => {
        const a = JSON.parse(args) as Args;
        setImmediate(() => {
          void (async () => {
            try {
              const ok: unknown = await this.call(method, a);
              this.receive('host.answer', { id, ok: ok ?? null });
            } catch (error) {
              const e = error as NodeJS.ErrnoException;
              this.receive('host.answer', { id, error: e.message, code: e.code });
            }
          })();
        });
      },
      timer: (id: number, ms: number) => void this.timers.set(id, setTimeout(() => this.context?.aetherHost.timer(id), ms)),
      clearTimer: (id: number) => clearTimeout(this.timers.get(id)),
      toBase64: (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
      fromBase64: (text: string) => this.array(Buffer.from(text, 'base64')),
      log: (level: string, text: string) => void this.logs.push(`${level}: ${text}`),
    };
    const sandbox = vm.createContext({ __aetherHost: host, __aetherOwnConsole: true });
    this.makeArray = vm.runInContext('(n) => new Uint8Array(n)', sandbox) as (n: number) => Uint8Array;
    vm.runInContext(fs.readFileSync(this.bundle, 'utf8'), sandbox, { filename: 'core.js' });
    this.context = sandbox as typeof this.context;
  }
  private makeArray: (n: number) => Uint8Array = (n) => new Uint8Array(n);
  /** A typed array of the bundle's own world, as JavaScriptCore would make it. */
  private array(bytes: Buffer): Uint8Array {
    const out = this.makeArray(bytes.length);
    out.set(bytes);
    return out;
  }

  stop(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.context = null;
    for (const d of this.databases) {
      try {
        d.close();
      } catch {
        // Closed by the logic already.
      }
    }
    this.databases.length = 0;
  }
  remove(): void {
    this.stop();
    fs.rmSync(this.root, { recursive: true, force: true });
  }

  receive(type: string, payload: unknown): void {
    this.context?.aetherHost.receive(type, JSON.stringify(payload));
  }
  private answer(run: () => unknown): string {
    try {
      return JSON.stringify({ ok: run() ?? null });
    } catch (error) {
      const e = error as NodeJS.ErrnoException;
      return JSON.stringify({ error: e.message, code: e.code });
    }
  }

  // ---------------- what a page or the interface asks ----------------

  get ui(): FakePage {
    return [...this.pages.values()].find((p) => p.kind === 'ui')!;
  }
  tabs(): FakePage[] {
    return [...this.pages.values()].filter((p) => p.kind === 'tab' && !p.closed);
  }
  /** A call as the bridge makes it. `from` is the page, the interface when left out. */
  invoke<T>(channel: string, args: unknown[] = [], from = this.ui, url = from.url || 'aether://ui/', mainFrame = true): Promise<T> {
    const call = String(this.nextCall++);
    return new Promise<T>((resolve, reject) => {
      this.calls.set(call, { resolve: resolve as (v: unknown) => void, reject });
      this.receive('ipc', { view: from.id, call, channel: `aether:${channel}`, args: JSON.stringify(args), url, mainFrame });
    });
  }
  last<T>(page: FakePage, event: string): T | undefined {
    return page.sent.filter((s) => s.channel === `aether-event:${event}`).at(-1)?.payload as T | undefined;
  }

  // ---------------- the system ----------------

  private posted(method: string, a: Args): void {
    const page = this.pages.get(a['id'] as number);
    switch (method) {
      case 'view.create':
        this.pages.set(a['id'] as number, { id: a['id'] as number, kind: String(a['kind']), profile: String(a['profile']), url: '', title: '', entries: [], index: -1, visible: false, bounds: null, closed: false, sent: [] });
        break;
      case 'view.load':
      case 'view.html':
        if (page) this.load(page, String(a['url']));
        break;
      case 'view.go':
        if (page) this.go(page, page.index + Number(a['by']));
        break;
      case 'view.close':
        if (page) page.closed = true;
        break;
      case 'view.place':
        if (page && a['visible'] !== undefined) page.visible = a['visible'] === true;
        if (page && a['bounds']) page.bounds = a['bounds'] as Args;
        break;
      case 'view.send':
        page?.sent.push({ channel: String(a['channel']), payload: JSON.parse(String(a['payload'])) });
        break;
      case 'ipc.reply': {
        const call = this.calls.get(String(a['call']));
        this.calls.delete(String(a['call']));
        if (a['error'] !== undefined) call?.reject(new Error(String(a['error'])));
        else call?.resolve(JSON.parse(String(a['result'])));
        break;
      }
      case 'net.start':
        void this.fetch(a);
        break;
      case 'net.cancel':
        this.requests.get(a['id'] as number)?.abort();
        break;
    }
  }

  load(page: FakePage, url: string): void {
    page.entries = [...page.entries.slice(0, page.index + 1), { url, title: '' }];
    this.go(page, page.entries.length - 1);
  }
  private go(page: FakePage, index: number): void {
    const entry = page.entries[index];
    if (!entry) return;
    setImmediate(() => {
      if (page.closed) return;
      page.index = index;
      page.url = entry.url;
      entry.title = entry.url.startsWith('http') ? `Title of ${new URL(entry.url).hostname}` : 'Aether';
      const tell = (event: string, more: Args = {}) => this.receive('view', { id: page.id, event, entries: page.entries, index, ...more });
      tell('start', { url: entry.url });
      tell('commit', { url: entry.url });
      tell('title', { title: entry.title });
      tell('finish', { url: entry.url });
    });
  }

  private async fetch(a: Args): Promise<void> {
    const id = a['id'] as number;
    const abort = new AbortController();
    this.requests.set(id, abort);
    try {
      const r = await fetch(String(a['url']), { method: String(a['method']), headers: a['headers'] as Record<string, string>, ...(a['body'] === undefined ? {} : { body: String(a['body']) }), signal: abort.signal });
      this.receive('net.response', { id, status: r.status, statusText: r.statusText, url: r.url, headers: Object.fromEntries(r.headers) });
      for await (const chunk of r.body ?? []) this.receive('net.data', { id, data: Buffer.from(chunk as Uint8Array).toString('base64') });
      this.receive('net.end', { id });
    } catch {
      if (!abort.signal.aborted) this.receive('net.error', { id, code: -1004, description: 'refused' });
    }
  }

  private call(method: string, a: Args): unknown {
    const p = (name = 'path') => this.real(String(a[name]));
    const bytes = (name: string) => Buffer.from(String(a[name]), 'base64');
    switch (method) {
      case 'system.languages':
        return this.languages;
      case 'system.info':
        return { totalMemory: 6e9, freeMemory: 2e9, cpus: [] };
      case 'system.usage':
        return { cpuPercent: 1, memoryKb: 120_000 };
      case 'system.dark':
        return true;
      case 'system.onBattery':
        return false;
      case 'screen.size':
        return { width: 390, height: 844, scale: 3, safe: { x: 0, y: 47, width: 390, height: 763 } };
      case 'crypto.uuid':
        return crypto.randomUUID();
      case 'crypto.random':
        return crypto.randomBytes(Number(a['size'])).toString('base64');
      case 'crypto.scrypt':
        return crypto.scryptSync(String(a['password']), bytes('salt'), Number(a['length']), { N: Number(a['N']), r: Number(a['r']), p: Number(a['p']), maxmem: 1 << 28 }).toString('base64');
      case 'crypto.seal': {
        const c = crypto.createCipheriv('aes-256-gcm', bytes('key'), bytes('iv'));
        c.setAAD(bytes('aad'));
        const data = Buffer.concat([c.update(bytes('data')), c.final()]);
        return { data: data.toString('base64'), tag: c.getAuthTag().toString('base64') };
      }
      case 'crypto.open': {
        const d = crypto.createDecipheriv('aes-256-gcm', bytes('key'), bytes('iv'));
        d.setAAD(bytes('aad'));
        d.setAuthTag(bytes('tag'));
        return Buffer.concat([d.update(bytes('data')), d.final()]).toString('base64');
      }
      case 'keychain.available':
        return true;
      case 'keychain.seal': {
        const iv = crypto.randomBytes(12);
        const c = crypto.createCipheriv('aes-256-gcm', this.key, iv);
        return Buffer.concat([iv, c.update(String(a['text'])), c.final(), c.getAuthTag()]).toString('base64');
      }
      case 'keychain.open': {
        const all = bytes('data');
        const d = crypto.createDecipheriv('aes-256-gcm', this.key, all.subarray(0, 12));
        d.setAuthTag(all.subarray(-16));
        return Buffer.concat([d.update(all.subarray(12, -16)), d.final()]).toString();
      }
      case 'sql.open': {
        const db = new DatabaseSync(p());
        // As Apple's SQLite starts.
        db.exec('PRAGMA legacy_alter_table = ON');
        // Nobody needs these files after a power cut, and flushing them slows every other test down.
        db.exec('PRAGMA synchronous = OFF');
        return this.databases.push(db) - 1;
      }
      case 'sql.exec':
        return void this.databases[a['db'] as number]!.exec(String(a['sql']));
      case 'sql.close':
        return void this.databases[a['db'] as number]!.close();
      case 'sql.run': {
        const s = this.databases[a['db'] as number]!.prepare(String(a['sql']));
        const params = a['params'] as SQLInputValue[];
        if (/^\s*(select|pragma|with)/i.test(String(a['sql']))) return { rows: s.all(...params), changes: 0, lastInsertRowid: 0 };
        const r = s.run(...params);
        return { rows: [], changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
      }
      case 'fs.exists':
        return fs.existsSync(p());
      case 'fs.read':
        return fs.readFileSync(p()).toString('base64');
      case 'fs.write': {
        const data = a['text'] !== undefined ? Buffer.from(String(a['text'])) : bytes('data');
        if (String(a['path']).startsWith('/export/')) return void this.exported.push({ name: path.basename(String(a['path'])), bytes: data });
        return void fs.writeFileSync(p(), data, { flag: a['append'] ? 'a' : a['exclusive'] ? 'wx' : 'w' });
      }
      case 'fs.mkdir':
        return void fs.mkdirSync(p(), { recursive: true });
      case 'fs.rename':
        return fs.renameSync(p('from'), p('to'));
      case 'fs.copy':
        return fs.copyFileSync(p('from'), p('to'));
      case 'fs.remove':
        return fs.rmSync(p(), { force: a['force'] === true });
      case 'fs.realpath':
        return String(a['path']);
      case 'fs.stat':
      case 'fs.list': {
        const stat = (full: string) => {
          const s = a['link'] ? fs.lstatSync(full) : fs.statSync(full);
          return { size: s.size, mtimeMs: s.mtimeMs, type: s.isDirectory() ? 'directory' : s.isSymbolicLink() ? 'link' : 'file' };
        };
        return method === 'fs.stat' ? stat(p()) : fs.readdirSync(p()).map((name) => ({ name, ...stat(path.join(p(), name)) }));
      }
      case 'dialog.ask':
        return this.answers.shift() ?? a['cancelId'];
      case 'dialog.open':
        return this.picked.splice(0);
      case 'view.restore': {
        const page = this.pages.get(a['id'] as number)!;
        page.entries = [(a['entries'] as FakePage['entries'])[a['index'] as number]!];
        this.go(page, 0);
        return { restored: false };
      }
      case 'view.eval': {
        // Swift runs it as the value of an expression, so that is what it has to be.
        new vm.Script(`(async () => { return await (\n${String(a['code'])}\n); })`);
        const found = this.scripts.find(([match]) => match.test(String(a['code'])));
        return found ? JSON.stringify(found[1]) : null;
      }
      case 'view.capture':
        return null;
      case 'image.size':
        return { width: 100, height: 50 };
      case 'image.read':
        return Buffer.from('picture').toString('base64');
      case 'shield.use':
        return this.compiled.has(String(a['name']));
      case 'shield.compile':
        return void this.compiled.set(String(a['name']), String(a['rules']));
      case 'profile.cookies':
        return [];
      case 'profile.clear':
      case 'system.openUrl':
      case 'system.openPath':
        return null;
      case 'picture.take':
        return { data: Buffer.from('shared screenshot').toString('base64') };
      case 'ocr.read':
        return [{ text: 'Hello', words: [{ text: 'Hello', box: { x: 0, y: 0, width: 1, height: 0.1 } }] }];
      case 'pdf.text':
        return { text: 'PDF text', pages: 1 };
      default:
        throw new Error(`The fake iPhone has no ${method}`);
    }
  }
}
