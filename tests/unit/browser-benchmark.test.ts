import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import type { WebContents } from 'electron';
import { BrowserBenchmark, type BenchDeps } from '../../src/main/benchmark';
import { benchSteps, benchText, frameStats, median, memoryPoint, percentile, type BrowserBenchRun } from '../../src/shared/browser-benchmark';
import { applySettingsPatch, defaultSettings, settingsSchema, type Settings } from '../../src/shared/settings';
import type { TabState } from '../../src/shared/types';

describe('benchmark statistics', () => {
  it('takes medians and percentiles of what was measured', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
    expect(percentile([5], 50)).toBe(5);
  });
  it('turns frame times into frames per second and long frames', () => {
    const steady = Array.from({ length: 61 }, (_, i) => i * (1000 / 60));
    const s = frameStats(steady)!;
    expect(s.frames).toBe(60);
    expect(s.fps).toBeCloseTo(60, 0);
    expect(s.longFrames).toBe(0);
    const janky = [0, 16, 32, 100, 116];
    expect(frameStats(janky)?.longFrames).toBe(1);
    expect(frameStats([0, 16])).toBeNull();
  });
  it('reports memory per extra tab and never a negative growth', () => {
    expect(memoryPoint(5, 500 * 1024, 750 * 1024)).toEqual({ tabs: 5, totalMb: 750, perTabMb: 50 });
    expect(memoryPoint(5, 800 * 1024, 750 * 1024).perTabMb).toBe(0);
  });
  it('counts its steps and writes a text summary with dashes for what was not measured', () => {
    expect(benchSteps({ compareModes: false, endurance: false })).toBe(7);
    expect(benchSteps({ compareModes: true, endurance: true })).toBe(11);
    const run: BrowserBenchRun = {
      id: 'r',
      startedAt: 0,
      machine: { platform: 'linux', arch: 'x64', cpu: 'Test CPU', cores: 4, memoryGb: 8, version: '2.1.0', hardwareAcceleration: true, mode: 'standard' },
      startupMs: 812,
      tabOpenMs: 120.4,
      newTabPaintMs: null,
      memory: [{ tabs: 5, totalMb: 700, perTabMb: 40 }],
      workspaceSwitchMs: null,
      frames: null,
      themeApplyMs: 30,
      endurance: null,
      modes: [],
      notes: ['Workspace switch needs a second workspace with at least one tab.'],
    };
    const text = benchText(run);
    expect(text).toContain('Start-up: 812 ms');
    expect(text).toContain('New tab first paint: —');
    expect(text).toContain('Memory with 5 tabs: 700 MB total, +40 MB per tab');
  });
});

/** A page that loads right away and answers the runner's fixed scripts. */
class FakePage extends EventEmitter {
  destroyed = false;
  constructor() {
    super();
    setTimeout(() => this.emit('did-finish-load'), 5);
  }
  isDestroyed() {
    return this.destroyed;
  }
  executeJavaScript(code: string): Promise<unknown> {
    if (code.includes('first-contentful-paint')) return Promise.resolve(42);
    if (code.includes('const stamps')) return Promise.resolve(Array.from({ length: 31 }, (_, i) => i * 16.7));
    return Promise.resolve(true);
  }
}

function setup(workspaces = 2) {
  let settings: Settings = defaultSettings();
  const pages = new Map<string, FakePage>();
  const store = new Map<string, unknown>();
  let active: string | null = 'start';
  let next = 0;
  const ui = new FakePage();
  const switched: string[] = [];
  const deps: BenchDeps = {
    db: { getJson: (k: string) => (store.get(k) as never) ?? null, setJson: (k: string, v: unknown) => void store.set(k, v) } as never,
    version: '2.1.0',
    settings: {
      get: () => settings,
      update: (patch) => (settings = applySettingsPatch(settings, patch)),
      replaceSection: (key, value) => (settings = settingsSchema.parse({ ...settings, [key]: value })),
    },
    tabs: {
      create: (options) => {
        const id = `t${next++}`;
        pages.set(id, new FakePage());
        if (options.activate !== false) active = id;
        return { id } as TabState;
      },
      close: async (id) => {
        pages.get(id)!.destroyed = true;
        pages.delete(id);
      },
      activate: (id) => void (active = id),
      webContentsOf: (id) => (pages.get(id) as unknown as WebContents) ?? null,
    },
    activeTabId: () => active,
    workspacesWithTabs: () => ['home', 'work'].slice(0, workspaces),
    activateWorkspace: (id) => void switched.push(id),
    flushState: () => undefined,
    ui: () => ui as unknown as WebContents,
    memoryKb: () => 500 * 1024 + pages.size * 30 * 1024,
    startupMs: () => 900,
    wait: () => Promise.resolve(),
  };
  return { deps, pages, store, switched, get settings() {
    return settings;
  }, get active() {
    return active;
  } };
}

async function finished(bench: BrowserBenchmark, options: { compareModes: boolean; endurance: boolean }): Promise<BrowserBenchRun> {
  return new Promise((resolve) => bench.start(options, (run) => (run.finishedAt ? resolve(run) : undefined)));
}

describe('benchmark runner', () => {
  it('measures every step, closes its tabs and keeps the run', async () => {
    const env = setup();
    const before = structuredClone(env.settings);
    const bench = new BrowserBenchmark(env.deps);
    const run = await finished(bench, { compareModes: true, endurance: true });
    expect(run.cancelled).toBeUndefined();
    expect(run.startupMs).toBe(900);
    expect(run.tabOpenMs).not.toBeNull();
    expect(run.newTabPaintMs).toBe(42);
    expect(run.memory.map((p) => p.tabs)).toEqual([5, 10, 20]);
    expect(run.memory[0]!.perTabMb).toBe(30);
    expect(run.workspaceSwitchMs).not.toBeNull();
    expect(env.switched.at(-1)).toBe('home');
    expect(run.frames?.fps).toBeGreaterThan(50);
    expect(run.themeApplyMs).not.toBeNull();
    expect(run.endurance?.cycles).toBe(40);
    expect(run.modes.map((m) => m.mode)).toEqual(['standard', 'gaming', 'lite']);
    expect(env.pages.size).toBe(0);
    expect(env.active).toBe('start');
    // Theme, mode and Lite Mode are back as they were.
    expect(env.settings.appearance).toEqual(before.appearance);
    expect(env.settings.performance).toEqual(before.performance);
    expect(env.settings.browserModes).toEqual(before.browserModes);
    expect(bench.list()).toHaveLength(1);
    expect(bench.running()).toBe(false);
  });
  it('says why the workspace switch was not measured, and refuses a second run at the same time', async () => {
    const env = setup(1);
    const bench = new BrowserBenchmark(env.deps);
    const done = finished(bench, { compareModes: false, endurance: false });
    expect(() => bench.start({ compareModes: false, endurance: false }, () => undefined)).toThrow();
    const run = await done;
    expect(run.workspaceSwitchMs).toBeNull();
    expect(run.notes).toContain('Workspace switch needs a second workspace with at least one tab.');
  });
  it('stops when asked and still puts the settings back', async () => {
    const env = setup();
    const before = structuredClone(env.settings);
    const bench = new BrowserBenchmark(env.deps);
    const done = new Promise<BrowserBenchRun>((resolve) =>
      bench.start({ compareModes: true, endurance: false }, (run, step) => {
        if (step === 'Gaming') bench.cancel();
        if (run.finishedAt) resolve(run);
      }),
    );
    const run = await done;
    expect(run.cancelled).toBe(true);
    expect(env.settings.browserModes).toEqual(before.browserModes);
    expect(env.settings.appearance).toEqual(before.appearance);
    expect(env.pages.size).toBe(0);
  });
});
