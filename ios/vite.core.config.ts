/**
 * Builds Aether's logic for iOS: src/main with Electron and Node replaced by ios/core. One plain
 * script, run by JavaScriptCore.
 */
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** With the slashes Vite names files with, on Windows too. */
const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url)).replaceAll('\\', '/');

/** Files of the desktop app that iOS does in its own way. */
const REPLACED = new Map([
  ['src/main/managers/update-manager.ts', './core/replaced/update-manager.ts'],
  ['src/main/screen/ocr.ts', './core/replaced/ocr.ts'],
  ['src/main/pdf-text.ts', './core/replaced/pdf-text.ts'],
  ['src/main/shield/shield-manager.ts', './core/replaced/shield-manager.ts'],
]);

export function desktopFilesReplaced(): Plugin {
  return {
    name: 'aether-ios-files',
    enforce: 'pre',
    async resolveId(source, importer) {
      // A replacement may build on the file it replaces.
      if (!importer || !source.startsWith('.') || importer.includes('/ios/core/')) return null;
      const found = await this.resolve(source, importer, { skipSelf: true });
      const replacement = found && [...REPLACED].find(([file]) => found.id.endsWith(`/${file}`))?.[1];
      return replacement ? path(replacement) : null;
    },
    transform(code, id) {
      // The desktop's folders are of no use here; Swift serves the pages and the recognition.
      return id.endsWith('/src/main/paths.ts') ? code.replace('fileURLToPath(import.meta.url)', "'/app/main/index.js'") : null;
    },
  };
}

export const coreAliases = [
  { find: /^@shared\/(.*)$/, replacement: `${path('../src/shared/')}$1` },
  { find: /^electron$/, replacement: path('./core/electron.ts') },
  { find: /^node:fs\/promises$/, replacement: path('./core/node/fs-promises.ts') },
  { find: /^node:events$/, replacement: path('./core/events.ts') },
  { find: /^node:(crypto|fs|os|path|sqlite|url)$/, replacement: `${path('./core/node/')}$1.ts` },
];

export default defineConfig({
  root: path('.'),
  resolve: { alias: coreAliases },
  plugins: [desktopFilesReplaced()],
  // zod would otherwise build its checks as text and run that, which JavaScriptCore without a JIT only makes slower.
  build: {
    target: 'safari17',
    outDir: path('./build/core'),
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    lib: { entry: path('./core/main.ts'), formats: ['iife'], name: 'AetherCore', fileName: () => 'core.js' },
  },
});
