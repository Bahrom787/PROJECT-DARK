import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';

const alias = {
  '@shared': resolve(__dirname, 'src/shared'),
  '@common': resolve(__dirname, 'src/renderer/common'),
};

/**
 * Strict Content Security Policy for the privileged UI. It is injected only in production
 * builds because the Vite dev server needs an inline React Refresh preamble and a websocket.
 */
function contentSecurityPolicy(): Plugin {
  const policy = (frameSrc: string) => [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https: http: aether:",
    "media-src 'self' blob: aether:",
    "font-src 'self' data:",
    "connect-src 'self' aether:",
    "worker-src 'self' blob:",
    `frame-src ${frameSrc}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'aether-csp',
    apply: 'build',
    transformIndexHtml(html, ctx) {
      // Internal pages may frame only AI Studio's sandboxed preview; the UI frames nothing.
      const csp = policy(/internal\.html$/.test(ctx.filename) ? 'aether://preview' : "'none'");
      return html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
    },
  };
}

/** Text recognition works offline: its program and its three languages are part of Aether. */
function ocrFiles(): Plugin {
  const from = (path: string) => resolve(__dirname, 'node_modules', path);
  return {
    name: 'aether-ocr-files',
    writeBundle() {
      const to = resolve(__dirname, 'out/main/ocr');
      mkdirSync(to, { recursive: true });
      copyFileSync(from('tesseract.js-core/tesseract-core-simd-lstm.wasm'), resolve(to, 'tesseract.wasm'));
      copyFileSync(resolve(__dirname, 'src/main/screen/NOTICE.md'), resolve(to, 'NOTICE.md'));
      for (const name of ['eng', 'rus', 'uzb']) copyFileSync(from(`@tesseract.js-data/${name}/4.0.0_best_int/${name}.traineddata.gz`), resolve(to, `${name}.traineddata.gz`));
    },
  };
}

export default defineConfig({
  main: {
    resolve: { alias },
    plugins: [ocrFiles()],
    build: {
      // Readability's source is bundled as text (it runs inside pages, not in Node), so it
      // must not be left as a runtime import like other dependencies.
      // PDF.js is bundled too: it is a build-time package, and its worker runs on the main thread.
      externalizeDeps: { exclude: ['@mozilla/readability', 'pdfjs-dist', 'tesseract.js-core'] },
      rolldownOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') },
      },
    },
  },
  preload: {
    resolve: { alias },
    build: {
      externalizeDeps: false,
      isolatedEntries: true,
      rolldownOptions: {
        input: {
          ui: resolve(__dirname, 'src/preload/ui.ts'),
          internal: resolve(__dirname, 'src/preload/internal.ts'),
        },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    // JSXGraph's stylesheet is not in its package exports, so it is reached by path.
    resolve: { alias: { ...alias, 'jsxgraph-css': resolve(__dirname, 'node_modules/jsxgraph/distrib/jsxgraph.css') } },
    plugins: [react(), tailwindcss(), contentSecurityPolicy()],
    build: {
      rolldownOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          internal: resolve(__dirname, 'src/renderer/internal.html'),
        },
      },
    },
  },
});
