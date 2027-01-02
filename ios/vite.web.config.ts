/**
 * Builds the pages of the iPhone app: the phone interface (ios/ui) and the same aether:// pages
 * as on the desktop (src/renderer/internal). Also used by `npm run ios:dev`, which shows them in
 * the desktop app for a quick look.
 */
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url)).replaceAll('\\', '/');

/** As on the desktop (electron.vite.config.ts): Aether's pages run only Aether's own scripts. */
function contentSecurityPolicy(): Plugin {
  const policy = (frames: string) =>
    [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https: http: aether:",
      "media-src 'self' blob: aether:",
      "font-src 'self' data:",
      "connect-src 'self' aether:",
      "worker-src 'self' blob:",
      `frame-src ${frames}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
  return {
    name: 'aether-csp',
    apply: 'build',
    transformIndexHtml: (html, ctx) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy(/internal\.html$/.test(ctx.filename) ? 'aether://preview' : "'none'")}" />`),
  };
}

/** The pages made for a wide window get a viewport and the styles that fit them on a phone. */
function phonePages(): Plugin {
  return {
    name: 'aether-phone-pages',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) =>
        /internal\.html$/.test(ctx.filename)
          ? html
              .replace(/<html\b/, '<html data-phone')
              .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />')
          : html,
    },
    transform: (code, id) => (id.endsWith('/src/renderer/internal/main.tsx') ? `${code}\nimport ${JSON.stringify(path('./ui/pages.ts'))};` : null),
  };
}

export default defineConfig({
  root: path('..'),
  base: '/',
  publicDir: false,
  resolve: {
    alias: {
      '@shared': path('../src/shared'),
      '@common': path('../src/renderer/common'),
      'jsxgraph-css': path('../node_modules/jsxgraph/distrib/jsxgraph.css'),
    },
  },
  plugins: [phonePages(), react(), tailwindcss(), contentSecurityPolicy()],
  server: { port: 5199, strictPort: true },
  build: {
    target: 'safari17',
    outDir: path('./build/web'),
    emptyOutDir: true,
    rolldownOptions: { input: { ui: path('./ui/index.html'), internal: path('../src/renderer/internal.html') } },
  },
});
