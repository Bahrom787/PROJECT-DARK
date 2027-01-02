/**
 * Node's Buffer, as far as Aether uses it. Base64 is done by the system: pictures of the screen
 * are megabytes, which would be slow here (JavaScriptCore has no JIT inside an iOS app).
 */
import { host } from './host';

type Encoding = 'utf8' | 'utf-8' | 'base64' | 'hex' | 'latin1';

function encode(text: string, encoding: Encoding): Uint8Array {
  if (encoding === 'base64') return host.fromBase64(text);
  if (encoding === 'hex') return Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));
  if (encoding === 'latin1') return Uint8Array.from(text, (c) => c.charCodeAt(0) & 255);
  return new TextEncoder().encode(text);
}

const view = (bytes: Uint8Array): Buffer => {
  const b = new Buffer(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
  return b;
};

export class Buffer extends Uint8Array<ArrayBuffer> {
  // Array methods (slice, map) give plain arrays back rather than calling this constructor.
  static get [Symbol.species](): Uint8ArrayConstructor {
    return Uint8Array;
  }
  static override from(value: unknown, encoding?: unknown): Buffer {
    if (typeof value === 'string') return view(encode(value, (encoding as Encoding | undefined) ?? 'utf8'));
    if (value instanceof ArrayBuffer) return view(new Uint8Array(value));
    // Always a copy, as in Node.
    return view(new Uint8Array(value as ArrayLike<number>));
  }
  static alloc(size: number): Buffer {
    return new Buffer(new ArrayBuffer(size));
  }
  static concat(parts: readonly Uint8Array[]): Buffer {
    const out = Buffer.alloc(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
  static isBuffer(value: unknown): value is Buffer {
    return value instanceof Buffer;
  }
  static byteLength(text: string): number {
    return new TextEncoder().encode(text).length;
  }
  override toString(encoding: Encoding = 'utf8'): string {
    if (encoding === 'base64') return host.toBase64(this);
    if (encoding === 'hex') return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('');
    return new TextDecoder().decode(this);
  }
  /** Repeats a pattern of bytes, as Node does (blacking out parts of a picture). */
  override fill(value: unknown, start = 0, end = this.length): this {
    if (typeof value === 'number') return super.fill(value, start, end);
    const pattern = value as Uint8Array;
    for (let i = start; i < end; i++) this[i] = pattern[(i - start) % pattern.length]!;
    return this;
  }
}
