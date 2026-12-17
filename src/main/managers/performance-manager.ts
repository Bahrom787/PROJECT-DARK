/**
 * Sleeping tabs and process metrics. A tab is only put to sleep when nothing would be lost:
 * it is not visible, not playing audio or video (even muted), not downloading, has no DevTools open, and its page
 * did not refuse to unload (a beforeunload handler keeps it awake).
 */
import { app } from 'electron';
import type { PerfOverview, ProcessMetric } from '@shared/types';
import type { Settings } from '@shared/settings';
import type { DownloadManager } from './download-manager';
import type { SettingsManager } from './settings-manager';
import type { TabManager } from './tab-manager';
import { mainTranslator } from '../i18n';

const MODE_SLEEP_MINUTES: Record<Settings['performance']['mode'], number> = {
  performance: 0,
  balanced: 30,
  eco: 10,
};

export function sleepThresholdMinutes(performance: Settings['performance']): number {
  if (performance.sleepAfterMinutes !== null && performance.sleepAfterMinutes !== undefined) return performance.sleepAfterMinutes;
  return MODE_SLEEP_MINUTES[performance.mode] ?? 30;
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
}

/** A tab that can sleep without anything being lost or interrupted. */
export function canSleep(t: SleepCandidate): boolean {
  return !t.sleeping && !t.visible && !t.audible && !t.mediaPlaying && !t.downloading && !t.devtools;
}

/** Pure decision used by the timer and by the unit tests. */
export function tabsToSleep(candidates: SleepCandidate[], thresholdMinutes: number, now: number): string[] {
  if (thresholdMinutes <= 0) return [];
  const limit = thresholdMinutes * 60_000;
  return candidates.filter((t) => canSleep(t) && now - t.lastActiveAt >= limit).map((t) => t.id);
}

export class PerformanceManager {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly tabs: TabManager,
    private readonly downloads: DownloadManager,
    private readonly settings: SettingsManager,
  ) {}

  start(): void {
    this.timer = setInterval(() => this.tick(), 60_000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Milliseconds from the start of the main process until the browser UI finished loading. */
  private startupMs: number | null = null;

  markStartup(): void {
    if (this.startupMs === null) this.startupMs = Math.round(process.uptime() * 1000);
  }

  tick(now = Date.now()): string[] {
    const threshold = sleepThresholdMinutes(this.settings.get().performance);
    const ids = tabsToSleep(this.candidates(), threshold, now);
    for (const id of ids) this.tabs.sleep(id);
    return ids;
  }

  /** Puts every tab to sleep that can sleep safely now, whatever the timer says. */
  sleepInactive(): string[] {
    const ids = this.candidates()
      .filter(canSleep)
      .map((t) => t.id);
    return ids.filter((id) => this.tabs.sleep(id));
  }

  overview(): PerfOverview {
    const tabs = this.tabs.model.tabs;
    return {
      processes: this.metrics(),
      startupMs: this.startupMs,
      uptimeSeconds: Math.round(process.uptime()),
      unresponsive: this.tabs.unresponsiveIds().filter((id) => this.tabs.model.getTab(id)),
      crashed: tabs.filter((t) => t.crashed).map((t) => t.id),
      background: {
        playing: tabs.filter((t) => t.audible || t.mediaPlaying).length,
        downloads: this.downloads.activeCount(),
      },
      sleepAfterMinutes: sleepThresholdMinutes(this.settings.get().performance),
    };
  }

  private candidates(): SleepCandidate[] {
    const visible = new Set(this.tabs.model.visibleTabIds());
    return this.tabs.model.tabs.map((t) => {
      const wc = this.tabs.webContentsOf(t.id);
      return {
        id: t.id,
        lastActiveAt: t.lastActiveAt,
        visible: visible.has(t.id),
        audible: t.audible || Boolean(wc?.isCurrentlyAudible()),
        mediaPlaying: t.mediaPlaying,
        downloading: wc ? this.downloads.hasActiveDownloadFrom(wc.id) : false,
        devtools: Boolean(wc?.isDevToolsOpened()),
        sleeping: t.sleeping,
        pinned: t.pinned,
      };
    });
  }

  metrics(): ProcessMetric[] {
    const { t } = mainTranslator(this.settings.get());
    const byPid = new Map<number, { tabId: string; title: string }>();
    for (const tab of this.tabs.model.tabs) {
      const wc = this.tabs.webContentsOf(tab.id);
      if (wc) byPid.set(wc.getOSProcessId(), { tabId: tab.id, title: tab.title });
    }
    return app.getAppMetrics().map((m) => {
      const tab = byPid.get(m.pid);
      return {
        pid: m.pid,
        type: m.type,
        cpu: Math.round(m.cpu.percentCPUUsage * 10) / 10,
        memoryKb: m.memory.workingSetSize,
        tabId: tab?.tabId ?? null,
        title: tab?.title ?? (m.type === 'Browser' ? t('Aether (main process)') : m.name ?? m.serviceName ?? m.type),
      };
    });
  }
}
