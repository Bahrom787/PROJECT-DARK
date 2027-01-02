/**
 * The contract between the browser's logic (this TypeScript, run by JavaScriptCore) and the iOS
 * app around it (Swift, ios/Aether/Core/CoreRuntime.swift). Swift puts one object, `__aetherHost`,
 * into the JavaScript context; everything the logic needs from the system goes through it as a
 * named method with JSON arguments. Web pages never see this object: they run in WKWebView, in
 * other processes.
 */

export interface NativeHost {
  /** Answers at once with {"ok": value} or {"error": text}. May wait for the user (a question). */
  sync(method: string, args: string): string;
  /** No answer. */
  post(method: string, args: string): void;
  /** Answers later through receive('host.answer', {id, ok | error}). */
  request(id: number, method: string, args: string): void;
  timer(id: number, ms: number): void;
  clearTimer(id: number): void;
  toBase64(bytes: Uint8Array): string;
  fromBase64(text: string): Uint8Array;
  log(level: string, text: string): void;
}

const native = (): NativeHost => (globalThis as unknown as { __aetherHost: NativeHost }).__aetherHost;

export type Args = Record<string, unknown>;

/** An error the system reported, with Node's or Chromium's code where the callers look for one. */
export class HostError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

interface Answer {
  ok?: unknown;
  error?: string;
  code?: string;
}

function unwrap<T>(answer: Answer): T {
  if (answer.error !== undefined) throw new HostError(answer.error, answer.code);
  return answer.ok as T;
}

let nextRequest = 1;
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
const listeners = new Map<string, ((payload: never) => void)[]>();

export const host = {
  sync<T>(method: string, args: Args = {}): T {
    return unwrap<T>(JSON.parse(native().sync(method, JSON.stringify(args))) as Answer);
  },
  post(method: string, args: Args = {}): void {
    native().post(method, JSON.stringify(args));
  },
  request<T>(method: string, args: Args = {}): Promise<T> {
    const id = nextRequest++;
    return new Promise<T>((resolve, reject) => {
      waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
      native().request(id, method, JSON.stringify(args));
    });
  },
  /** Listens for messages from Swift. */
  on<T>(type: string, listener: (payload: T) => void): void {
    listeners.set(type, [...(listeners.get(type) ?? []), listener as (payload: never) => void]);
  },
  toBase64: (bytes: Uint8Array): string => native().toBase64(bytes),
  fromBase64: (text: string): Uint8Array => native().fromBase64(text),
};

/** Called by Swift, on the logic's own thread. */
export function receive(type: string, json: string): void {
  const payload = JSON.parse(json) as unknown;
  if (type === 'host.answer') {
    const answer = payload as Answer & { id: number };
    const entry = waiting.get(answer.id);
    waiting.delete(answer.id);
    if (!entry) return;
    try {
      entry.resolve(unwrap(answer));
    } catch (error) {
      entry.reject(error);
    }
    return;
  }
  for (const listener of listeners.get(type) ?? []) (listener as (p: unknown) => void)(payload);
}
