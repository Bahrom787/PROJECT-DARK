/**
 * Reproducible performance scenarios for the built app (npm run perf).
 *
 * Each scenario opens N tabs on a local test page (no network), waits until they have loaded,
 * lets the browser settle, and then records what Electron reports through app.getAppMetrics():
 * memory by process type, process count and CPU over an idle window. It also counts how many
 * state updates the browser UI receives while the tabs open and while idle, times a tab switch,
 * and counts the UI's animation frames.
 *
 * Results are written as JSON to AETHER_PERF_OUT (default: perf-results.json). The numbers
 * describe the machine they ran on, nothing more; compare runs made on the same machine.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { launch, type Launched } from '../e2e/helpers';

const SIZES = (process.env['AETHER_PERF_SIZES'] ?? '1,5,10,20,50').split(',').map(Number);
const IDLE_MS = Number(process.env['AETHER_PERF_IDLE_MS'] ?? 5000);
/** Effects quality to measure with (auto, high, medium, low, off); unset keeps the default, auto. */
const EFFECTS = process.env['AETHER_PERF_EFFECTS'];

// A local article of typical size: headings, paragraphs, a list, an inline SVG and a short
// CSS animation, so tabs do some ordinary work without any network.
const PAGE = (n: string) => `<!doctype html><html><head><meta charset="utf-8"><title>Perf page ${n}</title>
<style>body{font:16px/1.6 system-ui;max-width:760px;margin:40px auto;padding:0 16px}.spin{width:24px;height:24px;border:3px solid #888;border-top-color:transparent;border-radius:50%;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(1turn)}}</style>
</head><body><h1>Article ${n}</h1><div class="spin"></div>${Array.from({ length: 40 }, (_, i) => `<h2>Section ${i}</h2><p>${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(12)}</p><ul>${'<li>Item</li>'.repeat(5)}</ul>`).join('')}
<svg width="400" height="120">${Array.from({ length: 30 }, (_, i) => `<rect x="${i * 13}" y="${120 - i * 4}" width="10" height="${i * 4}" fill="hsl(${i * 12} 60% 55%)"/>`).join('')}</svg>
</body></html>`;

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown>; on: (event: string, listener: (payload: unknown) => void) => () => void };
type Snapshot = { tabs: { id: string; url: string; loading: boolean; sleeping: boolean }[]; activeTabs: Record<string, string>; activeWorkspaceId: string };

interface Sample {
  scenario: string;
  tabs: number;
  memoryMb: { total: number; browser: number; tabs: number; otherRenderers: number; gpu: number; utility: number };
  processes: number;
  cpuPercentIdle: number;
  uiCpuPercentIdle: number;
  stateUpdatesWhileOpening: number;
  stateUpdatesPerSecondIdle: number;
  tabSwitchMs: number | null;
  uiFramesPerSecondIdle: number;
  openSeconds: number;
}

let server: Server;
let base = '';
const results: { startupMs: number[]; samples: Sample[]; meta: Record<string, string | number> } = { startupMs: [], samples: [], meta: {} };

test.beforeAll(async () => {
  results.meta = { label: process.env['AETHER_PERF_LABEL'] ?? '', platform: process.platform, idleMs: IDLE_MS, effects: EFFECTS ?? 'default', date: new Date().toISOString() };
  server = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE(req.url ?? '/')));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  server.closeAllConnections();
  server.close();
  writeFileSync(process.env['AETHER_PERF_OUT'] ?? 'perf-results.json', JSON.stringify(results, null, 2));
});

async function call<T>(ctx: Launched, channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}

/** Starts counting 'state' events in the browser UI; returns a reader that resets the count. */
async function countStates(ctx: Launched): Promise<() => Promise<number>> {
  await ctx.ui.evaluate(() => {
    const g = globalThis as unknown as { aether: Bridge; __perfStates?: number; __perfOff?: () => void };
    g.__perfOff?.();
    g.__perfStates = 0;
    g.__perfOff = g.aether.on('state', () => {
      g.__perfStates = (g.__perfStates ?? 0) + 1;
    });
  });
  return () =>
    ctx.ui.evaluate(() => {
      const g = globalThis as unknown as { __perfStates?: number };
      const n = g.__perfStates ?? 0;
      g.__perfStates = 0;
      return n;
    });
}

async function measure(ctx: Launched, scenario: string, tabs: number, stateUpdatesWhileOpening: number, openSeconds: number, readStates: () => Promise<number>): Promise<Sample> {
  // Let loading, painting and the first paint of every tab finish.
  await new Promise((r) => setTimeout(r, 3000));
  // percentCPUUsage covers the time since the previous getAppMetrics() call.
  await ctx.app.evaluate(({ app }) => app.getAppMetrics());
  await readStates();
  const frames = ctx.ui.evaluate(
    (ms) =>
      new Promise<number>((resolve) => {
        const raf = (globalThis as unknown as { requestAnimationFrame: (f: () => void) => void }).requestAnimationFrame;
        let n = 0;
        const start = performance.now();
        const step = () => {
          n++;
          if (performance.now() - start < ms) raf(step);
          else resolve((n * 1000) / (performance.now() - start));
        };
        raf(step);
      }),
    Math.min(IDLE_MS, 2000),
  );
  await new Promise((r) => setTimeout(r, IDLE_MS));
  const fps = await frames;
  const idleStates = await readStates();
  const metrics = await ctx.app.evaluate(({ app, webContents, BrowserWindow }) => {
    const ui = BrowserWindow.getAllWindows()[0]?.webContents.getOSProcessId() ?? -1;
    const tabPids = new Set(
      webContents
        .getAllWebContents()
        .filter((w) => !w.isDestroyed() && /^https?:/.test(w.getURL()))
        .map((w) => w.getOSProcessId()),
    );
    return app.getAppMetrics().map((m) => ({ pid: m.pid, type: m.type, kb: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage, ui: m.pid === ui, tab: tabPids.has(m.pid) }));
  });
  const mb = (list: typeof metrics) => Math.round(list.reduce((s, m) => s + m.kb, 0) / 1024);
  const snapshot = await call<Snapshot>(ctx, 'state:get');
  const ids = snapshot.tabs.map((t) => t.id);
  let tabSwitchMs: number | null = null;
  if (ids.length >= 2) {
    const times: number[] = [];
    for (let i = 0; i < Math.min(10, ids.length); i++) {
      const id = ids[(i * 7) % ids.length] as string;
      const t = await ctx.ui.evaluate(async (tabId) => {
        const g = globalThis as unknown as { aether: Bridge };
        const start = performance.now();
        await new Promise<void>((resolve) => {
          const off = g.aether.on('state', (s) => {
            const snap = s as Snapshot;
            if (snap.activeTabs[snap.activeWorkspaceId] === tabId) {
              off();
              resolve();
            }
          });
          void g.aether.invoke('tab:activate', tabId);
          setTimeout(() => {
            off();
            resolve();
          }, 2000);
        });
        return performance.now() - start;
      }, id);
      times.push(t);
    }
    times.sort((a, b) => a - b);
    tabSwitchMs = Math.round((times[Math.floor(times.length / 2)] ?? 0) * 10) / 10;
  }
  return {
    scenario,
    tabs,
    memoryMb: {
      total: mb(metrics),
      browser: mb(metrics.filter((m) => m.type === 'Browser')),
      tabs: mb(metrics.filter((m) => m.tab)),
      otherRenderers: mb(metrics.filter((m) => m.type === 'Tab' && !m.tab)),
      gpu: mb(metrics.filter((m) => m.type === 'GPU')),
      utility: mb(metrics.filter((m) => m.type === 'Utility')),
    },
    processes: metrics.length,
    cpuPercentIdle: Math.round(metrics.reduce((s, m) => s + m.cpu, 0) * 10) / 10,
    uiCpuPercentIdle: Math.round(metrics.filter((m) => m.ui).reduce((s, m) => s + m.cpu, 0) * 10) / 10,
    stateUpdatesWhileOpening,
    stateUpdatesPerSecondIdle: Math.round((idleStates / (IDLE_MS / 1000)) * 10) / 10,
    tabSwitchMs,
    uiFramesPerSecondIdle: Math.round(fps),
    openSeconds,
  };
}

async function openTabs(ctx: Launched, count: number, prefix: string): Promise<void> {
  // The first tab is the start page; navigate it so every tab shows the test page.
  const first = (await call<Snapshot>(ctx, 'state:get')).tabs[0];
  if (first) await call(ctx, 'tab:navigate', first.id, `${base}/${prefix}-0`);
  for (let i = 1; i < count; i++) await call(ctx, 'tab:create', { url: `${base}/${prefix}-${i}`, activate: i === count - 1 });
  await expect
    .poll(async () => {
      const s = await call<Snapshot>(ctx, 'state:get');
      return s.tabs.filter((t) => t.url.startsWith(base) && !t.loading).length;
    }, { timeout: 120_000, intervals: [250] })
    .toBe(count);
}

test('startup time', async () => {
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const ctx = await launch();
    await expect(ctx.ui.getByRole('textbox', { name: /address/i })).toBeVisible();
    results.startupMs.push(Date.now() - t0);
    await ctx.close();
  }
});

for (const size of SIZES) {
  test(`${size} tab${size === 1 ? '' : 's'}`, async () => {
    const ctx = await launch();
    try {
      await expect(ctx.ui.getByRole('textbox', { name: /address/i })).toBeVisible();
      // Keep every tab awake while measuring: sleeping would hide the cost being measured.
      await call(ctx, 'settings:update', { performance: { sleepAfterMinutes: 0, ...(EFFECTS ? { effectsQuality: EFFECTS } : {}) } });
      const readStates = await countStates(ctx);
      const t0 = Date.now();
      await openTabs(ctx, size, `t${size}`);
      const openSeconds = Math.round((Date.now() - t0) / 100) / 10;
      const opening = await readStates();
      results.samples.push(await measure(ctx, 'tabs', size, opening, openSeconds, readStates));
    } finally {
      await ctx.close();
    }
  });
}

test('10 tabs with the assistant and split view open', async () => {
  const ctx = await launch();
  try {
    await expect(ctx.ui.getByRole('textbox', { name: /address/i })).toBeVisible();
    await call(ctx, 'settings:update', { performance: { sleepAfterMinutes: 0, ...(EFFECTS ? { effectsQuality: EFFECTS } : {}) } });
    const readStates = await countStates(ctx);
    const t0 = Date.now();
    await openTabs(ctx, 10, 'ai');
    const openSeconds = Math.round((Date.now() - t0) / 100) / 10;
    await call(ctx, 'command:run', 'ai.toggle');
    await call(ctx, 'command:run', 'split.toggle');
    await expect(ctx.ui.getByRole('complementary').last()).toBeVisible();
    const opening = await readStates();
    results.samples.push(await measure(ctx, 'ai+split', 10, opening, openSeconds, readStates));
  } finally {
    await ctx.close();
  }
});
