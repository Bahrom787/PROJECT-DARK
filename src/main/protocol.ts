/**
 * The aether:// scheme serves internal pages (new tab, settings, history...) and the user's
 * wallpaper files. It is registered as a standard, secure scheme so these pages get a real
 * origin and are isolated from websites like any other site.
 */
import { app, net, protocol, type Session } from 'electron';
import { existsSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SERVED_PAGES } from '@shared/url';
import { devServerUrl, RENDERER_DIR } from './paths';

export const SCHEME = 'aether';

export function registerPrivilegedSchemes(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
    },
  ]);
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

const INTERNAL_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http: aether://media",
  "media-src 'self' blob: aether://media",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  // Only AI Studio's sandboxed preview may be framed (see PREVIEW_CSP).
  'frame-src aether://preview',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/**
 * aether://preview: the frame where AI Studio shows HTML, CSS and JavaScript the user writes.
 * Its CSP makes it a sandboxed, opaque origin with no network access and no Aether bridge (the
 * preload runs only in top frames), and only aether://code may embed it. The code arrives by
 * postMessage from the parent page and replaces this document.
 */
export const PREVIEW_HOST = 'preview';
const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  "frame-ancestors aether://code",
  'sandbox allow-scripts allow-modals',
].join('; ');
const PREVIEW_HTML = `<!doctype html><meta charset="utf-8"><script>addEventListener('message',function(e){if(e.source!==parent||!e.data||typeof e.data.html!=='string')return;document.open();document.write(e.data.html);document.close();});parent.postMessage({ready:true},'*');</script>`;

function previewResponse(): Response {
  return new Response(PREVIEW_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PREVIEW_CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
  });
}

/** Resolves a path inside a root directory, refusing anything that escapes it. */
export function safeJoin(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const full = normalize(join(root, decoded));
  const rootNormalized = normalize(root.endsWith(sep) ? root : root + sep);
  return full.startsWith(rootNormalized) ? full : null;
}

export function wallpaperDir(): string {
  return join(app.getPath('userData'), 'wallpapers');
}

async function serveFile(path: string): Promise<Response> {
  if (!existsSync(path)) return new Response('Not found', { status: 404 });
  const response = await net.fetch(pathToFileURL(path).toString());
  const headers = new Headers(response.headers);
  headers.set('Content-Type', MIME[extname(path).toLowerCase()] ?? 'application/octet-stream');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (extname(path) === '.html') {
    headers.set('Content-Security-Policy', INTERNAL_CSP);
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(response.body, { status: response.status, headers });
}

async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const host = url.hostname;

  if (host === 'media') {
    const file = safeJoin(wallpaperDir(), url.pathname);
    return file ? serveFile(file) : new Response('Forbidden', { status: 403 });
  }

  if (host === PREVIEW_HOST) return previewResponse();

  if (!SERVED_PAGES.includes(host)) {
    return new Response('Not found', { status: 404 });
  }

  const isDocument = url.pathname === '/' || url.pathname === '' || url.pathname.endsWith('.html');

  const devServer = devServerUrl(process.env['ELECTRON_RENDERER_URL'], app.isPackaged);
  if (devServer) {
    // Development: proxy to the Vite dev server so internal pages use the latest code.
    const target = isDocument ? `${devServer}/internal.html` : `${devServer}${url.pathname}${url.search}`;
    const response = await net.fetch(target);
    const headers = new Headers(response.headers);
    return new Response(response.body, { status: response.status, headers });
  }

  if (isDocument) return serveFile(join(RENDERER_DIR, 'internal.html'));
  const file = safeJoin(RENDERER_DIR, url.pathname);
  return file ? serveFile(file) : new Response('Forbidden', { status: 403 });
}

const handled = new WeakSet<Session>();

export function installProtocol(session: Session): void {
  if (handled.has(session)) return;
  handled.add(session);
  session.protocol.handle(SCHEME, handle);
}
