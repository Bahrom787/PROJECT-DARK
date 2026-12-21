/**
 * Benchmark Center: the browser's own speed, measured on this computer by running real steps
 * (opening tabs, switching workspaces, drawing frames). Nothing here is a fixed or typical figure:
 * every number in a run comes from that run, and a step that could not be measured stays null.
 */
import { msg } from './i18n';

export type BenchCompareMode = 'standard' | 'gaming' | 'lite';

export const BENCH_COMPARE_MODES: { id: BenchCompareMode; name: string }[] = [
  { id: 'standard', name: msg('Standard') },
  { id: 'gaming', name: msg('Gaming') },
  { id: 'lite', name: msg('Lite Mode') },
];

/** Tab counts for the memory test. */
export const MEMORY_TAB_COUNTS = [5, 10, 20] as const;

export interface BenchOptions {
  /** Runs the short set again in Standard, Gaming and Lite Mode, then restores the settings. */
  compareModes: boolean;
  /** Opens and closes tabs for about a minute and checks that memory comes back down. */
  endurance: boolean;
}

export interface FrameStats {
  /** Frames drawn in the sample. */
  frames: number;
  fps: number;
  /** Median and 95th percentile time between frames, in milliseconds. */
  medianMs: number;
  p95Ms: number;
  /** Frames that took longer than two 60 Hz frames (33 ms). */
  longFrames: number;
}

export interface MemoryPoint {
  tabs: number;
  /** All Aether processes with the extra tabs open, in megabytes. */
  totalMb: number;
  /** Increase over the same moment without those tabs, divided by the tab count. */
  perTabMb: number;
}

export interface EnduranceResult {
  cycles: number;
  memoryStartMb: number;
  memoryEndMb: number;
  /** Median tab open time over the first and the last ten cycles. */
  firstOpenMs: number;
  lastOpenMs: number;
}

/** The short set of measurements repeated in each mode. */
export interface ModeResult {
  mode: BenchCompareMode;
  tabOpenMs: number | null;
  newTabPaintMs: number | null;
  frames: FrameStats | null;
  memory5PerTabMb: number | null;
}

export interface BrowserBenchRun {
  id: string;
  startedAt: number;
  finishedAt?: number;
  cancelled?: boolean;
  /** What the numbers depend on, recorded with them. */
  machine: { platform: string; arch: string; cpu: string; cores: number; memoryGb: number; version: string; hardwareAcceleration: boolean; mode: string };
  startupMs: number | null;
  tabOpenMs: number | null;
  newTabPaintMs: number | null;
  memory: MemoryPoint[];
  workspaceSwitchMs: number | null;
  frames: FrameStats | null;
  themeApplyMs: number | null;
  endurance: EnduranceResult | null;
  modes: ModeResult[];
  /** Plain reasons for steps that were skipped or failed. */
  notes: string[];
}

export interface BenchProgress {
  run: BrowserBenchRun;
  step: string;
  done: number;
  total: number;
}

export function median(values: readonly number[]): number | null {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function percentile(values: readonly number[], p: number): number | null {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index]!;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Statistics from frame timestamps (requestAnimationFrame times, in ms). */
export function frameStats(timestamps: readonly number[]): FrameStats | null {
  if (timestamps.length < 3) return null;
  const gaps: number[] = [];
  for (let i = 1; i < timestamps.length; i++) gaps.push(timestamps[i]! - timestamps[i - 1]!);
  const span = timestamps[timestamps.length - 1]! - timestamps[0]!;
  return {
    frames: gaps.length,
    fps: span > 0 ? round1((gaps.length * 1000) / span) : 0,
    medianMs: round1(median(gaps) ?? 0),
    p95Ms: round1(percentile(gaps, 95) ?? 0),
    longFrames: gaps.filter((g) => g > 33.4).length,
  };
}

/** Memory test numbers from the totals before and with the tabs (both in kilobytes). */
export function memoryPoint(tabs: number, baseKb: number, withTabsKb: number): MemoryPoint {
  return { tabs, totalMb: round1(withTabsKb / 1024), perTabMb: round1(Math.max(0, withTabsKb - baseKb) / 1024 / tabs) };
}

export function emptyRun(id: string, startedAt: number, machine: BrowserBenchRun['machine']): BrowserBenchRun {
  return { id, startedAt, machine, startupMs: null, tabOpenMs: null, newTabPaintMs: null, memory: [], workspaceSwitchMs: null, frames: null, themeApplyMs: null, endurance: null, modes: [], notes: [] };
}

/** How many progress steps a run with these options has. */
export function benchSteps(options: BenchOptions): number {
  return 7 + (options.endurance ? 1 : 0) + (options.compareModes ? BENCH_COMPARE_MODES.length : 0);
}

/** A runnable list of what a run measured, for copying into a report. Untranslated figures only. */
export function benchText(run: BrowserBenchRun): string {
  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  const f = (s: FrameStats | null) => (s ? `${s.fps} fps, median ${s.medianMs} ms, p95 ${s.p95Ms} ms, ${s.longFrames} long` : '—');
  const m = run.machine;
  const lines = [
    `Aether ${m.version} · ${m.platform} ${m.arch} · ${m.cpu} (${m.cores}) · ${m.memoryGb} GB · GPU ${m.hardwareAcceleration ? 'on' : 'off'} · mode ${m.mode}`,
    `Date: ${new Date(run.startedAt).toISOString()}`,
    `Start-up: ${ms(run.startupMs)}`,
    `Tab open: ${ms(run.tabOpenMs)}`,
    `New tab first paint: ${ms(run.newTabPaintMs)}`,
    ...run.memory.map((p) => `Memory with ${p.tabs} tabs: ${p.totalMb} MB total, +${p.perTabMb} MB per tab`),
    `Workspace switch: ${ms(run.workspaceSwitchMs)}`,
    `Frames: ${f(run.frames)}`,
    `Theme apply: ${ms(run.themeApplyMs)}`,
  ];
  if (run.endurance) {
    const e = run.endurance;
    lines.push(`Long run: ${e.cycles} cycles, memory ${e.memoryStartMb} → ${e.memoryEndMb} MB, tab open ${Math.round(e.firstOpenMs)} → ${Math.round(e.lastOpenMs)} ms`);
  }
  for (const r of run.modes) lines.push(`[${r.mode}] tab open ${ms(r.tabOpenMs)}, first paint ${ms(r.newTabPaintMs)}, frames ${f(r.frames)}, +${r.memory5PerTabMb ?? '—'} MB per tab`);
  for (const note of run.notes) lines.push(`Note: ${note}`);
  return lines.join('\n');
}
