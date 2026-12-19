/**
 * A small local log of crashes (main-process errors, renderer and helper processes that ended
 * abnormally), kept in the profile folder as crash.log so problems on a user's Windows or Mac can
 * be diagnosed. Nothing is sent anywhere. Addresses are cut to their origin and query strings
 * and long tokens are removed, so the log holds no page contents or secrets.
 */
import { appendFileSync, existsSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_BYTES = 256 * 1024;

/** Removes things a log line must not keep: paths and queries of URLs, and long token-like strings. */
export function scrubLogText(text: string): string {
  return text
    .replace(/\b(https?|aether|file):\/\/[^\s'")]+/gi, (url) => {
      try {
        const u = new URL(url);
        return u.protocol === 'file:' ? 'file://…' : `${u.protocol}//${u.host}/…`;
      } catch {
        return '[address]';
      }
    })
    .replace(/\b(sk|pk|key|token|bearer)[-_ ]?[A-Za-z0-9_-]{12,}/gi, '[secret]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[long-id]')
    .slice(0, 4000);
}

export class CrashLog {
  private readonly file: string;

  constructor(dir: string) {
    this.file = join(dir, 'crash.log');
  }

  get path(): string {
    return this.file;
  }

  write(kind: string, detail: string): void {
    try {
      if (existsSync(this.file) && statSync(this.file).size > MAX_BYTES) renameSync(this.file, `${this.file}.1`);
      appendFileSync(this.file, `${new Date().toISOString()} ${kind} ${scrubLogText(detail)}\n`, 'utf8');
    } catch {
      /* the log must never break the app */
    }
  }
}
