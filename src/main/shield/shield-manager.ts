/**
 * Aether Shield: cancels requests to advertising and tracking servers named by EasyList and
 * EasyPrivacy (whole domains only, see src/shared/shield-rules.ts), with exceptions per site and
 * the user's own rules.
 *
 * It only ever cancels a request: it never changes one, never touches the page that is being
 * opened (main frames are not blocked), and leaves Chromium's protections (Safe Browsing,
 * certificates, sandboxing) and any policy set by an administrator as they are. Requests from
 * Aether's own pages, extensions and servers on this computer or the local network are never
 * blocked. Not every advert is blocked: adverts served from a site's own domain, inside videos,
 * or by rules Aether cannot apply exactly, stay.
 */
import { net, type OnBeforeRequestListenerDetails, type Session, webContents as allWebContents } from 'electron';
import { compileList, parseCustomRules, RuleSet, type CompiledList, type ShieldCategory } from '@shared/shield-rules';
import { networkOfHost } from '@shared/network';
import type { ShieldBlocked, ShieldStatus, ShieldTabInfo } from '@shared/types';
import type { AppDatabase } from '../db/database';
import type { SettingsManager } from '../managers/settings-manager';

const LISTS_KEY = 'shield.lists';
const STATS_KEY = 'shield.stats';
const SOURCES: Record<ShieldCategory, string> = {
  ads: 'https://easylist.to/easylist/easylist.txt',
  trackers: 'https://easylist.to/easylist/easyprivacy.txt',
};
const MAX_DOWNLOAD = 8 * 1024 * 1024;

interface BundledData {
  builtFrom: { repository: string; commit: string; date: string };
  lists: Record<ShieldCategory, CompiledList>;
}

interface StoredLists {
  updatedAt: number;
  lists: Record<ShieldCategory, CompiledList>;
}

interface TabStats {
  url: string;
  ads: number;
  trackers: number;
  recent: ShieldBlocked[];
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export class ShieldManager {
  private rules: RuleSet | null = null;
  private bundled: BundledData | null = null;
  private loading: Promise<void> | null = null;
  private readonly tabs = new Map<number, TabStats>();
  private totals: { ads: number; trackers: number; since: number };
  private dirty = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private countsTimer: NodeJS.Timeout | null = null;
  private readonly attached = new WeakSet<Session>();

  constructor(
    private readonly db: AppDatabase,
    private readonly settings: SettingsManager,
    /** Called (at most twice a second) when the number blocked on some tabs changed. */
    private readonly onCounts: (counts: Record<number, number>) => void,
  ) {
    const saved = db.getJson<{ ads?: number; trackers?: number; since?: number }>(STATS_KEY);
    this.totals = { ads: saved?.ads ?? 0, trackers: saved?.trackers ?? 0, since: saved?.since ?? Date.now() };
    settings.on('change', (next, previous) => {
      if (next.shield.customRules !== previous.shield.customRules) void this.rebuild();
    });
  }

  /** Loads the rules (the bundled lists, or the newer ones the user downloaded). */
  load(): Promise<void> {
    this.loading ??= this.rebuild();
    return this.loading;
  }

  protected async rebuild(): Promise<void> {
    if (!this.bundled) {
      // A separate chunk, read only when Shield starts, so it costs nothing before.
      this.bundled = JSON.parse((await import('./filters.json?raw')).default) as BundledData;
    }
    const stored = this.storedLists();
    const lists = stored?.lists ?? this.bundled.lists;
    const rules = new RuleSet();
    const custom = parseCustomRules(this.settings.get().shield.customRules).list;
    // The user's exceptions and blocks come first, so they win over the lists.
    rules.add({ block: [], blockThirdParty: [], allow: custom.allow }, 'ads');
    rules.add({ block: custom.block, blockThirdParty: [], allow: [] }, 'ads');
    rules.add(lists.trackers, 'trackers');
    rules.add(lists.ads, 'ads');
    this.rules = rules;
  }

  private storedLists(): StoredLists | null {
    const stored = this.db.getJson<StoredLists>(LISTS_KEY);
    if (!stored || typeof stored.updatedAt !== 'number' || !stored.lists?.ads || !stored.lists?.trackers) return null;
    return stored;
  }

  /** The lists in use: the ones the user downloaded, or the ones that came with Aether. */
  protected currentLists(): Record<ShieldCategory, CompiledList> | null {
    return this.storedLists()?.lists ?? this.bundled?.lists ?? null;
  }

  attach(ses: Session): void {
    if (this.attached.has(ses)) return;
    this.attached.add(ses);
    void this.load();
    ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
      let cancel: boolean;
      try {
        cancel = this.decide(details);
      } catch {
        // A failed decision lets the request through rather than breaking the page.
        cancel = false;
      }
      callback({ cancel });
    });
  }

  /** The site setting of a host ('off', 'trackers' or 'default'), subdomains included. */
  siteMode(host: string): 'off' | 'trackers' | 'default' {
    const sites = this.settings.get().shield.sites;
    let h = host.toLowerCase();
    for (let i = 0; i < 10; i++) {
      const mode = sites[h];
      if (mode) return mode;
      const dot = h.indexOf('.');
      if (dot < 0) break;
      h = h.slice(dot + 1);
    }
    return 'default';
  }

  /** True to cancel the request. */
  decide(details: Pick<OnBeforeRequestListenerDetails, 'url' | 'resourceType' | 'webContentsId'> & { referrer?: string }): boolean {
    const wcId = details.webContentsId;
    if (details.resourceType === 'mainFrame') {
      // A new page: its count starts again.
      if (wcId !== undefined) this.resetTab(wcId, details.url);
      return false;
    }
    const shield = this.settings.get().shield;
    if (!shield.enabled || !this.rules || wcId === undefined) return false;
    let target: URL;
    try {
      target = new URL(details.url);
    } catch {
      return false;
    }
    if (networkOfHost(target.hostname) !== 'internet') return false;
    const contents = allWebContents.fromId(wcId);
    let pageUrl = contents && !contents.isDestroyed() ? contents.getURL() : '';
    // A new page can ask for its first files before the tab reports the page's address; it still
    // gives the earlier page's, or none, and those requests would get through. Such a request
    // names the page it comes from as its referrer, which is compared with the page being opened.
    const opening = this.tabs.get(wcId)?.url;
    if (opening && opening !== pageUrl && details.referrer && originOf(details.referrer) === originOf(opening)) pageUrl = opening;
    let pageHost: string;
    try {
      const page = new URL(pageUrl);
      if (page.protocol !== 'http:' && page.protocol !== 'https:') return false;
      pageHost = page.hostname;
    } catch {
      return false;
    }
    const mode = this.siteMode(pageHost);
    if (mode === 'off') return false;
    const match = this.rules.match(target.hostname, pageHost);
    if (!match) return false;
    if (match.category === 'ads' && (!shield.ads || mode === 'trackers')) return false;
    if (match.category === 'trackers' && !shield.trackers) return false;
    this.record(wcId, pageUrl, { host: target.hostname, domain: match.domain, category: match.category, type: details.resourceType, at: Date.now() });
    return true;
  }

  private resetTab(wcId: number, url: string): void {
    this.tabs.set(wcId, { url, ads: 0, trackers: 0, recent: [] });
    this.scheduleCounts();
  }

  private record(wcId: number, url: string, blocked: ShieldBlocked): void {
    let stats = this.tabs.get(wcId);
    if (!stats) {
      stats = { url, ads: 0, trackers: 0, recent: [] };
      this.tabs.set(wcId, stats);
    }
    stats[blocked.category]++;
    stats.recent.unshift(blocked);
    if (stats.recent.length > 50) stats.recent.length = 50;
    this.totals[blocked.category]++;
    this.dirty = true;
    this.flushTimer ??= setTimeout(() => this.flush(), 30_000);
    this.scheduleCounts();
  }

  private scheduleCounts(): void {
    if (this.countsTimer) return;
    this.countsTimer = setTimeout(() => {
      this.countsTimer = null;
      const counts: Record<number, number> = {};
      for (const [id, s] of this.tabs) {
        // Forget pages that closed.
        if (!allWebContents.fromId(id)) this.tabs.delete(id);
        else counts[id] = s.ads + s.trackers;
      }
      this.onCounts(counts);
    }, 500);
  }

  /** Writes the totals to the database (also called before quitting). */
  flush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (!this.dirty) return;
    this.dirty = false;
    this.db.setJson(STATS_KEY, this.totals);
  }

  forget(wcId: number): void {
    this.tabs.delete(wcId);
  }

  tabInfo(wcId: number | null, pageUrl: string): ShieldTabInfo {
    const stats = wcId !== null ? this.tabs.get(wcId) : undefined;
    let host = '';
    try {
      const u = new URL(pageUrl);
      if (u.protocol === 'http:' || u.protocol === 'https:') host = u.hostname;
    } catch {
      host = '';
    }
    return {
      host,
      siteMode: host ? this.siteMode(host) : 'default',
      ads: stats?.ads ?? 0,
      trackers: stats?.trackers ?? 0,
      recent: stats?.recent.slice(0, 30) ?? [],
    };
  }

  status(): ShieldStatus {
    const stored = this.storedLists();
    const lists = stored?.lists ?? this.bundled?.lists ?? null;
    return {
      enabled: this.settings.get().shield.enabled,
      ready: this.rules !== null,
      rules: this.rules?.size ?? 0,
      source: stored ? 'downloaded' : 'bundled',
      updatedAt: stored ? stored.updatedAt : this.bundled ? Date.parse(this.bundled.builtFrom.date) : null,
      versions: { ads: lists?.ads.version ?? null, trackers: lists?.trackers.version ?? null },
      skipped: (lists?.ads.skipped ?? 0) + (lists?.trackers.skipped ?? 0),
      totals: { ...this.totals },
      customInvalidLines: parseCustomRules(this.settings.get().shield.customRules).invalid,
    };
  }

  /** Downloads the current EasyList and EasyPrivacy and applies them. */
  async updateLists(fetcher: typeof net.fetch = (url, init) => net.fetch(url, init)): Promise<ShieldStatus> {
    const lists = {} as Record<ShieldCategory, CompiledList>;
    for (const category of ['ads', 'trackers'] as const) {
      const response = await fetcher(SOURCES[category]);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      if (text.length > MAX_DOWNLOAD) throw new Error('The list is larger than expected.');
      if (!/^\[Adblock Plus/i.test(text.trimStart())) throw new Error('The download is not a filter list.');
      const list = compileList(text);
      // A real list has thousands of domain rules; far fewer means a broken download.
      if (list.block.length + list.blockThirdParty.length < 500) throw new Error('The list has too few rules.');
      lists[category] = list;
    }
    this.db.setJson(LISTS_KEY, { updatedAt: Date.now(), lists } satisfies StoredLists);
    await this.rebuild();
    return this.status();
  }

  /** Goes back to the lists that came with Aether. */
  async useBundled(): Promise<ShieldStatus> {
    this.db.run('DELETE FROM kv WHERE key = ?', LISTS_KEY);
    await this.rebuild();
    return this.status();
  }

  resetTotals(): void {
    this.totals = { ads: 0, trackers: 0, since: Date.now() };
    this.dirty = true;
    this.flush();
  }
}
