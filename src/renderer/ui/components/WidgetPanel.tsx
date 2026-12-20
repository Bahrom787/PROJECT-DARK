/**
 * Widget panel on the right of the window (toolbar button or Ctrl+Alt+W). Every figure is read
 * from Aether or the system; what cannot be measured (graphics memory) says so.
 */
import { ArrowDown, ArrowUp, Eye, EyeOff, Pause, Play, Plus, RotateCcw, Settings2, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { formatStopwatch, moveItem, PANEL_WIDGET_LABELS, PANEL_WIDGETS, type PanelItem, type PanelWidget } from '@shared/widget-panel';
import { weatherText, type WeatherReport } from '@shared/weather';
import { isLocalBaseUrl, type AiConnectionStatus, type AiRequestStats } from '@shared/ai';
import type { SystemLoad } from '@shared/types';
import { formatNumber } from '@shared/i18n/format';
import { call } from '@common/api';
import { ClockFace, useClockNow } from '@common/Clock';
import { ClockSettingsEditor } from '@common/ClockSettings';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { statusText } from '@common/ai-status';
import { useWidgetInterval } from '@common/widget-interval';

/** Timers keep running while the panel is closed (they live with the window, not the panel). */
interface Timers {
  pomodoro: { phase: 'focus' | 'break'; endsAt: number | null; leftMs: number | null };
  stopwatch: { startedAt: number | null; elapsedMs: number; laps: number[] };
  set: (patch: Partial<Omit<Timers, 'set'>>) => void;
}
export const useTimers = create<Timers>((set) => ({
  pomodoro: { phase: 'focus', endsAt: null, leftMs: null },
  stopwatch: { startedAt: null, elapsedMs: 0, laps: [] },
  set: (patch) => set(patch),
}));

function Card({ title, children, size, testId }: { title: string; children: ReactNode; size: PanelItem['size']; testId?: string }) {
  return (
    <section data-contour="widget" data-testid={testId} className={`glass rim rounded-[var(--ae-radius)] p-3 ${size === 'l' ? 'min-h-40' : size === 's' ? '' : 'min-h-24'}`} aria-label={title}>
      <div className="text-[11px] uppercase tracking-wide text-muted mb-1.5">{title}</div>
      {children}
    </section>
  );
}

function Calendar({ size }: { size: PanelItem['size'] }) {
  const { locale } = useT();
  const now = useClockNow(60_000);
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  // Week starts on Monday, as in Russian and Uzbek.
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));
  const cells = [...Array.from({ length: offset }, () => 0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const week = cells.slice(Math.floor((offset + now.getDate() - 1) / 7) * 7).slice(0, 7);
  const shown = size === 's' ? week : cells;
  return (
    <div>
      <div className="text-sm font-medium mb-1">{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(now)}</div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] tabular-nums">
        {names.map((n, i) => (
          <span key={`n${i}`} className="text-muted">
            {n}
          </span>
        ))}
        {shown.map((d, i) => (
          <span key={i} className={`h-6 grid place-items-center rounded ${d === now.getDate() ? 'bg-[var(--ae-accent)] text-[var(--ae-accent-text)] font-semibold' : ''}`}>
            {d || ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function Pomodoro() {
  const { t } = useT();
  const minutes = useCore((s) => s.settings?.dashboard.pomodoro ?? { focusMinutes: 25, breakMinutes: 5 });
  const state = useTimers((s) => s.pomodoro);
  const setTimers = useTimers((s) => s.set);
  const now = useClockNow(state.endsAt ? 250 : null);
  const total = (state.phase === 'focus' ? minutes.focusMinutes : minutes.breakMinutes) * 60_000;
  const left = state.endsAt ? Math.max(0, state.endsAt - now.getTime()) : (state.leftMs ?? total);
  useEffect(() => {
    if (state.endsAt && left === 0) setTimers({ pomodoro: { phase: state.phase === 'focus' ? 'break' : 'focus', endsAt: null, leftMs: null } });
  }, [left, state, setTimers]);
  const running = state.endsAt !== null;
  const secs = Math.ceil(left / 1000);
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <div className="text-[11px] text-muted">{state.phase === 'focus' ? t('Focus') : t('Break')}</div>
        <div className="text-2xl font-semibold tabular-nums" data-testid="panel-pomodoro-time">
          {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}
        </div>
      </div>
      <button
        className="ae-icon-btn"
        aria-label={running ? t('Pause') : t('Start')}
        onClick={() => setTimers({ pomodoro: running ? { ...state, endsAt: null, leftMs: left } : { ...state, endsAt: Date.now() + left, leftMs: null } })}
      >
        {running ? <Pause /> : <Play />}
      </button>
      <button className="ae-icon-btn" aria-label={t('Reset')} onClick={() => setTimers({ pomodoro: { phase: 'focus', endsAt: null, leftMs: null } })}>
        <RotateCcw />
      </button>
    </div>
  );
}

function Stopwatch() {
  const { t } = useT();
  const sw = useTimers((s) => s.stopwatch);
  const setTimers = useTimers((s) => s.set);
  const now = useClockNow(sw.startedAt ? 100 : null);
  const elapsed = sw.elapsedMs + (sw.startedAt ? now.getTime() - sw.startedAt : 0);
  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="text-2xl font-semibold tabular-nums flex-1" data-testid="panel-stopwatch-time">
          {formatStopwatch(elapsed)}
        </div>
        <button
          className="ae-icon-btn"
          aria-label={sw.startedAt ? t('Pause') : t('Start')}
          onClick={() => setTimers({ stopwatch: sw.startedAt ? { ...sw, startedAt: null, elapsedMs: elapsed } : { ...sw, startedAt: Date.now() } })}
        >
          {sw.startedAt ? <Pause /> : <Play />}
        </button>
        <button className="ae-icon-btn" aria-label={t('Lap')} disabled={!sw.startedAt} onClick={() => setTimers({ stopwatch: { ...sw, laps: [elapsed, ...sw.laps].slice(0, 10) } })}>
          <Timer />
        </button>
        <button className="ae-icon-btn" aria-label={t('Reset')} onClick={() => setTimers({ stopwatch: { startedAt: null, elapsedMs: 0, laps: [] } })}>
          <RotateCcw />
        </button>
      </div>
      {sw.laps.length ? (
        <ol className="text-xs text-muted tabular-nums mt-1">
          {sw.laps.map((lap, i) => (
            <li key={i}>
              {sw.laps.length - i}. {formatStopwatch(lap)}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function Note() {
  const { t } = useT();
  const stored = useCore((s) => s.settings?.widgetPanel.note ?? '');
  const update = useCore((s) => s.updateSettings);
  const [text, setText] = useState(stored);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setText(stored), [stored]);
  return (
    <textarea
      className="ae-input !h-24 w-full resize-none !py-2 text-sm"
      aria-label={t('Quick note')}
      maxLength={2000}
      value={text}
      placeholder={t('A note kept on this computer')}
      onChange={(e) => {
        const value = e.target.value;
        setText(value);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void update({ widgetPanel: { note: value } }), 400);
      }}
    />
  );
}

function Todo() {
  const { t } = useT();
  const todos = useCore((s) => s.settings?.dashboard.todos ?? []);
  const replace = (next: typeof todos) => {
    const dashboard = useCore.getState().settings?.dashboard;
    if (dashboard) void call('settings:replaceSection', 'dashboard', { ...dashboard, todos: next });
  };
  const [text, setText] = useState('');
  return (
    <div className="flex flex-col gap-1">
      {todos.slice(0, 12).map((item) => (
        <label key={item.id} className="flex items-center gap-2 text-sm group">
          <input type="checkbox" checked={item.done} onChange={() => replace(todos.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))} />
          <span className={`flex-1 truncate-1 ${item.done ? 'line-through text-muted' : ''}`}>{item.text}</span>
          <button className="opacity-0 group-hover:opacity-70" aria-label={t('Remove {name}', { name: item.text })} onClick={() => replace(todos.filter((x) => x.id !== item.id))}>
            <X size={12} />
          </button>
        </label>
      ))}
      <form
        className="flex gap-1 mt-1"
        onSubmit={(e) => {
          e.preventDefault();
          const value = text.trim();
          if (!value) return;
          replace([...todos, { id: Math.random().toString(36).slice(2), text: value.slice(0, 500), done: false }]);
          setText('');
        }}
      >
        <input className="ae-input !h-7 !text-xs flex-1" aria-label={t('New task')} placeholder={t('New task')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="ae-icon-btn !w-7 !h-7" type="submit" aria-label={t('Add')}>
          <Plus size={14} />
        </button>
      </form>
    </div>
  );
}

function Weather() {
  const tr = useT();
  const { t } = tr;
  const place = useCore((s) => s.settings?.dashboard.weather.place ?? null);
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [error, setError] = useState(false);
  const interval = useWidgetInterval(15 * 60_000);
  useEffect(() => {
    if (!place) return;
    const load = () => void call('weather:get').then((r) => (setReport(r), setError(false)), () => setError(true));
    load();
    if (interval === null) return;
    const timer = setInterval(load, interval);
    return () => clearInterval(timer);
  }, [place, interval]);
  if (!place) return <div className="text-xs text-muted">{t('Choose a place in the weather widget of the new tab page.')}</div>;
  if (error) return <div className="text-xs text-muted">{t('Weather is not available right now.')}</div>;
  if (!report) return <div className="text-xs text-muted">…</div>;
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-2xl font-semibold tabular-nums">{formatNumber(Math.round(report.temperature), tr.locale)}°</span>
      <span className="text-sm">{t(weatherText(report.code))}</span>
      <span className="text-xs text-muted truncate-1">{report.place}</span>
    </div>
  );
}

function useLoad(liveMs: number): { system: SystemLoad | null; aetherKb: number; aetherCpu: number } {
  const [state, setState] = useState<{ system: SystemLoad | null; aetherKb: number; aetherCpu: number }>({ system: null, aetherKb: 0, aetherCpu: 0 });
  const interval = useWidgetInterval(liveMs);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      const [system, metrics] = await Promise.all([call('perf:system'), call('perf:metrics')]);
      if (!stop) setState({ system, aetherKb: metrics.reduce((s, m) => s + m.memoryKb, 0), aetherCpu: metrics.reduce((s, m) => s + m.cpu, 0) });
    };
    void load().catch(() => undefined);
    if (interval === null) return () => void (stop = true);
    const timer = setInterval(() => void load().catch(() => undefined), interval);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [interval]);
  return state;
}

function Bar({ value }: { value: number }) {
  return (
    <div className="h-1.5 rounded-full bg-ae-raised overflow-hidden mt-1.5">
      <div className="h-full bg-[var(--ae-accent)]" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

function Cpu() {
  const tr = useT();
  const { t } = tr;
  const { system, aetherCpu } = useLoad(3000);
  const pct = system?.cpuPercent;
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{pct == null ? '…' : `${formatNumber(pct, tr.locale, { maximumFractionDigits: 0 })}%`}</span>
        <span className="text-xs text-muted">{t('whole computer')}</span>
      </div>
      {pct != null ? <Bar value={pct} /> : null}
      <div className="text-xs text-muted mt-1">{t('Aether: {percent}% of one core', { percent: formatNumber(aetherCpu, tr.locale, { maximumFractionDigits: 1 }) })}</div>
    </div>
  );
}

function Ram() {
  const tr = useT();
  const { t } = tr;
  const { system, aetherKb } = useLoad(3000);
  const gb = (kb: number) => formatNumber(kb / 1024 / 1024, tr.locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  if (!system || !system.totalKb) return <div className="text-xs text-muted">…</div>;
  const used = system.totalKb - system.freeKb;
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{t('{used} of {total} GB', { used: gb(used), total: gb(system.totalKb) })}</span>
      </div>
      <Bar value={(used / system.totalKb) * 100} />
      <div className="text-xs text-muted mt-1">{t('Aether {size} GB', { size: gb(aetherKb) })}</div>
    </div>
  );
}

function AiStatus() {
  const tr = useT();
  const provider = useCore((s) => s.settings?.ai.providers.find((p) => p.id === s.settings?.ai.activeProviderId) ?? null);
  const [status, setStatus] = useState<AiConnectionStatus | null>(null);
  const interval = useWidgetInterval(10_000);
  useEffect(() => {
    if (!provider) return;
    const load = () => void call('ai:status', provider.id).then(setStatus, () => setStatus(null));
    load();
    if (interval === null) return;
    const timer = setInterval(load, interval);
    return () => clearInterval(timer);
  }, [provider, interval]);
  if (!provider) return <div className="text-xs text-muted">{tr.t('No AI connection is set up.')}</div>;
  return (
    <div className="text-sm">
      <div className="font-medium truncate-1">{provider.name}</div>
      <div className="text-xs text-muted">{statusText(status, false, tr)}</div>
    </div>
  );
}

function AiSpeed() {
  const tr = useT();
  const { t } = tr;
  const providers = useCore((s) => s.settings?.ai.providers ?? []);
  const [last, setLast] = useState<AiRequestStats | null>(null);
  const interval = useWidgetInterval(5000);
  useEffect(() => {
    const local = new Set(providers.filter((p) => isLocalBaseUrl(p.baseUrl)).map((p) => p.id));
    const load = () =>
      void call('ai:metrics').then((m) => {
        const found = [...m.recent].reverse().find((r) => local.has(r.providerId) && (r.serverTokensPerSecond ?? r.tokensPerSecond));
        setLast(found ?? null);
      }, () => undefined);
    load();
    if (interval === null) return;
    const timer = setInterval(load, interval);
    return () => clearInterval(timer);
  }, [providers, interval]);
  if (!last) return <div className="text-xs text-muted">{t('No answer from a local model yet.')}</div>;
  const speed = last.serverTokensPerSecond ?? last.tokensPerSecond ?? 0;
  return (
    <div>
      <div className="text-2xl font-semibold tabular-nums">{t('{n} tokens/s', { n: formatNumber(speed, tr.locale, { maximumFractionDigits: 1 }) })}</div>
      <div className="text-xs text-muted truncate-1">{t('Last answer: {model}', { model: last.model })}</div>
    </div>
  );
}

function Body({ type, size }: { type: PanelWidget; size: PanelItem['size'] }) {
  const clock = useCore((s) => s.settings?.widgetPanel.clock);
  const now = useClockNow(1000);
  const { t } = useT();
  switch (type) {
    case 'clock':
      return clock ? <ClockFace settings={clock} now={now} compact={size === 's'} testId="panel-clock-face" /> : null;
    case 'calendar':
      return <Calendar size={size} />;
    case 'pomodoro':
      return <Pomodoro />;
    case 'stopwatch':
      return <Stopwatch />;
    case 'note':
      return <Note />;
    case 'todo':
      return <Todo />;
    case 'weather':
      return <Weather />;
    case 'cpu':
      return <Cpu />;
    case 'ram':
      return <Ram />;
    case 'vram':
      return <div className="text-xs text-muted">{t('Not shown: Chromium and Electron report no reliable figure for graphics memory, so Aether does not guess one.')}</div>;
    case 'ai':
      return <AiStatus />;
    case 'aiSpeed':
      return <AiSpeed />;
  }
}

export function WidgetPanel() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [configure, setConfigure] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  if (!settings) return null;
  const panel = settings.widgetPanel;
  const items = panel.items;
  const save = (next: PanelItem[]) => void call('settings:replaceSection', 'widgetPanel', { ...panel, items: next });
  const missing = PANEL_WIDGETS.filter((type) => !items.some((i) => i.type === type));
  return (
    <div className="h-full flex flex-col" data-testid="widget-panel">
      <div className="flex items-center gap-2 px-3 h-11 border-b border-ae-border shrink-0">
        <span className="font-semibold flex-1">{t('Widgets')}</span>
        <button className={`ae-btn !h-7 ${editing ? 'primary' : 'subtle'}`} onClick={() => setEditing(!editing)} data-testid="widget-panel-edit">
          <Settings2 size={14} /> {editing ? t('Done') : t('Edit')}
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2">
        {items.map((item, index) => {
          if (item.hidden && !editing) return null;
          const title = t(PANEL_WIDGET_LABELS[item.type]);
          return (
            <div
              key={item.id}
              data-widget={item.type}
              draggable={editing}
              onDragStart={() => setDragged(index)}
              onDragOver={(e) => editing && e.preventDefault()}
              onDrop={() => {
                if (dragged !== null) save(moveItem(items, dragged, index));
                setDragged(null);
              }}
              className={item.hidden ? 'opacity-50' : ''}
            >
              {editing ? (
                <div className="flex items-center gap-1 text-xs mb-1">
                  <span className="flex-1 truncate-1 font-medium">{title}</span>
                  <select
                    className="ae-input !h-6 !w-14 !text-[11px] !px-1"
                    aria-label={t('Size of {name}', { name: title })}
                    value={item.size}
                    onChange={(e) => save(items.map((x) => (x.id === item.id ? { ...x, size: e.target.value as PanelItem['size'] } : x)))}
                  >
                    <option value="s">S</option>
                    <option value="m">M</option>
                    <option value="l">L</option>
                  </select>
                  <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Move {name} up', { name: title })} disabled={index === 0} onClick={() => save(moveItem(items, index, index - 1))}>
                    <ArrowUp size={13} />
                  </button>
                  <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Move {name} down', { name: title })} disabled={index === items.length - 1} onClick={() => save(moveItem(items, index, index + 1))}>
                    <ArrowDown size={13} />
                  </button>
                  <button className="ae-icon-btn !w-6 !h-6" aria-label={item.hidden ? t('Show {name}', { name: title }) : t('Hide {name}', { name: title })} onClick={() => save(items.map((x) => (x.id === item.id ? { ...x, hidden: !x.hidden } : x)))}>
                    {item.hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  {item.type === 'clock' ? (
                    <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Set up {name}', { name: title })} onClick={() => setConfigure(configure === item.id ? null : item.id)}>
                      <Settings2 size={13} />
                    </button>
                  ) : null}
                  <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Remove {name}', { name: title })} onClick={() => save(items.filter((x) => x.id !== item.id))}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ) : null}
              {configure === item.id && editing ? (
                <div className="glass-solid rounded-[var(--ae-radius-sm)] p-2 mb-2">
                  <ClockSettingsEditor value={panel.clock} onChange={(clock) => void update({ widgetPanel: { clock } })} />
                </div>
              ) : null}
              <Card title={title} size={item.size} testId={`panel-${item.type}`}>
                <Body type={item.type} size={item.size} />
              </Card>
            </div>
          );
        })}
        {editing && missing.length ? (
          <div className="flex flex-wrap gap-1 pt-2">
            {missing.map((type) => (
              <button key={type} className="ae-btn subtle !h-7 !text-xs" onClick={() => save([...items, { id: `${type}-${Math.random().toString(36).slice(2, 6)}`, type, size: 'm', hidden: false }])}>
                <Plus size={12} /> {t(PANEL_WIDGET_LABELS[type])}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
