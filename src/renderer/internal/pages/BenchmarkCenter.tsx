/**
 * Benchmark Center on aether://performance: measures the browser itself on this computer and
 * keeps the runs here. Every figure comes from a run; a step that could not be measured shows a
 * dash and the reason, never an estimate.
 */
import { Copy, Play, Square, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BENCH_COMPARE_MODES, benchText, type BenchProgress, type BrowserBenchRun, type FrameStats } from '@shared/browser-benchmark';
import { formatNumber } from '@shared/i18n/format';
import { call, on } from '@common/api';
import { useT } from '@common/i18n';
import { Section } from '@common/ui';
import { errorText } from '../Shell';

export function BenchmarkCenter() {
  const tr = useT();
  const { t } = tr;
  const [runs, setRuns] = useState<BrowserBenchRun[]>([]);
  const [live, setLive] = useState<BenchProgress | null>(null);
  const [compareModes, setCompareModes] = useState(true);
  const [endurance, setEndurance] = useState(false);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reload = () => void call('bench:list').then(setRuns, () => undefined);
  useEffect(() => {
    reload();
    return on('bench:progress', (event) => {
      setLive(event);
      if (event.run.finishedAt) {
        setOpenRun(event.run.id);
        reload();
      }
    });
  }, []);

  const running = !!live && !live.run.finishedAt;
  const shown = (running ? live?.run : null) ?? runs.find((r) => r.id === openRun) ?? runs.at(-1) ?? null;
  const n = (value: number, digits = 0) => formatNumber(value, tr.locale, { maximumFractionDigits: digits });
  const ms = (value: number | null) => (value === null ? '—' : t('{ms} ms', { ms: n(value) }));
  const frames = (s: FrameStats | null) => (s ? t('{fps} fps · 95% of frames within {p95} ms · {long} long', { fps: n(s.fps, 1), p95: n(s.p95Ms, 1), long: s.longFrames }) : '—');

  const start = async () => {
    setMessage(null);
    try {
      await call('bench:run', { compareModes, endurance });
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const rows = (run: BrowserBenchRun): [string, string][] => [
    [t('Start-up'), ms(run.startupMs)],
    [t('Opening a tab'), ms(run.tabOpenMs)],
    [t('New tab first paint'), ms(run.newTabPaintMs)],
    ...run.memory.map((p): [string, string] => [t('Memory with {count} tabs', { count: p.tabs }), t('{total} MB in all, {perTab} MB more per tab', { total: n(p.totalMb), perTab: n(p.perTabMb, 1) })]),
    [t('Switching workspaces'), ms(run.workspaceSwitchMs)],
    [t('Animation smoothness'), frames(run.frames)],
    [t('Applying a theme'), ms(run.themeApplyMs)],
    ...(run.endurance
      ? [
          [
            t('Long-run stability'),
            t('{cycles} tabs opened and closed: memory {start} → {end} MB, tab open {first} → {last} ms', {
              cycles: run.endurance.cycles,
              start: n(run.endurance.memoryStartMb),
              end: n(run.endurance.memoryEndMb),
              first: n(run.endurance.firstOpenMs),
              last: n(run.endurance.lastOpenMs),
            }),
          ] as [string, string],
        ]
      : []),
  ];

  return (
    <Section
      title={t('Benchmark Center')}
      description={t('Measures Aether itself on this computer: it opens and closes tabs with the start page, switches workspaces and themes, and times the frames the window draws. Tabs flash and colours change while it runs; your settings are put back afterwards. Results stay on this computer.')}
    >
      <div className="flex flex-col gap-3 text-sm" data-testid="bench-center">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" disabled={running} checked={compareModes} onChange={(e) => setCompareModes(e.target.checked)} data-testid="bench-compare" />
            {t('Compare Standard, Gaming and Lite Mode')}
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" disabled={running} checked={endurance} onChange={(e) => setEndurance(e.target.checked)} data-testid="bench-endurance" />
            {t('Long-run stability (40 tabs opened and closed)')}
          </label>
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <button className="ae-btn" onClick={() => void call('bench:cancel')} data-testid="bench-stop">
              <Square size={14} /> {t('Stop')}
            </button>
          ) : (
            <button className="ae-btn primary" onClick={() => void start()} data-testid="bench-run">
              <Play size={14} /> {t('Run browser benchmark')}
            </button>
          )}
          {running && live ? (
            <span className="text-muted tabular-nums" role="status" data-testid="bench-progress">
              {t('Step {done} of {total}: {step}', { done: live.done + 1, total: live.total, step: t(live.step) })}
            </span>
          ) : null}
          {shown && !running ? (
            <button
              className="ae-btn subtle"
              onClick={() =>
                void navigator.clipboard.writeText(benchText(shown)).then(
                  () => setMessage(t('Copied to the clipboard')),
                  (e: unknown) => setMessage(errorText(e)),
                )
              }
            >
              <Copy size={14} /> {t('Copy results')}
            </button>
          ) : null}
        </div>
        {message ? <div role="status">{message}</div> : null}
        {shown ? (
          <div data-testid="bench-result">
            <div className="text-xs text-muted mb-2">
              {new Date(shown.startedAt).toLocaleString(tr.locale)} · {shown.machine.cpu || shown.machine.platform} · {t('{gb} GB memory', { gb: shown.machine.memoryGb })} ·{' '}
              {shown.machine.hardwareAcceleration ? t('Hardware acceleration on') : t('Hardware acceleration off')}
              {shown.cancelled ? ` · ${t('Stopped before the end')}` : ''}
            </div>
            <table className="w-full text-sm">
              <tbody>
                {rows(shown).map(([label, value]) => (
                  <tr key={label} className="border-t border-ae-border">
                    <td className="py-1.5 pr-3 text-muted w-56">{label}</td>
                    <td className="tabular-nums" data-testid="bench-value">
                      {value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.modes.length ? (
              <table className="w-full text-sm mt-3" data-testid="bench-modes">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-1.5 font-medium">{t('Mode')}</th>
                    <th className="font-medium text-right">{t('Opening a tab')}</th>
                    <th className="font-medium text-right">{t('First paint')}</th>
                    <th className="font-medium text-right">{t('Frames per second')}</th>
                    <th className="font-medium text-right">{t('Long frames')}</th>
                    <th className="font-medium text-right">{t('Per tab')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.modes.map((r) => (
                    <tr key={r.mode} className="border-t border-ae-border tabular-nums">
                      <td className="py-1.5">{t(BENCH_COMPARE_MODES.find((m) => m.id === r.mode)?.name ?? r.mode)}</td>
                      <td className="text-right">{ms(r.tabOpenMs)}</td>
                      <td className="text-right">{ms(r.newTabPaintMs)}</td>
                      <td className="text-right">{r.frames ? n(r.frames.fps, 1) : '—'}</td>
                      <td className="text-right">{r.frames ? r.frames.longFrames : '—'}</td>
                      <td className="text-right">{r.memory5PerTabMb === null ? '—' : t('{mb} MB', { mb: n(r.memory5PerTabMb, 1) })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {shown.notes.length ? (
              <ul className="text-xs text-muted mt-2 list-disc pl-5">
                {shown.notes.map((note) => (
                  <li key={note}>{t(note)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <div className="text-sm text-muted">{t('No runs yet.')}</div>
        )}
        {runs.length > 1 ? (
          <div className="flex flex-wrap gap-1.5 items-center text-xs">
            <span className="text-muted">{t('Earlier runs:')}</span>
            {[...runs].reverse().map((r) => (
              <span key={r.id} className="flex items-center gap-1">
                <button className={`ae-btn subtle !h-6 text-[11px] ${shown?.id === r.id ? 'active' : ''}`} onClick={() => setOpenRun(r.id)}>
                  {new Date(r.startedAt).toLocaleString(tr.locale)}
                </button>
                <button className="ae-icon-btn !w-5 !h-5" aria-label={t('Delete this run')} onClick={() => void call('bench:delete', r.id).then(reload)}>
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <p className="text-xs text-muted">{t('AI models are compared in the AI Benchmark below: every connection, for example Magnitude and LM Studio with the same model, gets the same tasks with the same settings, and its own sampling settings and system prompt are left out.')}</p>
      </div>
    </Section>
  );
}
