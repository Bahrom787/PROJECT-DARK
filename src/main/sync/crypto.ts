/**
 * Encryption of the sync files. The key comes from the user's passphrase with scrypt and a salt
 * kept in the sync folder; each file is AES-256-GCM with its own random nonce and the computer's
 * id as authenticated data, so a file cannot be swapped for another computer's unnoticed.
 * Only the key is kept on this computer, encrypted by the system (safeStorage), never the passphrase.
 */
import { createCipheriv, createDecipheriv, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export const KDF = { N: 1 << 15, r: 8, p: 1, keyLength: 32 } as const;
const CHECK_TEXT = 'aether-sync-check-v1';

export interface Sealed {
  iv: string;
  tag: string;
  data: string;
}

export function newSalt(): string {
  return randomBytes(16).toString('base64');
}

export function deriveKey(passphrase: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(passphrase.normalize('NFKC'), Buffer.from(salt, 'base64'), KDF.keyLength, { N: KDF.N, r: KDF.r, p: KDF.p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export function seal(key: Buffer, plain: Buffer | string, aad: string): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const data = Buffer.concat([cipher.update(typeof plain === 'string' ? Buffer.from(plain, 'utf8') : plain), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

/** Throws when the key is wrong or the file was changed. */
export function open(key: Buffer, sealed: Sealed, aad: string): Buffer {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(sealed.iv, 'base64'));
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(sealed.data, 'base64')), decipher.final()]);
}

/** A value kept in the folder that proves a passphrase is the right one. */
export function makeCheck(key: Buffer): Sealed {
  return seal(key, CHECK_TEXT, 'check');
}

export function verifyCheck(key: Buffer, check: Sealed): boolean {
  try {
    const plain = open(key, check, 'check');
    const expected = Buffer.from(CHECK_TEXT, 'utf8');
    return plain.length === expected.length && timingSafeEqual(plain, expected);
  } catch {
    return false;
  }
}
