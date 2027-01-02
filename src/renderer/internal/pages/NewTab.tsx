/**
 * New tab dashboard: a Bento grid of widgets the user can move, resize, add and remove,
 * over the wallpaper chosen in Aether Studio or here.
 */
import { ClockFace, useClockNow } from '@common/Clock';
import { useWidgetInterval } from '@common/widget-interval';
import { ClockSettingsEditor } from '@common/ClockSettings';
import {
  Bookmark,
  Bot,
  FolderGit2,
  History as RestoreIcon,
  Layers,
  CalendarDays,
  CloudSun,
  Check,
  Clock3,
  Cpu,
  GripVertical,
  History as HistoryIcon,
  ImagePlus,
  Link2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Smile,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findFreeSpot, resolveLayout } from '@shared/dashboard';
import { switchBackground } from '@shared/studio';
import { WIDGET_TYPES, type Settings, type WidgetLayout, type WidgetType } from '@shared/settings';
import type { BookmarkNode, HistoryEntry, ProcessMetric } from '@shared/types';
import { displayUrl, normalizeInput } from '@shared/url';
import { modelLabel, type AiConnectionStatus } from '@shared/ai';
import type { TabSet } from '@shared/types';
import { StatusDot, statusText } from '@common/ai-status';
import { NamedIcon } from '@common/Icon';
import { call, isPhone, on } from '@common/api';
import { useCore } from '@common/store';
import { useT } from '@common/i18n';
import { msg } from '@shared/i18n';
import { Favicon } from '@common/ui';
import { formatDate } from '@shared/i18n/format';
import { weatherText, type WeatherPlace, type WeatherReport } from '@shared/weather';

const ROW_HEIGHT = 78;
const GAP = 14;

const WIDGET_INFO: Record<WidgetType, { title: string; icon: typeof Clock3; size: [number, number] }> = {
  greeting: { title: msg('Greeting'), icon: Smile, size: [8, 2] },
  weather: { title: msg('Weather'), icon: CloudSun, size: [4, 2] },
  clock: { title: msg('Clock'), icon: Clock3, size: [4, 2] },
  search: { title: msg('Search'), icon: Search, size: [12, 1] },
  quicklinks: { title: msg('Quick links'), icon: Link2, size: [8, 2] },
  favorites: { title: msg('Favorites'), icon: Bookmark, size: [4, 3] },
  recent: { title: msg('Recent'), icon: HistoryIcon, size: [4, 3] },
  notes: { title: msg('Notes'), icon: NotebookPen, size: [4, 3] },
  todo: { title: msg('To do'), icon: Check, size: [4, 3] },
  calendar: { title: msg('Calendar'), icon: CalendarDays, size: [4, 3] },
  pomodoro: { title: msg('Pomodoro'), icon: Timer, size: [4, 2] },
  system: { title: msg('System'), icon: Cpu, size: [4, 2] },
  continue: { title: msg('Continue'), icon: RestoreIcon, size: [4, 3] },
  workspaces: { title: msg('Workspaces'), icon: Layers, size: [4, 3] },
  ai: { title: msg('AI server'), icon: Bot, size: [4, 2] },
  projects: { title: msg('Local projects'), icon: FolderGit2, size: [4, 3] },
};

/** Side by side on a phone when both are there. */
const SMALL = new Set<WidgetType>(['weather', 'clock']);

type Dashboard = Settings['dashboard'];

function useDashboard(): [Dashboard | null, (next: Dashboard) => void] {
  const dashboard = useCore((s) => s.settings?.dashboard ?? null);
  return [dashboard, (next) => void useCore.getState().replaceSection('dashboard', next)];
}

function faviconOf(url: string): string | null {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? `${u.origin}/favicon.ico` : null;
  } catch {
    return null;
  }
}

function open(url: string, background = false) {
  if (background) void call('tab:create', { url, activate: false });
  else void call('tab:navigate', null, url);
}

/* ---------- widgets ---------- */

function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function GreetingWidget({ dashboard }: { dashboard: Dashboard }) {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const h = now.getHours();
  const part = h < 5 ? t('Good night') : h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
  return (
    <div className="h-full flex flex-col justify-center px-2">
      <div className="text-4xl font-semibold tracking-tight">
        {part}
        {dashboard.greetingName ? `, ${dashboard.greetingName}` : ''}
      </div>
      <div className="text-muted mt-1">{formatDate(now, locale, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
    </div>
  );
}

function ClockWidget({ dashboard }: { dashboard: Dashboard }) {
  const clock = dashboard.clock;
  // Without seconds on screen, once a second is still needed to turn the minute on time.
  const now = useClockNow(1000);
  return <ClockFace settings={clock} now={now} testId="newtab-clock" />;
}

function SearchWidget() {
  const { t } = useT();
  const [text, setText] = useState('');
  const engine = useCore((s) => s.settings?.search.engine ?? 'google');
  return (
    <form
      className="h-full flex items-center gap-3 px-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) open(text.trim());
      }}
    >
      <Search size={20} className="text-muted" />
      <input
        className="flex-1 bg-transparent outline-none text-lg"
        placeholder={t('Search with {engine} or type an address', { engine: `${engine[0]?.toUpperCase()}${engine.slice(1)}` })}
        autoFocus={!isPhone}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={t('Search or address')}
      />
    </form>
  );
}

function QuickLinksWidget({ dashboard, save, editing }: { dashboard: Dashboard; save: (d: Dashboard) => void; editing: boolean }) {
  const { t } = useT();
  const [adding, setAdding] = useState<{ title: string; url: string } | null>(null);
  return (
    <div className="h-full flex flex-wrap content-start gap-3 overflow-auto p-1">
      {dashboard.quickLinks.map((l) => (
        <div key={l.id} className="relative group">
          <button
            className="w-20 h-20 rounded-[var(--ae-radius)] bg-ae-raised hover:bg-[var(--ae-accent-soft)] flex flex-col items-center justify-center gap-2 transition-colors"
            onClick={(e) => open(l.url, e.ctrlKey || e.metaKey)}
            title={l.url}
          >
            <Favicon url={faviconOf(l.url)} size={24} />
            <span className="text-[11px] truncate-1 max-w-[72px]">{l.title}</span>
          </button>
          {editing ? (
            <button
              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[var(--ae-danger)] text-white flex items-center justify-center"
              aria-label={t('Remove {name}', { name: l.title })}
              onClick={() => save({ ...dashboard, quickLinks: dashboard.quickLinks.filter((x) => x.id !== l.id) })}
            >
              <X size={11} />
            </button>
          ) : null}
        </div>
      ))}
      {adding ? (
        <form
          className="flex flex-col gap-1.5 w-56"
          onSubmit={(e) => {
            e.preventDefault();
            const url = normalizeInput(adding.url.trim());
            save({ ...dashboard, quickLinks: [...dashboard.quickLinks, { id: Math.random().toString(36).slice(2, 10), title: adding.title.trim() || displayUrl(url), url }] });
            setAdding(null);
          }}
        >
          <input className="ae-input !h-8" placeholder={t('Name')} value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} autoFocus />
          <input className="ae-input !h-8" placeholder="example.com" value={adding.url} onChange={(e) => setAdding({ ...adding, url: e.target.value })} />
          <div className="flex gap-1.5">
            <button className="ae-btn primary !h-7" type="submit" disabled={!adding.url.trim()}>
              {t('Add')}
            </button>
            <button className="ae-btn subtle !h-7" type="button" onClick={() => setAdding(null)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button className="w-20 h-20 rounded-[var(--ae-radius)] border border-dashed border-ae-border text-muted flex items-center justify-center hover:bg-ae-raised" aria-label={t('Add quick link')} onClick={() => setAdding({ title: '', url: '' })}>
          <Plus />
        </button>
      )}
    </div>
  );
}

function LinkList({ items, empty }: { items: { key: string; title: string; url: string }[]; empty: string }) {
  if (items.length === 0) return <div className="text-sm text-muted p-2">{empty}</div>;
  return (
    <div className="flex flex-col gap-0.5 overflow-auto h-full">
      {items.map((i) => (
        <button key={i.key} className="flex items-center gap-2.5 px-2 py-1.5 rounded-[var(--ae-radius-sm)] hover:bg-ae-raised text-left" onClick={(e) => open(i.url, e.ctrlKey || e.metaKey)} title={i.url}>
          <Favicon url={faviconOf(i.url)} />
          <span className="text-[13px] truncate-1 flex-1">{i.title || displayUrl(i.url)}</span>
        </button>
      ))}
    </div>
  );
}

function FavoritesWidget() {
  const { t } = useT();
  const [items, setItems] = useState<BookmarkNode[]>([]);
  useEffect(() => void call('bookmarks:list').then(setItems), []);
  return (
    <LinkList
      empty={t('Bookmarks on your bookmarks bar show up here.')}
      items={items.filter((b) => b.parentId === 'bar' && b.type === 'bookmark' && b.url).map((b) => ({ key: b.id, title: b.title, url: b.url as string }))}
    />
  );
}

function RecentWidget() {
  const { t } = useT();
  const [items, setItems] = useState<HistoryEntry[]>([]);
  useEffect(() => void call('history:recent', 12).then(setItems), []);
  return <LinkList empty={t('Pages you visit will show up here.')} items={items.map((h) => ({ key: String(h.id), title: h.title, url: h.url }))} />;
}

function NotesWidget({ dashboard, save }: { dashboard: Dashboard; save: (d: Dashboard) => void }) {
  const { t } = useT();
  const [text, setText] = useState(dashboard.notes);
  const latest = useRef(dashboard);
  latest.current = dashboard;
  useEffect(() => {
    if (text === latest.current.notes) return;
    const timer = setTimeout(() => save({ ...latest.current, notes: text }), 600);
    return () => clearTimeout(timer);
  }, [text, save]);
  return <textarea className="w-full h-full bg-transparent outline-none resize-none text-sm leading-relaxed" placeholder={t('Write something…')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Notes')} />;
}

function TodoWidget({ dashboard, save }: { dashboard: Dashboard; save: (d: Dashboard) => void }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const todos = dashboard.todos;
  return (
    <div className="h-full flex flex-col gap-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          save({ ...dashboard, todos: [...todos, { id: Math.random().toString(36).slice(2, 10), text: text.trim(), done: false }] });
          setText('');
        }}
      >
        <input className="ae-input !h-8" placeholder={t('Add a task')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('New task')} />
      </form>
      <div className="flex-1 overflow-auto flex flex-col gap-0.5">
        {todos.length === 0 ? <div className="text-sm text-muted">{t('Nothing to do.')}</div> : null}
        {todos.map((todo) => (
          <div key={todo.id} className="group flex items-center gap-2 px-1 py-1 rounded hover:bg-ae-raised">
            <input type="checkbox" checked={todo.done} onChange={() => save({ ...dashboard, todos: todos.map((x) => (x.id === todo.id ? { ...x, done: !x.done } : x)) })} aria-label={todo.text} />
            <span className={`flex-1 text-[13px] ${todo.done ? 'line-through text-muted' : ''}`}>{todo.text}</span>
            <button className="opacity-0 group-hover:opacity-100 text-muted" aria-label={t('Delete task')} onClick={() => save({ ...dashboard, todos: todos.filter((x) => x.id !== todo.id) })}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Weather at a place the user typed (never the computer's location), from Open-Meteo through
 * the main process. Refreshed every 15 minutes while the start page is open.
 */
function WeatherWidget({ dashboard, save }: { dashboard: Dashboard; save: (next: Dashboard) => void }) {
  const { t } = useT();
  const weather = dashboard.weather;
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<WeatherPlace[] | null>(null);
  const placeKey = weather.place ? `${weather.place.latitude},${weather.place.longitude},${weather.units}` : '';

  useEffect(() => {
    if (!placeKey) return;
    let live = true;
    const load = () =>
      void call('weather:get').then(
        (r) => {
          if (!live) return;
          setReport(r);
          setError(null);
        },
        (e: unknown) => live && setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e)),
      );
    load();
    const timer = setInterval(load, 15 * 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [placeKey]);

  const search = async () => {
    setError(null);
    try {
      setPlaces(await call('weather:search', query));
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e));
    }
  };
  const pick = (place: WeatherPlace) => {
    save({ ...dashboard, weather: { ...weather, place } });
    setChoosing(false);
    setPlaces(null);
    setQuery('');
  };

  if (!weather.place || choosing) {
    return (
      <div className="h-full flex flex-col gap-1.5 px-1 text-sm min-h-0">
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <input className="ae-input flex-1 !h-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('City for the weather')} aria-label={t('City for the weather')} maxLength={100} />
          <button className="ae-btn !h-8" type="submit" disabled={query.trim().length < 2}>
            {t('Find')}
          </button>
        </form>
        <div className="flex-1 min-h-0 overflow-auto">
          {places?.length === 0 ? <div className="text-xs text-muted">{t('No place found with this name.')}</div> : null}
          {places?.map((p) => (
            <button key={`${p.latitude},${p.longitude}`} className="ae-btn subtle !h-7 w-full !justify-start min-w-0" onClick={() => pick(p)} title={p.detail ? `${p.name}, ${p.detail}` : p.name}>
              <span className="truncate">{p.detail ? `${p.name}, ${p.detail}` : p.name}</span>
            </button>
          ))}
          {error ? <div className="text-xs text-[var(--ae-danger)]">{error}</div> : null}
          {!places ? <div className="text-[11px] text-muted">{t('Only the place you choose is sent to Open-Meteo, not your location.')}</div> : null}
        </div>
      </div>
    );
  }

  const unit = weather.units === 'fahrenheit' ? '°F' : '°C';
  const round = (n: number) => Math.round(n);
  return (
    <div className="h-full flex items-center gap-3 px-2 min-w-0" data-testid="weather">
      <div className="text-4xl font-semibold tabular-nums">{report ? `${round(report.temperature)}${unit}` : '…'}</div>
      <div className="flex-1 min-w-0 text-sm">
        <div className="truncate-1 font-medium">{weather.place.name}</div>
        {report ? (
          <>
            <div className="text-muted truncate-1">
              {t(weatherText(report.code))}
              {report.today ? ` · ${round(report.today.min)}…${round(report.today.max)}${unit}` : ''}
            </div>
            <div className="text-[11px] text-muted truncate-1">
              {report.apparent !== null ? t('Feels like {n}', { n: `${round(report.apparent)}${unit}` }) : ''}
              {report.windKmh !== null ? ` · ${t('Wind {n} km/h', { n: round(report.windKmh) })}` : ''}
            </div>
          </>
        ) : null}
        {error ? <div className="text-xs text-[var(--ae-danger)] truncate-1">{error}</div> : null}
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <button className="hover:underline" onClick={() => setChoosing(true)}>
            {t('Change place')}
          </button>
          <button className="hover:underline" onClick={() => save({ ...dashboard, weather: { ...weather, units: weather.units === 'celsius' ? 'fahrenheit' : 'celsius' } })}>
            {weather.units === 'celsius' ? '°F' : '°C'}
          </button>
          <span className="truncate-1">
            {t('Weather data by Open-Meteo.com')}
          </span>
        </div>
      </div>
    </div>
  );
}

function CalendarWidget() {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const [offset, setOffset] = useState(0);
  const view = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const startDay = (view.getDay() + 6) % 7; // Monday first
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells = [...Array<null>(startDay).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const isToday = (d: number) => offset === 0 && d === now.getDate();
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(new Date(2024, 0, 1 + i), locale, { weekday: 'narrow' }));
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Previous month')} onClick={() => setOffset(offset - 1)}>
          ‹
        </button>
        <button className="text-sm font-medium" onClick={() => setOffset(0)}>
          {formatDate(view, locale, { month: 'long', year: 'numeric' })}
        </button>
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Next month')} onClick={() => setOffset(offset + 1)}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[12px] flex-1 content-start">
        {weekdays.map((w, i) => (
          <div key={i} className="text-muted text-[11px] py-0.5">
            {w}
          </div>
        ))}
        {cells.map((d, i) => (
          <div key={i} className={`py-1 rounded-md tabular-nums ${d && isToday(d) ? 'bg-ae-accent text-[var(--ae-accent-text)] font-semibold' : ''}`}>
            {d ?? ''}
          </div>
        ))}
      </div>
    </div>
  );
}

function PomodoroWidget({ dashboard }: { dashboard: Dashboard }) {
  const { t } = useT();
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const total = (phase === 'focus' ? dashboard.pomodoro.focusMinutes : dashboard.pomodoro.breakMinutes) * 60;
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  // A new phase or a changed length starts the count again; Pause keeps the time left.
  useEffect(() => {
    setLeft(total);
  }, [total, phase]);
  useEffect(() => {
    if (!running) return;
    const end = Date.now() + left * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        setRunning(false);
        setPhase((p) => (p === 'focus' ? 'break' : 'focus'));
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  return (
    <div className="h-full flex items-center gap-4 px-2">
      <div className="relative w-20 h-20 flex-none">
        <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
          <circle cx="18" cy="18" r="16" fill="none" stroke="var(--ae-raised)" strokeWidth="3" />
          <circle cx="18" cy="18" r="16" fill="none" stroke="var(--ae-accent)" strokeWidth="3" strokeDasharray={`${(1 - left / total) * 100.5} 100.5`} strokeLinecap="round" />
        </svg>
      </div>
      <div className="flex-1">
        <div className="text-xs text-muted uppercase tracking-wide">{phase === 'focus' ? t('Focus') : t('Break')}</div>
        <div className="text-3xl font-semibold tabular-nums">
          {mm}:{ss}
        </div>
        <div className="flex gap-1.5 mt-1">
          <button className="ae-icon-btn !w-8 !h-8" aria-label={running ? t('Pause') : t('Start')} onClick={() => setRunning(!running)}>
            {running ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            className="ae-icon-btn !w-8 !h-8"
            aria-label={t('Reset')}
            onClick={() => {
              setRunning(false);
              setLeft(total);
            }}
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

function SystemWidget() {
  const { t } = useT();
  const [metrics, setMetrics] = useState<ProcessMetric[]>([]);
  const tabs = useCore((s) => s.snapshot?.tabs ?? []);
  const interval = useWidgetInterval(3000);
  useEffect(() => {
    const load = () => void call('perf:metrics').then(setMetrics);
    load();
    if (interval === null) return;
    const timer = setInterval(load, interval);
    return () => clearInterval(timer);
  }, [interval]);
  const mem = metrics.reduce((s, m) => s + m.memoryKb, 0) / 1024;
  const cpu = metrics.reduce((s, m) => s + m.cpu, 0);
  return (
    <div className="h-full grid grid-cols-3 items-center text-center">
      {[
        [t('Memory'), t('{size} MB', { size: Math.round(mem) })],
        [t('CPU'), `${cpu.toFixed(1)}%`],
        [t('Tabs'), `${tabs.length - tabs.filter((tab) => tab.sleeping).length}/${tabs.length}`],
      ].map(([l, v]) => (
        <div key={l}>
          <div className="text-xl font-semibold tabular-nums">{v}</div>
          <div className="text-xs text-muted">{l}</div>
        </div>
      ))}
    </div>
  );
}

/** Recently closed tabs (they come back with their history) and archived workspaces. */
function ContinueWidget() {
  const { t, tp } = useT();
  const [closed, setClosed] = useState<{ title: string; url: string }[]>([]);
  const [archived, setArchived] = useState<TabSet[]>([]);
  const tabCount = useCore((s) => s.snapshot?.tabs.length ?? 0);
  useEffect(() => {
    void call('tabs:recentlyClosed').then(setClosed);
    void call('spaces:list', '').then((sets) => setArchived(sets.filter((s) => s.archived).slice(0, 3)));
  }, [tabCount]);
  if (!closed.length && !archived.length) return <div className="text-sm text-muted">{t('Tabs you close and workspaces you archive show here, so you can pick up where you left off.')}</div>;
  return (
    <div className="h-full flex flex-col gap-1 overflow-y-auto text-sm" data-testid="continue-widget">
      {closed.slice(0, 6).map((c, i) => (
        <button key={`${c.url}-${i}`} className="flex items-center gap-2 text-left px-1.5 py-1 rounded hover:bg-[var(--ae-raised)]" title={c.url} onClick={() => void call('tab:reopenClosed', i)}>
          <Favicon url={faviconOf(c.url)} />
          <span className="truncate-1 flex-1">{c.title || displayUrl(c.url)}</span>
        </button>
      ))}
      {archived.map((s) => (
        <button key={s.id} className="flex items-center gap-2 text-left px-1.5 py-1 rounded hover:bg-[var(--ae-raised)]" onClick={() => void call('spaces:restore', s.id)}>
          <span style={{ color: s.color }}>
            <NamedIcon name={s.icon} size={14} />
          </span>
          <span className="truncate-1 flex-1">{s.name}</span>
          <span className="text-xs text-muted">{tp(s.tabs.length, '{n} tab', '{n} tabs')}</span>
        </button>
      ))}
    </div>
  );
}

function WorkspacesWidget() {
  const { tp, t } = useT();
  const snapshot = useCore((s) => s.snapshot);
  if (!snapshot) return null;
  return (
    <div className="h-full flex flex-col gap-1 overflow-y-auto text-sm">
      {[...snapshot.workspaces]
        .sort((a, b) => a.order - b.order)
        .map((w) => {
          const count = snapshot.tabs.filter((tab) => tab.workspaceId === w.id).length;
          const active = w.id === snapshot.activeWorkspaceId;
          return (
            <button
              key={w.id}
              className={`flex items-center gap-2 text-left px-1.5 py-1 rounded hover:bg-[var(--ae-raised)] ${active ? 'bg-[var(--ae-raised)]' : ''}`}
              aria-current={active ? 'true' : undefined}
              onClick={() => void call('workspace:activate', w.id)}
            >
              <span style={{ color: w.color }}>
                <NamedIcon name={w.icon} size={14} />
              </span>
              <span className="truncate-1 flex-1">{w.name}</span>
              <span className="text-xs text-muted">{tp(count, '{n} tab', '{n} tabs')}</span>
            </button>
          );
        })}
      <button className="text-left text-xs text-muted px-1.5 py-1 hover:underline" onClick={() => open('aether://settings/#workspaces')}>
        {t('Manage workspaces and saved sets')}
      </button>
    </div>
  );
}

/** The state Aether last saw for the active AI connection; "Check now" asks the server again. */
function AiWidget() {
  const tr = useT();
  const { t } = tr;
  const providers = useCore((s) => s.settings?.ai.providers ?? []);
  const activeId = useCore((s) => s.settings?.ai.activeProviderId ?? null);
  const provider = providers.find((p) => p.id === activeId) ?? providers[0] ?? null;
  const [status, setStatus] = useState<AiConnectionStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const providerId = provider?.id ?? null;
  useEffect(() => {
    if (!providerId) return;
    void call('ai:status', providerId).then(setStatus);
    return on('ai:status', (s) => s.providerId === providerId && setStatus(s));
  }, [providerId]);
  if (!provider) {
    return (
      <div className="text-sm text-muted">
        {t('No AI connection yet.')}{' '}
        <button className="underline" onClick={() => open('aether://settings/#ai')}>
          {t('Set one up')}
        </button>
      </div>
    );
  }
  const model = status?.state === 'online' ? status.models.find((m) => m.loaded) ?? status.models[0] : undefined;
  return (
    <div className="h-full flex flex-col justify-between text-sm" data-testid="ai-widget">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <StatusDot status={status} />
          <span className="font-medium truncate-1">{provider.name}</span>
        </div>
        <div className="text-xs text-muted truncate-1 mt-0.5">{statusText(status, checking, tr)}</div>
        {model ? <div className="text-xs truncate-1 mt-0.5">{modelLabel(model, tr)}</div> : null}
      </div>
      <div className="flex gap-1.5">
        <button className="ae-btn subtle !h-7 text-xs" onClick={() => open('aether://ai/')}>
          {t('Open AI chat')}
        </button>
        <button
          className="ae-btn subtle !h-7 text-xs"
          disabled={checking}
          onClick={() => {
            setChecking(true);
            void call('ai:check', provider.id)
              .then(setStatus)
              .catch(() => undefined)
              .finally(() => setChecking(false));
          }}
        >
          {checking ? t('Checking…') : t('Check now')}
        </button>
      </div>
    </div>
  );
}

function ProjectsWidget() {
  const { t } = useT();
  const projects = useCore((s) => s.settings?.developer.projects ?? []);
  if (!projects.length) return <div className="text-sm text-muted">{t('Add your local dev servers in Dev Studio, on the Local tab, and they show here.')}</div>;
  return (
    <div className="h-full flex flex-col gap-1 overflow-y-auto text-sm">
      {projects.map((p) => (
        <button key={p.id} className="flex flex-col text-left px-1.5 py-1 rounded hover:bg-[var(--ae-raised)]" onClick={() => open(p.url)}>
          <span className="truncate-1">{p.name}</span>
          <span className="text-xs text-muted truncate-1">{p.url}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- grid ---------- */

function WidgetBody({ type, dashboard, save, editing }: { type: WidgetType; dashboard: Dashboard; save: (d: Dashboard) => void; editing: boolean }) {
  switch (type) {
    case 'greeting':
      return <GreetingWidget dashboard={dashboard} />;
    case 'clock':
      return <ClockWidget dashboard={dashboard} />;
    case 'search':
      return <SearchWidget />;
    case 'quicklinks':
      return <QuickLinksWidget dashboard={dashboard} save={save} editing={editing} />;
    case 'favorites':
      return <FavoritesWidget />;
    case 'recent':
      return <RecentWidget />;
    case 'notes':
      return <NotesWidget dashboard={dashboard} save={save} />;
    case 'todo':
      return <TodoWidget dashboard={dashboard} save={save} />;
    case 'calendar':
      return <CalendarWidget />;
    case 'pomodoro':
      return <PomodoroWidget dashboard={dashboard} />;
    case 'weather':
      return <WeatherWidget dashboard={dashboard} save={save} />;
    case 'system':
      return <SystemWidget />;
    case 'continue':
      return <ContinueWidget />;
    case 'workspaces':
      return <WorkspacesWidget />;
    case 'ai':
      return <AiWidget />;
    case 'projects':
      return <ProjectsWidget />;
  }
}

interface DragState {
  id: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  origin: WidgetLayout;
}

function Grid({ dashboard, save, editing }: { dashboard: Dashboard; save: (d: Dashboard) => void; editing: boolean }) {
  const { t } = useT();
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [preview, setPreview] = useState<WidgetLayout[] | null>(null);
  const widgets = preview ?? dashboard.widgets;

  const cell = () => {
    const width = gridRef.current?.clientWidth ?? 1200;
    return { w: (width - GAP * 11) / 12 + GAP, h: ROW_HEIGHT + GAP };
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const c = cell();
    const dx = Math.round((e.clientX - drag.startX) / c.w);
    const dy = Math.round((e.clientY - drag.startY) / c.h);
    const changed: WidgetLayout =
      drag.mode === 'move' ? { ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy } : { ...drag.origin, w: drag.origin.w + dx, h: drag.origin.h + dy };
    setPreview(resolveLayout(dashboard.widgets.map((w) => (w.id === drag.id ? changed : w)), drag.id));
  };
  const pair = [...SMALL].every((type) => widgets.some((w) => w.type === type));
  const onUp = () => {
    if (drag && preview) save({ ...dashboard, widgets: preview });
    setDrag(null);
    setPreview(null);
  };

  return (
    <div
      ref={gridRef}
      className="grid grid-cols-12"
      style={{ gap: GAP, gridAutoRows: ROW_HEIGHT }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {widgets.map((w) => {
        const info = WIDGET_INFO[w.type];
        const title = t(info.title);
        const start = (mode: DragState['mode']) => (e: React.PointerEvent) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDrag({ id: w.id, mode, startX: e.clientX, startY: e.clientY, origin: w });
        };
        return (
          <section
            key={w.id}
            data-contour={w.type === 'search' ? 'newTab' : 'widget'}
            className={`glass liquid rim rounded-[calc(var(--ae-radius)+6px)] relative min-w-0 overflow-hidden ${drag?.id === w.id ? 'ring-2 ring-[var(--ae-accent)]' : ''}`}
            style={{ gridColumn: isPhone ? `span ${pair && SMALL.has(w.type) ? 6 : 12}` : `${w.x + 1} / span ${w.w}`, gridRow: isPhone ? `span ${w.h}` : `${w.y + 1} / span ${w.h}`, transition: drag ? 'none' : 'all 180ms ease' }}
            aria-label={title}
          >
            {editing ? (
              <div className="absolute top-0 inset-x-0 h-8 flex items-center gap-1.5 px-2 z-10 bg-[var(--ae-surface-solid)] cursor-grab touch-none" {...(isPhone ? {} : { onPointerDown: start('move'), onPointerMove: onMove, onPointerUp: onUp })}>
                {isPhone ? null : <GripVertical size={14} className="text-muted" />}
                <span className="text-xs flex-1">{title}</span>
                <button
                  className="text-muted hover:text-[var(--ae-danger)]"
                  aria-label={t('Remove {name}', { name: title })}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => save({ ...dashboard, widgets: dashboard.widgets.filter((x) => x.id !== w.id) })}
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}
            <div className={`h-full ${w.type === 'search' ? 'p-2' : 'p-4'} ${editing ? 'pt-10 pointer-events-none opacity-80' : ''}`}>
              <WidgetBody type={w.type} dashboard={dashboard} save={save} editing={editing} />
            </div>
            {editing && !isPhone ? (
              <div
                className="absolute bottom-0 right-0 w-5 h-5 cursor-se-resize z-10 touch-none"
                style={{ background: 'linear-gradient(135deg, transparent 50%, var(--ae-accent) 50%)', borderBottomRightRadius: 'inherit' }}
                onPointerDown={start('resize')}
                onPointerMove={onMove}
                onPointerUp={onUp}
                aria-label={t('Resize {name}', { name: title })}
              />
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

function CustomizePanel({ dashboard, save, onClose }: { dashboard: Dashboard; save: (d: Dashboard) => void; onClose: () => void }) {
  const { t } = useT();
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const present = new Set(dashboard.widgets.map((w) => w.type));
  if (!settings) return null;
  const bg = settings.appearance.background;
  const addWidget = (type: WidgetType) => {
    const [w, h] = WIDGET_INFO[type].size;
    const spot = findFreeSpot(dashboard.widgets, w, h);
    save({ ...dashboard, widgets: [...dashboard.widgets, { id: `${type}-${Math.random().toString(36).slice(2, 7)}`, type, w, h, ...spot }] });
  };
  return (
    <div className="fixed right-6 bottom-20 w-80 glass-solid rim rounded-[var(--ae-radius)] p-4 z-30 flex flex-col gap-4 text-sm">
      <div className="flex items-center">
        <span className="font-semibold flex-1">{t('Customize')}</span>
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Close')} onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={dashboard.minimal} onChange={(e) => save({ ...dashboard, minimal: e.target.checked })} /> {t('Minimal: only the search box, no widgets')}
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">{t('Your name for the greeting')}</span>
        <input className="ae-input !h-8" value={dashboard.greetingName} maxLength={60} onChange={(e) => save({ ...dashboard, greetingName: e.target.value })} />
      </label>
      <div>
        <div className="text-xs text-muted mb-1.5">{t('Add widget')}</div>
        <div className="grid grid-cols-2 gap-1.5">
          {WIDGET_TYPES.map((type) => {
            const Icon = WIDGET_INFO[type].icon;
            return (
              <button key={type} className="ae-btn subtle !justify-start !h-8 text-xs" onClick={() => addWidget(type)}>
                <Icon size={14} /> {t(WIDGET_INFO[type].title)}
                {present.has(type) ? <span className="ml-auto text-muted">✓</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      {present.has('clock') ? (
        <details>
          <summary className="text-xs text-muted cursor-default">{t('Clock')}</summary>
          <div className="mt-2">
            <ClockSettingsEditor value={dashboard.clock} onChange={(clock) => save({ ...dashboard, clock })} />
          </div>
        </details>
      ) : null}
      <div>
        <div className="text-xs text-muted mb-1.5">{t('Wallpaper')}</div>
        <div className="flex flex-wrap gap-1.5">
          {(['shader', 'gradient', 'solid'] as const).map((type) => (
            <button key={type} className={`ae-btn !h-7 text-xs ${bg.type === type ? 'primary' : 'subtle'}`} onClick={() => {
                const next = switchBackground(bg, type);
                if (next) void update({ appearance: { background: next } });
              }}>
              {type === 'shader' ? t('Liquid') : type === 'gradient' ? t('Gradient') : t('Solid')}
            </button>
          ))}
          <button
            className={`ae-btn !h-7 text-xs ${bg.type === 'image' || bg.type === 'video' ? 'primary' : 'subtle'}`}
            onClick={async () => {
              const next = switchBackground(bg, 'image', await call('media:pickWallpaper'));
              if (next) await update({ appearance: { background: next } });
            }}
          >
            <ImagePlus size={13} /> {t('Image or video…')}
          </button>
        </div>
        <label className="flex items-center gap-2 mt-2 text-xs text-muted">
          {t('Dim')}
          <input type="range" className="ae-range flex-1" min={0} max={0.9} step={0.05} value={bg.dim} onChange={(e) => void update({ appearance: { background: { dim: Number(e.target.value) } } })} />
        </label>
        <label className="flex items-center gap-2 mt-2 text-xs">
          <input type="checkbox" checked={dashboard.showWallpaper} onChange={(e) => save({ ...dashboard, showWallpaper: e.target.checked })} /> {t('Show wallpaper on new tabs')}
        </label>
      </div>
      <button
        className="ae-btn subtle text-xs"
        onClick={() => void call('settings:reset', 'dashboard')}
      >
        {t('Reset dashboard layout')}
      </button>
    </div>
  );
}

export default function NewTab() {
  const { t } = useT();
  const [dashboard, save] = useDashboard();
  const [editing, setEditing] = useState(false);
  const saveMemo = useMemo(() => save, [save]);
  if (!dashboard) return null;
  const [emptyBefore, emptyAfter] = t('Your dashboard is empty. Use {customize} to add widgets.').split('{customize}');
  return (
    <div className="min-h-screen px-[clamp(16px,5vw,72px)] py-10">
      <div className="max-w-[1280px] mx-auto">
        {dashboard.minimal && !editing ? (
          <div className="max-w-[720px] mx-auto pt-[22vh]" data-testid="newtab-minimal">
            <section data-contour="newTab" className="glass liquid rim rounded-[calc(var(--ae-radius)+6px)] p-2" aria-label={t('Search')}>
              <SearchWidget />
            </section>
          </div>
        ) : (
          <Grid dashboard={dashboard} save={saveMemo} editing={editing} />
        )}
        {dashboard.widgets.length === 0 && !dashboard.minimal ? (
          <div className="text-center text-muted py-24">
            {emptyBefore}
            <b>{t('Customize')}</b>
            {emptyAfter}
          </div>
        ) : null}
      </div>
      <div className="fixed right-6 bottom-6 flex gap-2 z-20">
        <button className={`ae-btn ${editing ? 'primary' : 'subtle glass'}`} onClick={() => setEditing(!editing)}>
          <Settings2 size={15} /> {editing ? t('Done') : t('Customize')}
        </button>
      </div>
      {editing ? <CustomizePanel dashboard={dashboard} save={saveMemo} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

