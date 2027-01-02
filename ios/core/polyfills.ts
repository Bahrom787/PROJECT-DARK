/**
 * What a bare JavaScriptCore context lacks and Aether's logic expects from Node. This file is the
 * first import of main.ts, so it runs before anything that needs it.
 */
import 'core-js/web/structured-clone';
import 'core-js/web/url';
import 'core-js/web/url-search-params';
import { Buffer } from './buffer';
import type { NativeHost } from './host';

const g = globalThis as unknown as Record<string, unknown> & { __aetherHost: NativeHost };
const native = g.__aetherHost;
const put = (name: string, value: unknown) => {
  if (g[name] === undefined) g[name] = value;
};

// ---------------- console ----------------
const text = (v: unknown): string => {
  if (v instanceof Error) return `${v.name}: ${v.message}\n${v.stack ?? ''}`;
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
};
const line = (level: string) => (...args: unknown[]) => native.log(level, args.map(text).join(' ').slice(0, 4000));
if (!g['console'] || g['__aetherOwnConsole']) g['console'] = { log: line('info'), info: line('info'), debug: line('debug'), warn: line('warn'), error: line('error') };

// ---------------- timers ----------------
class Timer {
  constructor(readonly id: number) {}
  unref(): this {
    return this;
  }
  ref(): this {
    return this;
  }
}
let nextTimer = 1;
const timers = new Map<number, { run: () => void; every: number | null }>();
function start(fn: (...args: unknown[]) => void, ms: number | undefined, repeat: boolean, args: unknown[]): Timer {
  const id = nextTimer++;
  const delay = Math.max(repeat ? 1 : 0, Number(ms) || 0);
  timers.set(id, { run: () => fn(...args), every: repeat ? delay : null });
  native.timer(id, delay);
  return new Timer(id);
}
/** Called by Swift when a timer is due. */
export function timerFired(id: number): void {
  const timer = timers.get(id);
  if (!timer) return;
  if (timer.every === null) timers.delete(id);
  else native.timer(id, timer.every);
  try {
    timer.run();
  } catch (error) {
    console.error('[timer]', error);
  }
}
const clear = (timer: unknown) => {
  if (!(timer instanceof Timer)) return;
  timers.delete(timer.id);
  native.clearTimer(timer.id);
};
put('setTimeout', (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => start(fn, ms, false, args));
put('setInterval', (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => start(fn, ms, true, args));
put('setImmediate', (fn: (...a: unknown[]) => void, ...args: unknown[]) => start(fn, 0, false, args));
put('clearTimeout', clear);
put('clearInterval', clear);
put('clearImmediate', clear);
put('queueMicrotask', (fn: () => void) => void Promise.resolve().then(fn));

// ---------------- text ----------------
class Utf8Encoder {
  readonly encoding = 'utf-8';
  encode(input = ''): Uint8Array {
    const s = String(input);
    const out = new Uint8Array(s.length * 3);
    let n = 0;
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c >= 0xd800 && c < 0xe000) {
        const next = s.charCodeAt(i + 1);
        if (c < 0xdc00 && next >= 0xdc00 && next < 0xe000) {
          c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
          i++;
        } else c = 0xfffd;
      }
      if (c < 0x80) out[n++] = c;
      else if (c < 0x800) {
        out[n++] = 0xc0 | (c >> 6);
        out[n++] = 0x80 | (c & 63);
      } else if (c < 0x10000) {
        out[n++] = 0xe0 | (c >> 12);
        out[n++] = 0x80 | ((c >> 6) & 63);
        out[n++] = 0x80 | (c & 63);
      } else {
        out[n++] = 0xf0 | (c >> 18);
        out[n++] = 0x80 | ((c >> 12) & 63);
        out[n++] = 0x80 | ((c >> 6) & 63);
        out[n++] = 0x80 | (c & 63);
      }
    }
    return out.slice(0, n);
  }
}
/** UTF-8 only, with the pieces of a stream joined correctly (a letter can be cut in two). */
class Utf8Decoder {
  readonly encoding = 'utf-8';
  private rest: number[] = [];
  private started = false;
  decode(input?: Uint8Array | ArrayBuffer, options: { stream?: boolean } = {}): string {
    const fresh = input ? (input instanceof Uint8Array ? input : new Uint8Array(input)) : new Uint8Array();
    let bytes = fresh;
    if (this.rest.length) {
      bytes = new Uint8Array(this.rest.length + fresh.length);
      bytes.set(this.rest);
      bytes.set(fresh, this.rest.length);
      this.rest = [];
    }
    const parts: string[] = [];
    let units: number[] = [];
    const push = (cp: number) => {
      if (!this.started) {
        this.started = true;
        if (cp === 0xfeff) return;
      }
      if (cp > 0xffff) units.push(0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff));
      else units.push(cp);
      if (units.length > 8000) {
        parts.push(String.fromCharCode(...units));
        units = [];
      }
    };
    let i = 0;
    while (i < bytes.length) {
      const b = bytes[i]!;
      if (b < 0x80) {
        push(b);
        i++;
        continue;
      }
      const need = b >= 0xc2 && b < 0xe0 ? 1 : b >= 0xe0 && b < 0xf0 ? 2 : b >= 0xf0 && b < 0xf5 ? 3 : 0;
      if (!need) {
        push(0xfffd);
        i++;
        continue;
      }
      let cp = b & (need === 1 ? 31 : need === 2 ? 15 : 7);
      let k = 1;
      for (; k <= need && i + k < bytes.length; k++) {
        const c = bytes[i + k]!;
        const low = k === 1 ? (b === 0xe0 ? 0xa0 : b === 0xf0 ? 0x90 : 0x80) : 0x80;
        const high = k === 1 ? (b === 0xed ? 0x9f : b === 0xf4 ? 0x8f : 0xbf) : 0xbf;
        if (c < low || c > high) break;
        cp = (cp << 6) | (c & 63);
      }
      if (k > need) {
        push(cp);
        i += need + 1;
      } else if (i + k >= bytes.length && options.stream) {
        this.rest = Array.from(bytes.subarray(i));
        break;
      } else {
        push(0xfffd);
        i += k;
      }
    }
    if (!options.stream) this.started = false;
    parts.push(String.fromCharCode(...units));
    return parts.join('');
  }
}
put('TextEncoder', Utf8Encoder);
put('TextDecoder', Utf8Decoder);
put('btoa', (s: string) => native.toBase64(Uint8Array.from(s, (c) => c.charCodeAt(0))));
put('atob', (s: string) => Array.from(native.fromBase64(s), (b) => String.fromCharCode(b)).join(''));

// ---------------- abort ----------------
type AbortListener = ((event: { type: 'abort' }) => void) | { handleEvent: (event: { type: 'abort' }) => void };
class Signal {
  aborted = false;
  reason: unknown = undefined;
  onabort: AbortListener | null = null;
  private listeners: { fn: AbortListener; once: boolean }[] = [];
  addEventListener(type: string, fn: AbortListener, options?: { once?: boolean } | boolean): void {
    if (type === 'abort') this.listeners.push({ fn, once: typeof options === 'object' && !!options.once });
  }
  removeEventListener(_type: string, fn: AbortListener): void {
    this.listeners = this.listeners.filter((l) => l.fn !== fn);
  }
  throwIfAborted(): void {
    if (this.aborted) throw this.reason;
  }
  /** Used by the controller below and by any(). */
  trigger(reason: unknown): void {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = reason ?? abortError();
    const event = { type: 'abort' as const };
    const all = this.listeners;
    this.listeners = [];
    for (const l of [...(this.onabort ? [{ fn: this.onabort }] : []), ...all]) {
      if (typeof l.fn === 'function') l.fn(event);
      else l.fn.handleEvent(event);
    }
  }
  static abort(reason?: unknown): Signal {
    const s = new Signal();
    s.trigger(reason);
    return s;
  }
  static any(signals: Signal[]): Signal {
    const s = new Signal();
    const done = signals.find((x) => x.aborted);
    if (done) s.trigger(done.reason);
    else for (const x of signals) x.addEventListener('abort', () => s.trigger(x.reason), { once: true });
    return s;
  }
  static timeout(ms: number): Signal {
    const s = new Signal();
    setTimeout(() => s.trigger(abortError('TimeoutError')), ms);
    return s;
  }
}
function abortError(name = 'AbortError'): Error {
  const e = new Error('This operation was aborted');
  e.name = name;
  return e;
}
put('AbortSignal', Signal);
put(
  'AbortController',
  class {
    readonly signal = new Signal();
    abort(reason?: unknown): void {
      this.signal.trigger(reason);
    }
  },
);

// ---------------- the rest ----------------
const startedAt = Date.now();
put('performance', { now: () => Date.now() - startedAt });
put('Buffer', Buffer);
put('process', {
  platform: 'ios',
  arch: 'arm64',
  pid: 1,
  env: {},
  argv: ['aether'],
  versions: { electron: '', chrome: '', node: '' },
  resourcesPath: '/app',
  uptime: () => (Date.now() - startedAt) / 1000,
  on: () => undefined,
  getSystemMemoryInfo: () => {
    const info = (JSON.parse(native.sync('system.info', '{}')) as { ok: { totalMemory: number; freeMemory: number } }).ok;
    return { total: Math.round(info.totalMemory / 1024), free: Math.round(info.freeMemory / 1024) };
  },
});
