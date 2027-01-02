/** fetch over URLSession (ios/Aether/Core/Network.swift), streaming, with Chromium's error names. */
import { Buffer } from '../buffer';
import { host } from '../host';
import { chromiumError } from './net-errors';

export class HeaderMap {
  private readonly map = new Map<string, string>();
  constructor(init: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(init)) this.set(k, v);
  }
  get(name: string): string | null {
    return this.map.get(name.toLowerCase()) ?? null;
  }
  set(name: string, value: string): void {
    this.map.set(name.toLowerCase(), value);
  }
  has(name: string): boolean {
    return this.map.has(name.toLowerCase());
  }
  forEach(fn: (value: string, name: string) => void): void {
    this.map.forEach((v, k) => fn(v, k));
  }
}

interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
  redirect?: 'error' | 'follow';
}
interface Head {
  id: number;
  status: number;
  statusText: string;
  url: string;
  headers: Record<string, string>;
}

class Stream {
  private readonly chunks: Uint8Array[] = [];
  private ended = false;
  private failure: unknown = null;
  private wake: (() => void) | null = null;
  constructor(readonly cancel: () => void) {}
  push(bytes: Uint8Array): void {
    this.chunks.push(bytes);
    this.wake?.();
  }
  end(failure?: unknown): void {
    this.ended = true;
    this.failure = failure ?? null;
    this.wake?.();
  }
  async read(): Promise<{ done: boolean; value?: Uint8Array }> {
    while (!this.chunks.length && !this.ended) await new Promise<void>((resolve) => (this.wake = resolve));
    this.wake = null;
    const value = this.chunks.shift();
    if (value) return { done: false, value };
    if (this.failure) throw this.failure;
    return { done: true };
  }
}

/** The part of the Response class Aether reads. */
export class NetResponse {
  readonly status: number;
  readonly statusText: string;
  readonly headers: HeaderMap;
  readonly url: string;
  readonly body: { getReader: () => { read: () => Promise<{ done: boolean; value?: Uint8Array }>; cancel: () => Promise<void> } };
  constructor(
    head: Omit<Head, 'id'>,
    private readonly stream: Stream,
  ) {
    this.status = head.status;
    this.statusText = head.statusText;
    this.url = head.url;
    this.headers = new HeaderMap(head.headers);
    this.body = {
      getReader: () => ({
        read: () => stream.read(),
        cancel: () => {
          stream.cancel();
          return Promise.resolve();
        },
      }),
    };
  }
  get ok(): boolean {
    return this.status >= 200 && this.status < 300;
  }
  private async bytes(): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await this.stream.read();
      if (done) return Buffer.concat(parts);
      if (value) parts.push(value);
    }
  }
  async text(): Promise<string> {
    return new TextDecoder().decode(await this.bytes());
  }
  async json(): Promise<unknown> {
    return JSON.parse(await this.text());
  }
  async arrayBuffer(): Promise<ArrayBuffer> {
    return new Uint8Array(await this.bytes()).buffer;
  }
}

interface Running {
  head: (head: Head) => void;
  fail: (error: unknown) => void;
  stream: Stream;
}
const running = new Map<number, Running>();
let nextId = 1;

host.on<Head>('net.response', (head) => running.get(head.id)?.head(head));
host.on<{ id: number; data: string }>('net.data', ({ id, data }) => running.get(id)?.stream.push(Buffer.from(data, 'base64')));
host.on<{ id: number }>('net.end', ({ id }) => {
  running.get(id)?.stream.end();
  running.delete(id);
});
host.on<{ id: number; code: number; redirect?: boolean; description: string }>('net.error', ({ id, code, redirect, description }) => {
  const error = new Error(redirect ? 'net::ERR_UNEXPECTED_REDIRECT' : `net::${chromiumError(code).name}`, { cause: description });
  const entry = running.get(id);
  running.delete(id);
  entry?.fail(error);
  entry?.stream.end(error);
});

/** `profile` sends that profile's cookies, as a request of its pages would. */
export function netFetch(url: string, init: FetchInit = {}, profile?: string): Promise<NetResponse> {
  const { signal } = init;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const id = nextId++;
    const stop = () => {
      if (!running.delete(id)) return;
      host.post('net.cancel', { id });
      reject(signal?.reason);
      stream.end(signal?.reason);
    };
    const stream = new Stream(() => {
      if (running.delete(id)) host.post('net.cancel', { id });
      stream.end();
    });
    running.set(id, { head: (head) => resolve(new NetResponse(head, stream)), fail: reject, stream });
    signal?.addEventListener('abort', stop, { once: true });
    host.post('net.start', {
      id,
      url,
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      ...(init.body !== undefined ? { body: init.body } : {}),
      redirect: init.redirect ?? 'follow',
      ...(profile ? { profile } : {}),
    });
  });
}

export const net = { fetch: (url: string, init?: FetchInit): Promise<NetResponse> => netFetch(url, init), isOnline: (): boolean => true };
