/**
 * Builds everything of the iPhone app that is not Swift into ios/build, which Xcode puts into
 * the app: the logic (core.js), the pages (web/) and the scripts for pages (bridge/).
 *   node ios/build.mjs           all of it
 *   node ios/build.mjs core web  only these
 */
import { build } from 'vite';
import { rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const wanted = process.argv.slice(2);
const all = {
  core: () => build({ configFile: path('./vite.core.config.ts') }),
  web: async () => {
    await build({ configFile: path('./vite.web.config.ts') });
    await rename(path('./build/web/ios/ui/index.html'), path('./build/web/ui.html'));
    await rename(path('./build/web/src/renderer/internal.html'), path('./build/web/internal.html'));
    for (const empty of ['ios', 'src']) await rm(path(`./build/web/${empty}`), { recursive: true });
  },
  bridge: async () => {
    for (const name of ['page', 'host', 'console']) {
      await build({
        configFile: false,
        logLevel: 'warn',
        resolve: { alias: { '@shared': path('../src/shared') } },
        build: { target: 'safari17', outDir: path('./build/bridge'), emptyOutDir: name === 'page', lib: { entry: path(`./bridge/${name}.ts`), formats: ['iife'], name: `aether_${name}`, fileName: () => `${name}.js` } },
      });
    }
  },
};
for (const name of wanted.length ? wanted : Object.keys(all)) {
  console.warn(`— ${name}`);
  await all[name]();
}
