/* global window */
/**
 * Shows the phone's pages in the desktop app at the size of a phone and saves pictures, for a
 * quick look without a Mac (Chromium draws them here, WebKit on the iPhone).
 *   npx electron-vite build && node ios/build.mjs web
 *   xvfb-run -a -s "-screen 0 500x1000x24" node ios/dev/look.mjs <folder> [name of a picture ...]
 */
import { _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../build/web', import.meta.url));
const [folder = '/tmp/look', ...only] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const site = `<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width"><title>Горные озёра</title><body style="font:17px/1.6 Georgia;margin:0;background:#fff;color:#222"><div style="height:240px;background:linear-gradient(160deg,#9ad,#357)"></div><main style="padding:18px"><h1>Горные озёра Чимгана</h1>${'<p>Весной вода в озёрах самая прозрачная, и тропы к ним уже открыты. <a href="/more">Подробнее о маршрутах</a>, где оставить машину и что взять с собой.</p>'.repeat(8)}</main>`;
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/site')) return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(site);
  const file = url.pathname === '/' ? 'ui.html' : url.pathname.slice(1);
  const path = join(web, file);
  if (!existsSync(path)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const app = await electron.launch({ args: ['.', '--no-sandbox', '--force-device-scale-factor=1', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'aether-look-'))}`], env: { ...process.env, AETHER_E2E: '1', ELECTRON_RENDERER_URL: origin } });
const ui = await app.firstWindow();
const problems = [];
const watch = (page) => page.on('console', (m) => m.type() === 'error' && problems.push(`${page.url().slice(0, 40)} ${m.text().slice(0, 300)}`));
watch(ui);
app.on('window', watch);
ui.on('pageerror', (e) => problems.push(String(e)));
await ui.waitForLoadState('load');
await app.evaluate(({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0];
  w.setMinimumSize(300, 400);
  w.setContentSize(390, 844);
});
await ui.addStyleTag({ content: ':root{--safe-top:47px!important;--safe-bottom:34px!important}' });
const call = (channel, ...args) => ui.evaluate(([c, a]) => window.aether.invoke(c, ...a), [channel, args]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const settings = await call('settings:get');
await call('settings:update', { language: 'ru', appearance: { addressBarPosition: 'bottom', toolbarItems: ['back', 'forward', 'address', 'ai', 'bookmark', 'menu'] } });
/** The whole window as the screen shows it: the interface with the page in its place. */
const shot = async (name) => {
  if (only.length && !only.some((o) => name.startsWith(o))) return;
  await wait(450);
  execFileSync('import', ['-window', 'root', '-crop', '390x844+0+0', join(folder, `${name}.png`)]);
};
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setPosition(0, 0));
const active = async () => {
  const s = await call('state:get');
  return s.activeTabs[s.activeWorkspaceId];
};
const go = async (url) => {
  await call('tab:navigate', await active(), url);
  await wait(900);
};
export { app, ui, call, wait, go, shot, active, origin, settings };

const want = (name) => !only.length || only.some((o) => name.startsWith(o));
ui.setDefaultTimeout(5000);
const press = (label) => ui.getByLabel(label, { exact: true }).first().click({ force: true });
await wait(600);
await shot('01-start');
await go(`${origin}/site/`);
await shot('02-page');
if (want('03')) {
  await call('tab:create', { url: `${origin}/site/2` });
  await call('tab:create', { url: 'aether://settings/' });
  await wait(900);
  await ui.locator('[aria-label^="Вкладки"]').first().click();
  await shot('03-tabs');
  await ui.keyboard.press('Escape');
  await press('Закрыть');
  await wait(400);
}
if (want('04')) {
  await press('Меню');
  await shot('04-menu');
  await press('Закрыть');
  await wait(400);
}
if (want('05')) {
  await press('Адресная строка и поиск');
  await wait(300);
  await ui.keyboard.type('озёра');
  await shot('05-address');
  await ui.getByText('Отмена').click();
}
if (want('06')) {
  await press('ИИ-ассистент');
  await shot('06-ai');
  await call('settings:get');
  await ui.mouse.click(200, 20);
  await wait(400);
}
if (want('07')) {
  await go(`${origin}/site/`);
  await call('command:run', 'ai.hud');
  await wait(1200);
  await shot('07-hud');
  await call('command:run', 'ai.hud');
}
if (want('08')) {
  for (const panel of ['media.panel', 'widgets.panel', 'devmode.toggle', 'palette.open', 'tabs.organize']) {
    await call('command:run', panel);
    await wait(500);
    await shot(`08-${panel}`);
    await call('command:run', panel);
    await ui.keyboard.press('Escape');
    await wait(400);
  }
}
await call('bookmarks:add', { parentId: null, title: 'Поездки', url: null, type: 'folder' });
for (const [title, url] of [['Горные озёра Чимгана и тропы вокруг них', `${origin}/site/lakes`], ['Погода', `${origin}/site/weather`]]) await call('bookmarks:add', { parentId: (await call('bookmarks:list')).find((b) => b.title !== 'Поездки' && b.type === 'folder').id, title, url, type: 'bookmark' });
const pages = ['newtab', 'settings', 'studio', 'history', 'bookmarks', 'downloads', 'about', 'performance', 'extensions', 'ai', 'math', 'code'];
for (const [i, page] of pages.entries()) {
  const name = `${20 + i}-${page}`;
  if (!want(name)) continue;
  await go(`aether://${page}/`);
  await shot(name);
}
console.warn([...new Set(problems)].join('\n') || 'no errors');
await app.close();
server.close();
