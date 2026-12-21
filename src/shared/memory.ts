/**
 * Aether Memory Manager: when background tabs go to sleep.
 *
 * Two rules decide, both only for tabs that can sleep without losing anything (see
 * SleepCandidate and canSleep):
 *   - time: a tab asleep after it has been in the background for the chosen minutes;
 *   - limit: when more background tabs are awake than the limit, the ones unused for longest
 *     sleep first, but only after a minute in the background, so a quick look elsewhere and back
 *     never reloads a page.
 * When the computer is short of memory, background tabs that have been unused for a minute
 * sleep, oldest first, half of them per check.
 *
 * A sleeping tab keeps its address, title and back/forward list and loads again when opened.
 * What the page held in memory (a half-watched video's position, an app's unsaved state that
 * Aether could not see) can be lost; Aether never promises otherwise.
 */
import { ENERGY_SAVER_SLEEP_MINUTES, energySaverActive } from './performance';
import type { Settings } from './settings';

type Perf = Settings['performance'];

const MODE_SLEEP_MINUTES: Record<Perf['mode'], number> = { performance: 0, balanced: 30, eco: 10 };

export const MEMORY_MODES = ['auto', 'disabled', 'balanced', 'aggressive', 'custom'] as const;
export type MemoryMode = (typeof MEMORY_MODES)[number];

export const MEMORY_PRESETS: Record<'balanced' | 'aggressive', { sleepMinutes: number; maxLive: number }> = {
  balanced: { sleepMinutes: 30, maxLive: 8 },
  aggressive: { sleepMinutes: 5, maxLive: 3 },
};

/** Lite Mode keeps at most this many background tabs awake, for at most 10 minutes. */
export const LITE_LIMITS = { sleepMinutes: 10, maxLive: 4 };

/** Free memory below this share of the total counts as "short of memory". */
export const LOW_MEMORY_SHARE = 0.1;

export interface MemoryPolicy {
  /** Minutes in the background before a tab sleeps; 0 = never by time. */
  sleepMinutes: number;
  /** The most background tabs kept awake; 0 = no limit. */
  maxLive: number;
  lowMemory: 'sleep' | 'nothing';
  exceptions: string[];
}

/**
 * The older rule, still used by "auto": Memory Saver's choice wins over the performance mode;
 * Energy Saver shortens it to at most 10 minutes, unless the user chose "Never".
 */
export function sleepThresholdMinutes(performance: Pick<Perf, 'mode' | 'sleepAfterMinutes' | 'energySaver'> & Partial<Perf>, onBattery = false): number {
  const chosen = performance.sleepAfterMinutes;
  const minutes = chosen !== null && chosen !== undefined ? chosen : (MODE_SLEEP_MINUTES[performance.mode] ?? 30);
  if (chosen === 0 || !energySaverActive(performance, onBattery)) return minutes;
  return minutes === 0 ? ENERGY_SAVER_SLEEP_MINUTES : Math.min(minutes, ENERGY_SAVER_SLEEP_MINUTES);
}

export function memoryPolicy(performance: Perf, onBattery = false): MemoryPolicy {
  const mode: MemoryMode = performance.memoryMode ?? 'auto';
  const exceptions = performance.sleepExceptions ?? [];
  const lowMemory = performance.lowMemory ?? 'sleep';
  if (mode === 'disabled') return { sleepMinutes: 0, maxLive: 0, lowMemory: 'nothing', exceptions };
  let sleepMinutes: number;
  let maxLive: number;
  if (mode === 'auto') {
    sleepMinutes = sleepThresholdMinutes(performance, onBattery);
    maxLive = 0;
  } else if (mode === 'custom') {
    sleepMinutes = performance.sleepAfterMinutes ?? 30;
    maxLive = performance.maxLiveTabs ?? 0;
  } else {
    ({ sleepMinutes, maxLive } = MEMORY_PRESETS[mode]);
  }
  if (mode !== 'auto' && energySaverActive(performance, onBattery) && sleepMinutes !== 0) sleepMinutes = Math.min(sleepMinutes, ENERGY_SAVER_SLEEP_MINUTES);
  if (performance.lite) {
    sleepMinutes = sleepMinutes === 0 ? LITE_LIMITS.sleepMinutes : Math.min(sleepMinutes, LITE_LIMITS.sleepMinutes);
    maxLive = maxLive === 0 ? LITE_LIMITS.maxLive : Math.min(maxLive, LITE_LIMITS.maxLive);
  }
  return { sleepMinutes, maxLive, lowMemory, exceptions };
}

export interface SleepCandidate {
  id: string;
  lastActiveAt: number;
  visible: boolean;
  audible: boolean;
  /** Video or audio playing, even muted. */
  mediaPlaying?: boolean;
  downloading: boolean;
  devtools: boolean;
  sleeping: boolean;
  pinned: boolean;
  /** The page's address, for site exceptions. */
  url?: string;
  /** The user asked to keep this tab awake. */
  keepAwake?: boolean;
  /** Camera or microphone in use: a call. */
  capturing?: boolean;
  /** An AI answer is being written in this tab. */
  aiBusy?: boolean;
}

/** A tab that can sleep without anything being lost or interrupted. */
export function canSleep(t: SleepCandidate): boolean {
  return !t.sleeping && !t.visible && !t.audible && !t.mediaPlaying && !t.downloading && !t.devtools && !t.keepAwake && !t.capturing && !t.aiBusy;
}

/** Whether a host is covered by an exception (the site itself or one of its subdomains). */
export function matchesException(url: string | undefined, exceptions: string[]): boolean {
  if (!url || exceptions.length === 0) return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return exceptions.some((e) => {
    const d = e.trim().toLowerCase().replace(/^\*\./, '');
    return d.length > 0 && (host === d || host.endsWith(`.${d}`));
  });
}

/** Background tabs must have been unused this long before the limit or low memory puts them to sleep. */
export const MIN_BACKGROUND_MS = 60_000;

export interface SleepPlan {
  ids: string[];
  /** Why each tab was chosen. */
  reasons: Record<string, 'time' | 'limit' | 'memory'>;
}

/** Pure decision used by the timer and by the unit tests. */
export function planSleep(candidates: SleepCandidate[], policy: MemoryPolicy, now: number, lowOnMemory = false): SleepPlan {
  const reasons: SleepPlan['reasons'] = {};
  const eligible = candidates.filter((t) => canSleep(t) && !matchesException(t.url, policy.exceptions));
  if (policy.sleepMinutes > 0) {
    const limit = policy.sleepMinutes * 60_000;
    for (const t of eligible) if (now - t.lastActiveAt >= limit) reasons[t.id] = 'time';
  }
  if (policy.maxLive > 0) {
    // Every awake background tab counts, even the ones that cannot sleep now.
    const awake = candidates.filter((t) => !t.sleeping && !t.visible).length - Object.keys(reasons).length;
    let over = awake - policy.maxLive;
    const oldest = eligible.filter((t) => !reasons[t.id] && now - t.lastActiveAt >= MIN_BACKGROUND_MS).sort((a, b) => a.lastActiveAt - b.lastActiveAt);
    for (const t of oldest) {
      if (over <= 0) break;
      reasons[t.id] = 'limit';
      over--;
    }
  }
  if (lowOnMemory && policy.lowMemory === 'sleep') {
    const rest = eligible.filter((t) => !reasons[t.id] && now - t.lastActiveAt >= MIN_BACKGROUND_MS).sort((a, b) => a.lastActiveAt - b.lastActiveAt);
    for (const t of rest.slice(0, Math.ceil(rest.length / 2))) reasons[t.id] = 'memory';
  }
  return { ids: Object.keys(reasons), reasons };
}

/** Kept for older callers: the tabs the time rule alone would put to sleep. */
export function tabsToSleep(candidates: SleepCandidate[], thresholdMinutes: number, now: number): string[] {
  return planSleep(candidates, { sleepMinutes: thresholdMinutes, maxLive: 0, lowMemory: 'nothing', exceptions: [] }, now).ids;
}

export function isLowOnMemory(info: { total: number; free: number } | null): boolean {
  return !!info && info.total > 0 && info.free / info.total < LOW_MEMORY_SHARE;
}
