import { Gauge, Moon, RotateCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PerfOverview, ProcessMetric, TabState } from '@shared/types';
import type { ResolvedEffects } from '@shared/performance';
import { call } from '@common/api';
import { useEffects } from '@common/effects';
import { useCore } from '@common/store';
import { Field, Section, Select, Toggle } from '@common/ui';
import { PageHeader, errorText } from '../Shell';
import { formatBytes } from './Downloads';

const QUALITY_LABEL: Record<ResolvedEffects, string> = { high: 'High', medium: 'Medium', low: 'Low', off: 'Off' };

const MODE_HINT = {
  performance: 'Tabs never sleep and effects stay at High under Auto.',
  balanced: 'Unused tabs sleep after 30 minutes; effects are High, or Medium on battery, under Auto.',
  eco: 'Unused tabs sleep after 10 minutes, effects drop to Low under Auto, and no tab pictures are taken for the command palette.',
} as const;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="glass rim ae-card p-5">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-2xl font-semibold mt-1 tabular-nums">{value}</div>
      {note ? <div className="text-xs text-muted mt-1">{note}</div> : null}
    </div>
  );
}

/** Awake tabs with the CPU and memory of their page process, heaviest first. */
function demandingTabs(metrics: ProcessMetric[], tabs: TabState[]): { tab: TabState; cpu: number; memoryKb: number }[] {
  const byTab = new Map(metrics.filter((m) => m.tabId).map((m) => [m.tabId as string, m]));
  return tabs
    .filter((t) => !t.sleeping && byTab.has(t.id))
    .map((t) => ({ tab: t, cpu: byTab.get(t.id)?.cpu ?? 0, memoryKb: byTab.get(t.id)?.memoryKb ?? 0 }))
    .sort((a, b) => b.cpu - a.cpu || b.memoryKb - a.memoryKb)
    .slice(0, 5);
}

export default function Performance() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const snapshot = useCore((s) => s.snapshot);
  const effects = useEffects();
  const [overview, setOverview] = useState<PerfOverview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const load = () => void call('perf:overview').then(setOverview, (e: unknown) => setMessage(errorText(e)));
  useEffect(() => {
    load();
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, []);
  if (!settings) return null;
  const metrics = overview?.processes ?? [];
  const tabs = snapshot?.tabs ?? [];
  const totalMem = metrics.reduce((s, m) => s + m.memoryKb, 0) * 1024;
  const totalCpu = metrics.reduce((s, m) => s + m.cpu, 0);
  const sleeping = tabs.filter((t) => t.sleeping).length;
  const p = settings.performance;
  const title = (id: string) => tabs.find((t) => t.id === id)?.title || 'Untitled page';
  const act = async (fn: () => Promise<unknown>) => {
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(errorText(e));
    }
    load();
  };
  const heavy = demandingTabs(metrics, tabs);
  const problems = [
    ...(overview?.unresponsive ?? []).map((id) => ({ id, kind: 'unresponsive' as const })),
    ...(overview?.crashed ?? []).map((id) => ({ id, kind: 'crashed' as const })),
  ];

  return (
    <div className="max-w-5xl mx-auto px-8 py-10">
      <PageHeader title="Performance" icon={<Gauge size={26} />} subtitle="What Aether uses on this computer, as Electron reports it, refreshed every 2 seconds." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5" data-testid="perf-stats">
        <Stat label="Memory" value={formatBytes(totalMem)} note="All Aether processes" />
        <Stat label="CPU" value={`${totalCpu.toFixed(1)}%`} note="Sum over processes; 100% is one core" />
        <Stat label="Processes" value={String(metrics.length)} />
        <Stat label="Tabs" value={`${tabs.length - sleeping} awake`} note={`${sleeping} sleeping`} />
        <Stat label="Start-up" value={overview?.startupMs != null ? `${(overview.startupMs / 1000).toFixed(2)} s` : '…'} note="Launch until the window was ready" />
        <Stat label="Playing media" value={String(overview?.background.playing ?? 0)} note="Never put to sleep" />
        <Stat label="Downloads" value={String(overview?.background.downloads ?? 0)} note="Running or paused" />
        <Stat label="Need attention" value={String(problems.length)} note="Stuck or crashed pages" />
      </div>
      {message ? (
        <div className="mb-4 text-sm" role="status" data-testid="perf-message">
          {message}
        </div>
      ) : null}

      {problems.length ? (
        <Section title="Pages that need attention" description="A page that stopped responding can be closed without waiting for it. A crashed page can be loaded again.">
          {problems.map(({ id, kind }) => (
            <div key={id} className="flex items-center gap-3 py-2 border-b border-ae-border last:border-0" data-testid="perf-problem">
              <div className="flex-1 min-w-0 text-sm truncate-1">{title(id)}</div>
              <div className="text-xs text-muted">{kind === 'crashed' ? 'Crashed' : 'Not responding'}</div>
              {kind === 'crashed' ? (
                <button className="ae-btn" onClick={() => void act(() => call('perf:reloadCrashed', id))}>
                  <RotateCw size={14} /> Reload
                </button>
              ) : (
                <button className="ae-btn" onClick={() => void act(() => call('perf:closeUnresponsive', id))}>
                  <X size={14} /> Close page
                </button>
              )}
            </div>
          ))}
        </Section>
      ) : null}

      <Section title="Mode" description="Sleeping tabs free memory and keep their place and history. Tabs playing audio or video, downloading, or with DevTools open never sleep.">
        <Field label="Performance mode" hint={MODE_HINT[p.mode]}>
          <Select
            value={p.mode}
            label="Performance mode"
            options={[
              { value: 'performance', label: 'Performance' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'eco', label: 'Eco' },
            ]}
            onChange={(mode) => void update({ performance: { mode } })}
          />
        </Field>
        <Field label="Sleep tabs after" hint="Overrides the mode. Leave on Automatic to use the mode’s value.">
          <Select
            value={String(p.sleepAfterMinutes ?? 'auto')}
            options={[
              { value: 'auto', label: 'Automatic' },
              { value: '5', label: '5 minutes' },
              { value: '15', label: '15 minutes' },
              { value: '60', label: '1 hour' },
              { value: '240', label: '4 hours' },
              { value: '0', label: 'Never' },
            ]}
            onChange={(v) => void update({ performance: { sleepAfterMinutes: v === 'auto' ? null : Number(v) } })}
          />
        </Field>
        <Field
          label="Visual effects"
          hint={`In use: ${QUALITY_LABEL[effects.quality]}${effects.reason ? ` (${effects.reason})` : ''}. High: animated background and liquid glass. Medium: slower, lighter background. Low: still background, less blur. Off: no blur or glass.`}
        >
          <Select
            value={p.effectsQuality}
            label="Visual effects quality"
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'high', label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low', label: 'Low' },
              { value: 'off', label: 'Effects off' },
            ]}
            onChange={(effectsQuality) => void update({ performance: { effectsQuality, ...(effectsQuality === 'auto' ? { heavyEffects: true } : {}) } })}
          />
        </Field>
        <Field label="Pause background animation when Aether is not focused">
          <Toggle checked={p.pauseBackgroundAnimations} onChange={(v) => void update({ performance: { pauseBackgroundAnimations: v } })} />
        </Field>
        <Field label="Hardware acceleration" hint="Takes effect after restarting Aether.">
          <Toggle checked={p.hardwareAcceleration} onChange={(v) => void update({ performance: { hardwareAcceleration: v } })} />
        </Field>
      </Section>

      <Section title="Most demanding tabs" description="Awake tabs by CPU, then memory. A sleeping tab keeps its place in the tab bar and loads again when you open it.">
        <div className="flex justify-end mb-2">
          <button
            className="ae-btn"
            onClick={() =>
              void act(async () => {
                const ids = await call('perf:sleepInactive');
                setMessage(ids.length ? `${ids.length} tab${ids.length === 1 ? '' : 's'} put to sleep.` : 'No tab could sleep: the others are visible, playing, downloading or already asleep.');
              })
            }
          >
            <Moon size={14} /> Sleep inactive tabs now
          </button>
        </div>
        {heavy.length === 0 ? <div className="text-sm text-muted py-2">No awake tabs with their own process.</div> : null}
        {heavy.map(({ tab, cpu, memoryKb }) => (
          <div key={tab.id} className="flex items-center gap-3 py-2 border-b border-ae-border last:border-0" data-testid="perf-tab">
            <div className="flex-1 min-w-0 text-sm truncate-1">{tab.title || tab.url}</div>
            <div className="text-xs text-muted tabular-nums w-20 text-right">{formatBytes(memoryKb * 1024)}</div>
            <div className="text-xs text-muted tabular-nums w-14 text-right">{cpu.toFixed(1)}%</div>
            <button
              className="ae-icon-btn"
              aria-label={`Put ${tab.title || 'tab'} to sleep`}
              title="Put to sleep"
              onClick={() =>
                void act(async () => {
                  const ok = await call('perf:sleepTab', tab.id);
                  if (!ok) setMessage('That tab cannot sleep now: it is visible, playing, has DevTools open, or has unsaved changes.');
                })
              }
            >
              <Moon />
            </button>
          </div>
        ))}
      </Section>

      <Section title="Processes">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-2 font-medium">Name</th>
              <th className="font-medium">Type</th>
              <th className="font-medium text-right">Memory</th>
              <th className="font-medium text-right">CPU</th>
              <th className="font-medium text-right">PID</th>
            </tr>
          </thead>
          <tbody>
            {[...metrics]
              .sort((a, b) => b.memoryKb - a.memoryKb)
              .map((m) => (
                <tr key={m.pid} className="border-t border-ae-border">
                  <td className="py-2 pr-3 max-w-[320px] truncate-1">{m.title}</td>
                  <td className="text-muted">{m.tabId ? 'Tab' : m.type}</td>
                  <td className="text-right tabular-nums">{formatBytes(m.memoryKb * 1024)}</td>
                  <td className="text-right tabular-nums">{m.cpu.toFixed(1)}%</td>
                  <td className="text-right tabular-nums text-muted">{m.pid}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
