/**
 * Benchmark Center runner. Every number comes from doing the real thing in this browser: tabs are
 * opened with Aether's own start page (no network), the window's frames are timed with
 * requestAnimationFrame, and memory is what Electron reports for all of Aether's processes.
 * The settings a run changes (theme, mode) are put back as they were, also when it is cancelled.
 */
import { randomUUID } from 'node:crypto';
import { cpus, totalmem } from 'node:os';
import type { WebContents } from 'electron';
import {
  BENCH_COMPARE_MODES,
  MEMORY_TAB_COUNTS,
  benchSteps,
  emptyRun,
  frameStats,
  median,
  memoryPoint,
  type BenchCompareMode,
  type BenchOptions,
  type BrowserBenchRun,
  type FrameStats,
} from '@shared/browser-benchmark';
import { switchBrowserMode } from '@shared/browser-modes';
import { BUILT_IN_THEMES } from '@shared/themes';
import type { Settings } from '@shared/settings';
import type { TabState } from '@shared/types';
import { NEW_TAB_URL } from '@shared/url';
import { msg } from '@shared/i18n';
import type { AppDatabase } from './db/database';

const RUNS_KEY = 'browser.benchmarks';
const RUN_LIMIT = 20;
const LOAD_TIMEOUT_MS = 15_000;

export interface BenchDeps {
  db: AppDatabase;
  version: string;
  settings: { get(): Settings; update(patch: { appearance: { themeId: string } }): unknown; replaceSection<K extends keyof Settings>(key: K, value: Settings[K]): unknown };
  tabs: {
    create(options: { url?: string; activate?: boolean }): TabState;
    close(tabId: string): Promise<void>;
    activate(tabId: string): void;
    webContentsOf(tabId: string): WebContents | null;
  };
  activeTabId(): string | null;
  /** Workspaces with at least one tab, the active one first. */
  workspacesWithTabs(): string[];
  activateWorkspace(id: string): void;
  /** Sends the browser state to the window now, rather than on the next timer. */
  flushState(): void;
  ui(): WebContents | null;
  /** Memory of all Aether processes, in kilobytes. */
  memoryKb(): number;
  startupMs(): number | null;
  wait?: (ms: number) => Promise<void>;
}

type Progress = (run: BrowserBenchRun, step: string, done: number, total: number) => void;

class Cancelled extends Error {}

export class BrowserBenchmark {
  private current: { run: BrowserBenchRun; cancelled: boolean } | null = null;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly deps: BenchDeps) {
    this.wait = deps.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  list(): BrowserBenchRun[] {
    return this.deps.db.getJson<BrowserBenchRun[]>(RUNS_KEY) ?? [];
  }

  delete(id: string): void {
    this.deps.db.setJson(
      RUNS_KEY,
      this.list().filter((r) => r.id !== id),
    );
  }

  running(): boolean {
    return !!this.current && !this.current.run.finishedAt;
  }

  cancel(): void {
    if (this.current) this.current.cancelled = true;
  }

  start(options: BenchOptions, onProgress: Progress): string {
    if (this.running()) throw new Error('A benchmark is already running.');
    const settings = this.deps.settings.get();
    const run = emptyRun(randomUUID(), Date.now(), {
      platform: process.platform,
      arch: process.arch,
      cpu: (cpus()[0]?.model ?? '').trim().slice(0, 120),
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 1024 ** 3),
      version: this.deps.version,
      hardwareAcceleration: settings.performance.hardwareAcceleration,
      mode: settings.browserModes.active + (settings.performance.lite ? '+lite' : ''),
    });
    const state = { run, cancelled: false };
    this.current = state;
    void this.execute(state, options, onProgress);
    return run.id;
  }

  private async execute(state: { run: BrowserBenchRun; cancelled: boolean }, options: BenchOptions, onProgress: Progress): Promise<void> {
    const { run } = state;
    const total = benchSteps(options);
    let done = 0;
    const step = (name: string) => {
      if (state.cancelled) throw new Cancelled();
      onProgress(run, name, done++, total);
    };
    const original = this.deps.settings.get();
    const startTab = this.deps.activeTabId();
    const opened = new Set<string>();
    try {
      step(msg('Start-up'));
      run.startupMs = this.deps.startupMs();

      step(msg('Opening a tab'));
      const open = await this.tabOpenSamples(5, opened, startTab);
      run.tabOpenMs = open.openMs;
      run.newTabPaintMs = open.paintMs;
      if (open.paintMs === null) run.notes.push(msg('The start page did not report its first paint.'));

      step(msg('Memory with 5, 10 and 20 tabs'));
      for (const count of MEMORY_TAB_COUNTS) {
        const point = await this.memoryWith(count, opened);
        if (point) run.memory.push(point);
        if (state.cancelled) throw new Cancelled();
      }

      step(msg('Switching workspaces'));
      run.workspaceSwitchMs = await this.workspaceSwitch();
      if (run.workspaceSwitchMs === null) run.notes.push(msg('Workspace switch needs a second workspace with at least one tab.'));

      step(msg('Animation smoothness'));
      run.frames = await this.frames(3000);
      if (!run.frames) run.notes.push(msg('The window drew no frames, for example because it was minimised.'));

      step(msg('Applying a theme'));
      run.themeApplyMs = await this.themeApply(original);
      if (run.themeApplyMs === null) run.notes.push(msg('The window did not confirm the theme change.'));

      if (options.endurance) {
        step(msg('Long-run stability'));
        run.endurance = await this.endurance(40, opened, state);
      }

      if (options.compareModes) {
        for (const mode of BENCH_COMPARE_MODES) {
          step(mode.name);
          this.applyMode(original, mode.id);
          await this.wait(1500);
          const sample = await this.tabOpenSamples(3, opened, startTab);
          const frames = await this.frames(2000);
          const memory = await this.memoryWith(5, opened);
          run.modes.push({ mode: mode.id, tabOpenMs: sample.openMs, newTabPaintMs: sample.paintMs, frames, memory5PerTabMb: memory?.perTabMb ?? null });
        }
      }
      step(msg('Done'));
    } catch (error) {
      if (error instanceof Cancelled) run.cancelled = true;
      else run.notes.push(msg('The benchmark stopped because of an error.'));
    } finally {
      for (const id of opened) await this.deps.tabs.close(id).catch(() => undefined);
      this.restore(original);
      if (startTab) this.deps.tabs.activate(startTab);
      this.deps.flushState();
      run.finishedAt = Date.now();
      this.deps.db.setJson(RUNS_KEY, [...this.list(), run].slice(-RUN_LIMIT));
      onProgress(run, msg('Done'), total, total);
    }
  }

  /** Puts back the sections a run may change, exactly as they were before it. */
  private restore(original: Settings): void {
    const now = this.deps.settings.get();
    if (JSON.stringify(now.appearance) !== JSON.stringify(original.appearance)) this.deps.settings.replaceSection('appearance', original.appearance);
    if (JSON.stringify(now.performance) !== JSON.stringify(original.performance)) this.deps.settings.replaceSection('performance', original.performance);
    if (JSON.stringify(now.browserModes) !== JSON.stringify(original.browserModes)) this.deps.settings.replaceSection('browserModes', original.browserModes);
  }

  private applyMode(original: Settings, mode: BenchCompareMode): void {
    const next = switchBrowserMode(original, mode === 'gaming' ? 'gaming' : 'standard');
    const performance = mode === 'lite' ? { ...next.performance, lite: true } : mode === 'standard' ? { ...next.performance, lite: false } : next.performance;
    this.deps.settings.replaceSection('appearance', next.appearance);
    this.deps.settings.replaceSection('performance', performance);
    this.deps.settings.replaceSection('browserModes', next.browserModes);
  }

  /** Resolves when the page finished loading, with the time it took; null after the time limit. */
  private loaded(wc: WebContents | null): Promise<boolean> {
    if (!wc || wc.isDestroyed()) return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        wc.removeListener('did-finish-load', onLoad);
        wc.removeListener('destroyed', onGone);
        resolve(ok);
      };
      const onLoad = () => finish(true);
      const onGone = () => finish(false);
      wc.once('did-finish-load', onLoad);
      wc.once('destroyed', onGone);
    });
  }

  private async closeTab(id: string, opened: Set<string>): Promise<void> {
    opened.delete(id);
    await this.deps.tabs.close(id).catch(() => undefined);
  }

  private async tabOpenSamples(count: number, opened: Set<string>, startTab: string | null): Promise<{ openMs: number | null; paintMs: number | null }> {
    const openTimes: number[] = [];
    const paints: number[] = [];
    for (let i = 0; i < count; i++) {
      const t0 = performance.now();
      const tab = this.deps.tabs.create({ url: NEW_TAB_URL, activate: true });
      opened.add(tab.id);
      const wc = this.deps.tabs.webContentsOf(tab.id);
      if (await this.loaded(wc)) {
        openTimes.push(performance.now() - t0);
        const paint = await this.firstPaint(wc);
        if (paint !== null) paints.push(paint);
      }
      await this.closeTab(tab.id, opened);
      if (startTab) this.deps.tabs.activate(startTab);
      await this.wait(300);
    }
    return { openMs: median(openTimes), paintMs: median(paints) };
  }

  /** The page's own first contentful paint, from its start of navigation. */
  private async firstPaint(wc: WebContents | null): Promise<number | null> {
    if (!wc || wc.isDestroyed()) return null;
    for (let i = 0; i < 20; i++) {
      const value = await this.exec<number | null>(wc, "(performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime ?? null", 2000);
      if (typeof value === 'number') return value;
      await this.wait(100);
    }
    return null;
  }

  private async memoryWith(count: number, opened: Set<string>): Promise<ReturnType<typeof memoryPoint> | null> {
    await this.wait(1000);
    const base = this.deps.memoryKb();
    const ids: string[] = [];
    const loads: Promise<boolean>[] = [];
    for (let i = 0; i < count; i++) {
      const tab = this.deps.tabs.create({ url: NEW_TAB_URL, activate: false });
      opened.add(tab.id);
      ids.push(tab.id);
      loads.push(this.loaded(this.deps.tabs.webContentsOf(tab.id)));
    }
    const ok = (await Promise.all(loads)).every(Boolean);
    await this.wait(1500);
    const withTabs = this.deps.memoryKb();
    for (const id of ids) await this.closeTab(id, opened);
    await this.wait(1000);
    return ok ? memoryPoint(count, base, withTabs) : null;
  }

  private async workspaceSwitch(): Promise<number | null> {
    const ids = this.deps.workspacesWithTabs();
    const [home, other] = ids;
    if (!home || !other) return null;
    const samples: number[] = [];
    for (let i = 0; i < 6; i++) {
      const target = i % 2 === 0 ? other : home;
      const t0 = performance.now();
      this.deps.activateWorkspace(target);
      this.deps.flushState();
      if (await this.uiFrames(2)) samples.push(performance.now() - t0);
      await this.wait(200);
    }
    this.deps.activateWorkspace(home);
    return median(samples);
  }

  private async frames(durationMs: number): Promise<FrameStats | null> {
    const ui = this.deps.ui();
    if (!ui) return null;
    const stamps = await this.exec<number[]>(
      ui,
      `new Promise((resolve) => { const stamps = []; const end = performance.now() + ${durationMs}; const step = (t) => { stamps.push(t); if (t < end) requestAnimationFrame(step); else resolve(stamps); }; requestAnimationFrame(step); setTimeout(() => resolve(stamps), ${durationMs + 1500}); })`,
      durationMs + 3000,
    );
    return Array.isArray(stamps) ? frameStats(stamps) : null;
  }

  private async uiFrames(count: number): Promise<boolean> {
    const ui = this.deps.ui();
    if (!ui) return false;
    const ok = await this.exec<boolean>(ui, `new Promise((resolve) => { let n = ${count}; const step = () => (--n <= 0 ? resolve(true) : requestAnimationFrame(step)); requestAnimationFrame(step); setTimeout(() => resolve(false), 2000); })`, 3000);
    return ok === true;
  }

  /** Time from saving a theme until the window changed its colours and drew two frames. */
  private async themeApply(original: Settings): Promise<number | null> {
    const ui = this.deps.ui();
    const current = original.appearance.themeId;
    const other = BUILT_IN_THEMES.find((theme) => theme.id !== current)?.id;
    if (!ui || !other) return null;
    const samples: number[] = [];
    for (let i = 0; i < 6; i++) {
      const armed = await this.exec<boolean>(
        ui,
        "(window.__aeBenchTheme = new Promise((resolve) => { const done = (ok) => { observer.disconnect(); clearTimeout(timer); ok ? requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))) : resolve(false); }; const observer = new MutationObserver(() => done(true)); observer.observe(document.documentElement, { attributes: true, subtree: false }); const timer = setTimeout(() => done(false), 4000); }), true)",
        2000,
      );
      if (armed !== true) return null;
      const t0 = performance.now();
      if (i % 2 === 0) this.deps.settings.update({ appearance: { themeId: other } });
      else this.deps.settings.replaceSection('appearance', original.appearance);
      if ((await this.exec<boolean>(ui, 'window.__aeBenchTheme', 6000)) === true) samples.push(performance.now() - t0);
      await this.wait(300);
    }
    return median(samples);
  }

  private async endurance(cycles: number, opened: Set<string>, state: { cancelled: boolean }): Promise<BrowserBenchRun['endurance']> {
    await this.wait(1500);
    const start = this.deps.memoryKb();
    const times: number[] = [];
    for (let i = 0; i < cycles; i++) {
      if (state.cancelled) throw new Cancelled();
      const t0 = performance.now();
      const tab = this.deps.tabs.create({ url: NEW_TAB_URL, activate: false });
      opened.add(tab.id);
      if (await this.loaded(this.deps.tabs.webContentsOf(tab.id))) times.push(performance.now() - t0);
      await this.closeTab(tab.id, opened);
    }
    await this.wait(2000);
    const end = this.deps.memoryKb();
    if (times.length < 20) return null;
    return {
      cycles,
      memoryStartMb: Math.round(start / 102.4) / 10,
      memoryEndMb: Math.round(end / 102.4) / 10,
      firstOpenMs: median(times.slice(0, 10)) ?? 0,
      lastOpenMs: median(times.slice(-10)) ?? 0,
    };
  }

  /** Runs one of the fixed scripts above in a page, with a time limit. Never page-supplied code. */
  private async exec<T>(wc: WebContents, code: string, timeoutMs: number): Promise<T | null> {
    if (wc.isDestroyed()) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs)));
    try {
      return await Promise.race([wc.executeJavaScript(code, true) as Promise<T>, limit]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
