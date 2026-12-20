/**
 * AI Performance Center on aether://performance: live figures of recent requests, what this
 * computer reports about memory and the graphics card, the history of measurements kept on this
 * computer, and the AI Benchmark. Every number shown was measured; anything Aether cannot
 * measure (VRAM use, the AI server's own memory) says so instead of showing a guess.
 */
import { Check, Gauge, Play, Square, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { decimal, isPaidService, type AiRequestStats, type AiSystemInfo } from '@shared/ai';
import { BENCHMARK_CATEGORIES, BENCHMARK_TASKS, summarize, type BenchmarkCategory, type BenchmarkRun } from '@shared/ai-benchmark';
import { formatNumber } from '@shared/i18n/format';
import { call, on } from '@common/api';
import { AiMonitor } from '@common/chat/AiMonitor';
import { ProviderIcon } from '@common/chat/ProviderIcon';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { Section } from '@common/ui';
import { errorText } from '../Shell';
import { formatBytes } from './Downloads';

function average(values: (number | undefined)[]): number | undefined {
  const list = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : undefined;
}

export function AiPerformanceCenter() {
  const settings = useCore((s) => s.settings);
  const tr = useT();
  const { t, tp } = tr;
  const [system, setSystem] = useState<AiSystemInfo | null>(null);
  const [history, setHistory] = useState<AiRequestStats[]>([]);
  const [runs, setRuns] = useState<BenchmarkRun[]>([]);
  const [live, setLive] = useState<{ run: BenchmarkRun; done: number; total: number } | null>(null);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [categories, setCategories] = useState<BenchmarkCategory[]>(['algebra', 'geometry', 'logic', 'coding', 'reading']);
  const [error, setError] = useState<string | null>(null);
  const [openRun, setOpenRun] = useState<string | null>(null);

  const reload = () => {
    void call('ai:history').then(setHistory);
    void call('ai:benchmarkList').then(setRuns);
  };
  useEffect(() => {
    void call('ai:system').then(setSystem, () => setSystem(null));
    reload();
    const timer = setInterval(() => void call('ai:history').then(setHistory), 5000);
    const off = on('ai:benchmark', (event) => {
      setLive(event);
      if (event.run.finishedAt) reload();
    });
    return () => {
      clearInterval(timer);
      off();
    };
  }, []);

  const providers = settings?.ai.providers ?? [];
  // Local connections are chosen by default; paid services only when the user ticks them.
  const selected = chosen ?? providers.filter((p) => !isPaidService(p)).map((p) => p.id);
  const running = !!live && !live.run.finishedAt;

  const byModel = useMemo(() => {
    const groups = new Map<string, AiRequestStats[]>();
    for (const s of history.filter((h) => h.outcome === 'done')) groups.set(s.model || '—', [...(groups.get(s.model || '—') ?? []), s]);
    return [...groups.entries()]
      .map(([model, list]) => ({
        model,
        count: list.length,
        tps: average(list.map((s) => s.tokensPerSecond)),
        serverTps: average(list.map((s) => s.serverTokensPerSecond)),
        promptTps: average(list.map((s) => s.promptTokensPerSecond)),
        ttft: average(list.map((s) => s.ttftMs)),
        last: Math.max(...list.map((s) => s.startedAt)),
      }))
      .sort((a, b) => b.last - a.last)
      .slice(0, 12);
  }, [history]);

  if (!settings) return null;
  const n = (v: number | undefined, digits = 1) => (v === undefined ? '—' : formatNumber(Math.round(v * 10 ** digits) / 10 ** digits, tr.locale));
  const tps = (v: number | undefined) => (v === undefined ? '—' : t('{speed} tok/s', { speed: n(v) }));
  const secs = (ms: number | undefined) => (ms === undefined ? '—' : t('{seconds} s', { seconds: decimal(ms / 1000, tr.locale) }));
  const shownRun = live && (!openRun || openRun === live.run.id) ? live.run : runs.find((r) => r.id === openRun) ?? runs[runs.length - 1] ?? null;

  const start = async () => {
    setError(null);
    try {
      await call('ai:benchmarkRun', selected, categories);
      setOpenRun(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <>
      <Section title={t('AI performance')} description={t('Figures measured by Aether for requests in this session. “Prompt” and “generation” speeds are shown only when the server reports them itself (Magnitude, llama.cpp).')}>
        <AiMonitor status={null} />
      </Section>

      <Section title={t('This computer')} description={t('What the operating system and Chromium report. The AI server’s own memory and VRAM use are not available through its API, so they are not shown.')}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div>
            <div className="text-xs text-muted">{t('Memory (RAM)')}</div>
            <div className="tabular-nums">{system ? t('{free} free of {total}', { free: formatBytes(system.freeMemoryBytes, tr), total: formatBytes(system.totalMemoryBytes, tr) }) : '—'}</div>
          </div>
          <div className="col-span-2">
            <div className="text-xs text-muted">{t('Graphics card')}</div>
            <div className="truncate" title={system?.gpu ?? ''}>
              {system?.gpu ?? t('Not reported')}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">{t('VRAM in use')}</div>
            <div className="text-muted">{t('Not available')}</div>
          </div>
        </div>
      </Section>

      <Section
        title={t('Measurement history')}
        description={t('Averages per model over the requests saved on this computer (up to 500). Only figures and model names are kept, never what was asked or answered.')}
        actions={
          history.length ? (
            <button
              className="ae-btn subtle"
              onClick={() =>
                void call('ai:clearHistory').then(() => {
                  setHistory([]);
                })
              }
            >
              <Trash2 size={14} /> {t('Clear history')}
            </button>
          ) : null
        }
      >
        {byModel.length ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted text-left">
              <tr>
                <th className="font-normal py-1">{t('Model')}</th>
                <th className="font-normal text-right">{t('Requests')}</th>
                <th className="font-normal text-right">{t('First token')}</th>
                <th className="font-normal text-right">{t('Prompt (server)')}</th>
                <th className="font-normal text-right">{t('Generation (server)')}</th>
                <th className="font-normal text-right">{t('Measured by Aether')}</th>
              </tr>
            </thead>
            <tbody>
              {byModel.map((row) => (
                <tr key={row.model} className="border-t border-ae-border tabular-nums">
                  <td className="py-1.5 max-w-[260px] truncate" title={row.model}>
                    {row.model}
                  </td>
                  <td className="text-right">{row.count}</td>
                  <td className="text-right">{secs(row.ttft)}</td>
                  <td className="text-right">{tps(row.promptTps)}</td>
                  <td className="text-right">{tps(row.serverTps)}</td>
                  <td className="text-right">{tps(row.tps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-sm text-muted">{t('No measurements yet. Ask the assistant something, or run the benchmark below.')}</div>
        )}
      </Section>

      <Section
        title={t('AI Benchmark')}
        description={t('The same short tasks with the same settings (temperature 0, up to 1,024 tokens, no system prompt or sampling settings of the connection) for each connection, one request at a time. Every answer is checked against the known result, so speed is shown next to accuracy. Results stay on this computer.')}
      >
        {providers.length === 0 ? <div className="text-sm text-muted">{t('Add a connection in Settings → AI assistant first.')}</div> : null}
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Connections to test')}>
            {providers.map((p) => (
              <label key={p.id} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--ae-radius-sm)] bg-[var(--ae-raised)] ${running ? 'opacity-60' : ''}`}>
                <input
                  type="checkbox"
                  disabled={running}
                  checked={selected.includes(p.id)}
                  onChange={(e) => setChosen(e.target.checked ? [...selected, p.id].slice(0, 6) : selected.filter((id) => id !== p.id))}
                />
                <ProviderIcon kind={p.kind} size={18} />
                <span>{p.name}</span>
                <span className="text-xs text-muted truncate max-w-[180px]">{p.model || t('no model chosen')}</span>
                {isPaidService(p) ? <span className="text-[10.5px] text-[var(--ae-danger)]">{t('paid')}</span> : null}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Task categories')}>
            {BENCHMARK_CATEGORIES.map((c) => (
              <label key={c.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={running}
                  checked={categories.includes(c.id)}
                  onChange={(e) => setCategories(e.target.checked ? [...categories, c.id] : categories.filter((x) => x !== c.id))}
                />
                {t(c.name)} <span className="text-muted text-xs">({BENCHMARK_TASKS.filter((x) => x.category === c.id).length})</span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {running ? (
              <button className="ae-btn" onClick={() => void call('ai:benchmarkCancel')}>
                <Square size={14} /> {t('Stop')}
              </button>
            ) : (
              <button className="ae-btn primary" disabled={!selected.length || !categories.length} onClick={() => void start()}>
                <Play size={14} /> {t('Run benchmark')}
              </button>
            )}
            {running && live ? (
              <span className="text-muted tabular-nums" role="status">
                {t('{done} of {total} tasks', { done: live.done, total: live.total })}
              </span>
            ) : null}
            {selected.some((id) => providers.find((p) => p.id === id && isPaidService(p))) ? (
              <span className="text-xs text-[var(--ae-danger)]">{t('A paid service is ticked: its requests are billed to your key.')}</span>
            ) : null}
          </div>
          {error ? <div className="text-[var(--ae-danger)]">{error}</div> : null}
          {shownRun ? renderResults(shownRun) : null}
          {runs.length > 1 ? (
            <div className="flex flex-wrap gap-1.5 items-center text-xs">
              <span className="text-muted">{t('Earlier runs:')}</span>
              {[...runs].reverse().map((r) => (
                <span key={r.id} className="flex items-center gap-1">
                  <button className={`ae-btn subtle !h-6 text-[11px] ${shownRun?.id === r.id ? 'active' : ''}`} onClick={() => setOpenRun(r.id)}>
                    {new Date(r.startedAt).toLocaleString(tr.locale)}
                  </button>
                  <button className="ae-icon-btn !w-5 !h-5" aria-label={t('Delete this run')} onClick={() => void call('ai:benchmarkDelete', r.id).then(reload)}>
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </Section>
    </>
  );

  function renderResults(run: BenchmarkRun) {
    const summary = summarize(run);
    return (
      <div className="flex flex-col gap-2">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted text-left">
            <tr>
              <th className="font-normal py-1">{t('Connection and model')}</th>
              <th className="font-normal text-right">{t('Correct')}</th>
              <th className="font-normal text-right">{t('First token')}</th>
              <th className="font-normal text-right">{t('Prompt (server)')}</th>
              <th className="font-normal text-right">{t('Generation (server)')}</th>
              <th className="font-normal text-right">{t('Measured by Aether')}</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={`${s.providerId}|${s.model}`} className="border-t border-ae-border tabular-nums">
                <td className="py-1.5">
                  {s.providerName} <span className="text-muted text-xs">{s.model}</span>
                </td>
                <td className="text-right">{t('{correct} of {total}', { correct: s.correct, total: s.answered })}</td>
                <td className="text-right">{secs(s.ttftMs)}</td>
                <td className="text-right">{tps(s.promptTokensPerSecond)}</td>
                <td className="text-right">{tps(s.serverTokensPerSecond)}</td>
                <td className="text-right">{tps(s.tokensPerSecond)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="text-xs">
          <summary className="cursor-pointer text-muted">
            <Gauge size={12} className="inline mr-1" />
            {tp(run.results.length, 'Show {n} answer', 'Show {n} answers')}
            {run.cancelled ? ` · ${t('stopped before the end')}` : ''}
          </summary>
          <table className="w-full mt-1">
            <tbody>
              {run.results.map((r) => {
                const task = BENCHMARK_TASKS.find((x) => x.id === r.taskId);
                return (
                  <tr key={`${r.providerId}|${r.taskId}`} className="border-t border-ae-border align-top">
                    <td className="py-1 pr-2 w-5">{r.correct === null ? '–' : r.correct ? <Check size={13} className="text-[var(--ae-success,#3c9)]" aria-label={t('Correct')} /> : <X size={13} className="text-[var(--ae-danger)]" aria-label={t('Wrong')} />}</td>
                    <td className="pr-2 text-muted">{r.providerName}</td>
                    <td className="pr-2">{task ? t(BENCHMARK_CATEGORIES.find((c) => c.id === task.category)?.name ?? '') : r.taskId}</td>
                    <td className="pr-2 max-w-[260px]">
                      {r.skipped ? (
                        <span className="text-muted">{r.skipped === 'no-image-input' ? t('Skipped: the server says this model does not accept images.') : t('Skipped: the server does not say whether this model accepts images.')}</span>
                      ) : r.error ? (
                        <span className="text-[var(--ae-danger)]">{r.error}</span>
                      ) : (
                        <span className="select-text">{r.answer || '—'}</span>
                      )}
                    </td>
                    <td className="text-muted">{task ? t('expected: {answer}', { answer: task.expected }) : ''}</td>
                    <td className="text-right tabular-nums text-muted">{r.stats ? tps(r.stats.serverTokensPerSecond ?? r.stats.tokensPerSecond) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      </div>
    );
  }
}
