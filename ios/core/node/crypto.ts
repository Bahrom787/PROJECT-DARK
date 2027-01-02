/** node:crypto for Aether's logic, done by CommonCrypto and CryptoKit (ios/Aether/Core/Crypto.swift). */
import { Buffer } from '../buffer';
import { host } from '../host';

export function randomUUID(): string {
  return host.sync<string>('crypto.uuid');
}

export function randomBytes(size: number): Buffer {
  return Buffer.from(host.sync<string>('crypto.random', { size }), 'base64');
}

export function scrypt(password: string, salt: Uint8Array, length: number, options: { N: number; r: number; p: number }, done: (error: Error | null, key: Buffer) => void): void {
  host
    .request<string>('crypto.scrypt', { password, salt: host.toBase64(salt), length, N: options.N, r: options.r, p: options.p })
    .then((key) => done(null, Buffer.from(key, 'base64')), (error: Error) => done(error, Buffer.alloc(0)));
}

function onlyGcm(algorithm: string): void {
  if (algorithm !== 'aes-256-gcm') throw new Error(`Unsupported cipher: ${algorithm}`);
}

class Cipher {
  private parts: Uint8Array[] = [];
  private aad = new Uint8Array();
  private tag: Buffer | null = null;
  constructor(
    private readonly key: Uint8Array,
    private readonly iv: Uint8Array,
  ) {}
  setAAD(aad: Uint8Array): void {
    this.aad = new Uint8Array(aad);
  }
  update(data: Uint8Array): Buffer {
    this.parts.push(data);
    return Buffer.alloc(0);
  }
  final(): Buffer {
    const sealed = host.sync<{ data: string; tag: string }>('crypto.seal', {
      key: host.toBase64(this.key),
      iv: host.toBase64(this.iv),
      aad: host.toBase64(this.aad),
      data: host.toBase64(Buffer.concat(this.parts)),
    });
    this.tag = Buffer.from(sealed.tag, 'base64');
    return Buffer.from(sealed.data, 'base64');
  }
  getAuthTag(): Buffer {
    if (!this.tag) throw new Error('The cipher has not finished');
    return this.tag;
  }
}

class Decipher {
  private parts: Uint8Array[] = [];
  private aad = new Uint8Array();
  private tag = new Uint8Array();
  constructor(
    private readonly key: Uint8Array,
    private readonly iv: Uint8Array,
  ) {}
  setAAD(aad: Uint8Array): void {
    this.aad = new Uint8Array(aad);
  }
  setAuthTag(tag: Uint8Array): void {
    this.tag = new Uint8Array(tag);
  }
  update(data: Uint8Array): Buffer {
    this.parts.push(data);
    return Buffer.alloc(0);
  }
  /** Throws when the key is wrong or anything was changed. */
  final(): Buffer {
    return Buffer.from(
      host.sync<string>('crypto.open', {
        key: host.toBase64(this.key),
        iv: host.toBase64(this.iv),
        aad: host.toBase64(this.aad),
        tag: host.toBase64(this.tag),
        data: host.toBase64(Buffer.concat(this.parts)),
      }),
      'base64',
    );
  }
}

export function createCipheriv(algorithm: string, key: Uint8Array, iv: Uint8Array): Cipher {
  onlyGcm(algorithm);
  return new Cipher(key, iv);
}

export function createDecipheriv(algorithm: string, key: Uint8Array, iv: Uint8Array): Decipher {
  onlyGcm(algorithm);
  return new Decipher(key, iv);
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) throw new RangeError('Input buffers must have the same byte length');
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
