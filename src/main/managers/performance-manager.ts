/**
 * Sleeping tabs (rules in src/shared/memory.ts) and process metrics. A tab is only put to sleep when nothing would be lost:
 * it is not visible, not playing audio or video (even muted), not downloading, has no DevTools
 * open, holds no text the user typed (TabManager.unsavedInput), and its page did not refuse to
 * unload (a beforeunload handler keeps it awake).
 */
import os from 'node:os';
import { app, powerMonitor } from 'electron';
import { isLowOnMemory, memoryPolicy, planSleep, type SleepCandidate } from '@shared/memory';
import type { PerfOverview, ProcessMetric, SystemLoad } from '@shared/types';
import type { DownloadManager } from './download-manager';
import type { SettingsManager } from './settings-manager';
import type { TabManager } from './tab-manager';
import { mainTranslator } from '../i18n';

// Kept here for callers and tests written before the Memory Manager (src/shared/memory.ts).
export { canSleep, sleepThresholdMinutes, tabsToSleep, type SleepCandidate } from '@shared/memory';

function canSleepNow(t: SleepCandidate): boolean {
  return !t.sleeping && !t.visible && !t.audible && !t.mediaPlaying && !t.downloading && !t.devtools && !t.keepAwake && !t.aiBusy;
}

/** Kilobytes of memory in total and available, as the system reports them. */
function systemMemory(): { total: number; free: number } | null {
  try {
    const info = process.getSystemMemoryInfo();
    return { total: info.total, free: info.free };
  } catch {
    return null;
  }
}

let lastCpu: { idle: number; total: number } | null = null;
function systemCpuPercent(): number | null {
  try {
    const cpus = os.cpus();
    const idle = cpus.reduce((s, c) => s + c.times.idle, 0);
    const total = cpus.reduce((s, c) => s + c.times.idle + c.times.user + c.times.nice + c.times.sys + c.times.irq, 0);
    const prev = lastCpu;
    lastCpu = { idle, total };
    if (!prev || total <= prev.total) return null;
    return Math.round((1 - (idle - prev.idle) / (total - prev.total)) * 1000) / 10;
  } catch {
    return null;
  }
}

function onBatteryPower(): boolean {
  try {
    return powerMonitor.isOnBatteryPower();
  } catch {
    return false;
  }
}

export class PerformanceManager {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly tabs: TabManager,
    private readonly downloads: DownloadManager,
    private readonly settings: SettingsManager,
  ) {}

  start(): void {
    this.timer = setInterval(() => void this.tick(), 30_000);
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

  /** Launch until the window was ready, in milliseconds; null before it was. */
  startup(): number | null {
    return this.startupMs;
  }

  /** Working memory of all Aether processes, in kilobytes, as Electron reports it. */
  totalMemoryKb(): number {
    return app.getAppMetrics().reduce((sum, m) => sum + m.memory.workingSetSize, 0);
  }

  /** Set by the controller: web contents ids of pages writing an AI answer now. */
  aiBusy: () => Set<number> = () => new Set();

  private ticking = false;

  /**
   * One check of the Memory Manager. Tabs chosen by the limit or by low memory that refuse to
   * sleep (typed text, a call, a page that asks to stay) are replaced by the next oldest.
   */
  async tick(now = Date.now()): Promise<string[]> {
    if (this.ticking) return [];
    this.ticking = true;
    try {
      const policy = memoryPolicy(this.settings.get().performance, onBatteryPower());
      const low = isLowOnMemory(systemMemory());
      const refused = new Set<string>();
      const slept: string[] = [];
      for (let round = 0; round < 4; round++) {
        const candidates = this.candidates().filter((c) => !refused.has(c.id) && !slept.includes(c.id));
        // Tabs already asleep or refused still count as they are.
        const plan = planSleep(
          [...candidates, ...this.candidates().filter((c) => refused.has(c.id)).map((c) => ({ ...c, keepAwake: true }))],
          policy,
          now,
          low,
        );
        const ids = plan.ids.filter((id) => !refused.has(id));
        if (ids.length === 0) break;
        const results = await Promise.all(ids.map((id) => this.tabs.sleep(id)));
        ids.forEach((id, i) => (results[i] ? slept.push(id) : refused.add(id)));
        // Only the limit and low memory look for replacements; the time rule is per tab.
        if (!ids.some((id, i) => !results[i] && plan.reasons[id] !== 'time')) break;
      }
      return slept;
    } finally {
      this.ticking = false;
    }
  }

  /** Puts every tab to sleep that can sleep safely now, whatever the timer says. */
  async sleepInactive(): Promise<string[]> {
    const ids = this.candidates()
      .filter(canSleepNow)
      .map((t) => t.id);
    const slept = await Promise.all(ids.map((id) => this.tabs.sleep(id)));
    return ids.filter((_id, i) => slept[i]);
  }

  /** Memory of the whole computer and the share of processor time used since the last call. */
  systemLoad(): SystemLoad {
    const mem = systemMemory();
    return { totalKb: mem?.total ?? 0, freeKb: mem?.free ?? 0, cpuPercent: systemCpuPercent() };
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
      sleepAfterMinutes: memoryPolicy(this.settings.get().performance, onBatteryPower()).sleepMinutes,
      maxLiveTabs: memoryPolicy(this.settings.get().performance, onBatteryPower()).maxLive,
      leakedTabState: this.tabs.leakedEntries(),
    };
  }

  private candidates(): SleepCandidate[] {
    const visible = new Set(this.tabs.model.visibleTabIds());
    const busy = this.aiBusy();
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
        sleeping: t.sleeping || !wc,
        pinned: t.pinned,
        url: t.url,
        keepAwake: Boolean(t.keepAwake),
        capturing: wc ? this.tabs.capturingFrom(wc.id) : false,
        aiBusy: wc ? busy.has(wc.id) : false,
      };
    });
  }

  metrics(): ProcessMetric[] {
    const { t } = mainTranslator(this.settings.get());
    // Several tabs of one site can share a renderer process: the figure belongs to all of them.
    const byPid = new Map<number, { tabId: string; title: string }>();
    const counts = new Map<number, number>();
    for (const tab of this.tabs.model.tabs) {
      const wc = this.tabs.webContentsOf(tab.id);
      if (!wc) continue;
      const pid = wc.getOSProcessId();
      counts.set(pid, (counts.get(pid) ?? 0) + 1);
      if (!byPid.has(pid)) byPid.set(pid, { tabId: tab.id, title: tab.title });
    }
    for (const [pid, entry] of byPid) {
      const more = (counts.get(pid) ?? 1) - 1;
      if (more > 0) entry.title = t('{title} and {n} more tabs in the same process', { title: entry.title, n: more });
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
