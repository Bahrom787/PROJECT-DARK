import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Directory of the built renderer files (out/renderer). */
export const RENDERER_DIR = join(here, '../renderer');
export const PRELOAD_UI = join(here, '../preload/ui.cjs');
export const PRELOAD_INTERNAL = join(here, '../preload/internal.cjs');
/** Text recognition's program and languages, copied there by electron.vite.config.ts. */
export const OCR_DIR = join(here, 'ocr');
/**
 * The Vite dev server that electron-vite starts in development. Never used in a packaged app:
 * there the variable could point the window, which has the full browser API, at any site.
 */
export function devServerUrl(value: string | undefined, packaged: boolean): string | null {
  if (packaged || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value.replace(/\/$/, '') : null;
  } catch {
    return null;
  }
}

/** Developer diagnostics: set AETHER_DEBUG=1 to log layout and tab events to stdout. */
export const DEBUG = process.env['AETHER_DEBUG'] === '1';
export function debugLog(...args: unknown[]): void {
  // eslint-disable-next-line no-console -- opt-in diagnostics for developers
  if (DEBUG) console.log('[aether]', ...args);
}
