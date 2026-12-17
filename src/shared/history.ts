/** Date filters and grouping for the history page. */
import type { HistoryEntry } from './types';
import type { Translator } from './i18n';
import { displayUrl, hostOf } from './url';
import { formatDate } from './i18n/format';

/** "Today", "Yesterday" or the full date; in the interface language when a translator is given. */
export function dayLabel(ts: number, tr?: Translator): string {
  const t = tr ? tr.t : (text: string) => text;
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return t('Today');
  if (d.toDateString() === yesterday.toDateString()) return t('Yesterday');
  return formatDate(d, tr?.locale ?? 'en', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export type HistoryRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';

/** Start and end (inclusive, in ms) of a date filter; `now` is passed in for tests. */
export function rangeBounds(range: HistoryRange, custom: { from: string; to: string }, now = Date.now()): { from: number | null; to: number | null } {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const today = startOfDay(now);
  switch (range) {
    case 'today':
      return { from: today, to: null };
    case 'yesterday': {
      const y = startOfDay(today - 1);
      return { from: y, to: today - 1 };
    }
    case 'week':
      return { from: startOfDay(today - 6 * 86_400_000), to: null };
    case 'month':
      return { from: startOfDay(today - 29 * 86_400_000), to: null };
    case 'custom': {
      const parse = (v: string) => (v ? new Date(`${v}T00:00:00`).getTime() : NaN);
      const from = parse(custom.from);
      const to = parse(custom.to);
      return { from: Number.isFinite(from) ? from : null, to: Number.isFinite(to) ? to + 86_400_000 - 1 : null };
    }
    default:
      return { from: null, to: null };
  }
}

export interface HistoryRow {
  key: string;
  day: string;
  host: string;
  entries: HistoryEntry[];
}

/** Groups entries of the same day by site, keeping the order of each site's newest visit. */
export function groupBySite(entries: HistoryEntry[], tr?: Translator): HistoryRow[] {
  const rows: HistoryRow[] = [];
  const index = new Map<string, HistoryRow>();
  for (const e of entries) {
    const day = dayLabel(e.visitedAt, tr);
    const host = hostOf(e.url) || displayUrl(e.url);
    const key = `${day}|${host}`;
    const row = index.get(key);
    if (row) row.entries.push(e);
    else {
      const created = { key, day, host, entries: [e] };
      index.set(key, created);
      rows.push(created);
    }
  }
  return rows;
}

