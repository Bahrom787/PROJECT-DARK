/**
 * Where a saved API key may go. A key is stored together with the origin (scheme, host and
 * port) of the server it was saved for, and it is only put in a request to that origin. If a
 * connection's address changes later (edited in Settings, or replaced by a restored backup
 * whose connection has the same id), the old key stays stored but is not sent: the user enters
 * the key again for the new server. Kept free of Electron so it can be unit-tested.
 */
import { validateBaseUrl } from './providers';

/** What is stored under ai.key.<provider id>. */
export interface StoredKey {
  /** Origin of the server the key was saved for; null for keys from before binding existed. */
  origin: string | null;
  /** The key, encrypted by safeStorage, as base64. */
  data: string;
}

/** The origin a key for this server address is bound to, or null if the address is not usable. */
export function keyOrigin(baseUrl: string): string | null {
  try {
    return new URL(validateBaseUrl(baseUrl)).origin;
  } catch {
    return null;
  }
}

/** Reads both formats: the old bare base64 string and the bound { v: 2, origin, data } record. */
export function readStoredKey(raw: unknown): StoredKey | null {
  if (typeof raw === 'string' && raw) return { origin: null, data: raw };
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    if (r['v'] === 2 && typeof r['origin'] === 'string' && typeof r['data'] === 'string' && r['data']) return { origin: r['origin'], data: r['data'] };
  }
  return null;
}

export function storedKeyRecord(origin: string, data: string): { v: 2; origin: string; data: string } {
  return { v: 2, origin, data };
}

/** True when a stored key may be sent to a connection with this address. */
export function keyMatches(stored: StoredKey | null, baseUrl: string | undefined): boolean {
  if (!stored || stored.origin === null || baseUrl === undefined) return false;
  return keyOrigin(baseUrl) === stored.origin;
}
