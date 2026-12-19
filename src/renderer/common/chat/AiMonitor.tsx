/**
 * AI Performance Monitor: figures Aether measured itself for recent requests (time to first
 * token, total time, tokens and speed as reported by the server) and the connection latency.
 * GPU and memory use of the AI server are not shown: Aether cannot measure them, and LM
 * Studio's API does not report them.
 */
import { useEffect, useState } from 'react';
import { decimal, type AiConnectionStatus, type AiMetrics, type AiRequestStats } from '@shared/ai';
import { msg, type Translator } from '@shared/i18n';
import { call } from '../api';
import { useT } from '../i18n';
import { formatNumber } from '@shared/i18n/format';

const sec = (ms: number | undefined, { t, locale }: Translator) => (ms === undefined ? '—' : t('{seconds} s', { seconds: decimal(ms / 1000, locale) }));

/** The server's own generation speed when it reports one, else Aether's measurement. */
const speedOf = (r: AiRequestStats) => r.serverTokensPerSecond ?? r.tokensPerSecond;

function average(values: number[]): number | undefined {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[var(--ae-radius-sm)] bg-[var(--ae-raised)] px-2.5 py-2 min-w-0" title={hint}>
      <div className="text-[10.5px] text-muted truncate">{label}</div>
      <div className="text-[15px] font-medium tabular-nums">{value}</div>
    </div>
  );
}

const outcomeText: Record<AiRequestStats['outcome'], string> = { done: msg('Done'), cancelled: msg('Stopped'), error: msg('Error') };

export function AiMonitor({ status }: { status: AiConnectionStatus | null }) {
  const tr = useT();
  const { t } = tr;
  const [metrics, setMetrics] = useState<AiMetrics | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void call('ai:metrics').then((m) => alive && setMetrics(m));
    load();
    const timer = setInterval(load, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  const recent = metrics?.recent ?? [];
  const done = recent.filter((r) => r.outcome === 'done');
  const speed = average(done.map((r) => r.tokensPerSecond).filter((v): v is number => v !== undefined));
  const ttft = average(done.map((r) => r.ttftMs).filter((v): v is number => v !== undefined));
  const errors = recent.filter((r) => r.outcome === 'error').length;
  const promptSpeed = average(done.map((r) => r.promptTokensPerSecond).filter((v): v is number => v !== undefined));
  // Share of the model's context the last answered request used, when the server says how long it is.
  const last = [...done].reverse().find((r) => r.promptTokens !== undefined);
  const model = last && status?.models.find((m) => m.id === last.model);
  const context = model ? (model.loadedContext ?? model.maxContext) : undefined;
  const contextUse = last?.promptTokens !== undefined && context ? Math.min(100, Math.round(((last.promptTokens + (last.completionTokens ?? 0)) / context) * 100)) : undefined;
  return (
    <section className="flex flex-col gap-2 p-3 text-[12px]" aria-label={t('AI performance')}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        <Figure label={t('Active requests')} value={String(metrics?.active ?? 0)} />
        <Figure label={t('Waiting')} value={String(metrics?.queued ?? 0)} />
        <Figure
          label={t('Server latency')}
          value={status?.latencyMs !== undefined ? t('{ms} ms', { ms: status.latencyMs }) : '—'}
          hint={t('Time the last connection check took.')}
        />
        <Figure label={t('Avg. first token')} value={sec(ttft, tr)} />
        <Figure
          label={t('Avg. speed')}
          value={speed !== undefined ? t('{speed} tok/s', { speed: decimal(speed, tr.locale) }) : '—'}
          hint={t('Completion tokens per second, from token counts the server reported.')}
        />
        <Figure
          label={t('Prompt speed (server)')}
          value={promptSpeed !== undefined ? t('{speed} tok/s', { speed: decimal(promptSpeed, tr.locale) }) : '—'}
          hint={t('How fast the server read the prompt, as it reports itself. Only some servers (Magnitude, llama.cpp) report it.')}
        />
        <Figure
          label={t('Context used')}
          value={contextUse !== undefined ? `${contextUse}%` : '—'}
          hint={t('Tokens of the last request (prompt and answer) as a share of the context the server reports for the model.')}
        />
        <Figure label={t('Errors (recent)')} value={String(errors)} />
      </div>
      {recent.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] tabular-nums">
            <thead className="text-muted text-left">
              <tr>
                <th className="font-normal py-1 pr-2">{t('Model')}</th>
                <th className="font-normal pr-2">{t('First token')}</th>
                <th className="font-normal pr-2">{t('Total')}</th>
                <th className="font-normal pr-2">{t('Tokens in/out')}</th>
                <th className="font-normal pr-2">{t('Speed')}</th>
                <th className="font-normal">{t('Result')}</th>
              </tr>
            </thead>
            <tbody>
              {[...recent].reverse().slice(0, 12).map((r) => (
                <tr key={r.requestId} className="border-t border-ae-border">
                  <td className="py-1 pr-2 truncate max-w-[160px]" title={r.model}>
                    {r.model || '—'}
                  </td>
                  <td className="pr-2">{sec(r.ttftMs, tr)}</td>
                  <td className="pr-2">{sec(r.totalMs, tr)}</td>
                  <td className="pr-2">
                    {r.promptTokens ?? '—'} / {r.completionTokens ?? '—'}
                  </td>
                  <td className="pr-2" title={r.serverTokensPerSecond !== undefined ? t('Generation speed reported by the server') : t('Measured by Aether')}>
                    {speedOf(r) !== undefined ? t('{speed} tok/s', { speed: tr.locale === 'en' ? (speedOf(r) as number) : formatNumber(speedOf(r) as number, tr.locale) }) : '—'}
                  </td>
                  <td className={r.outcome === 'error' ? 'text-[var(--ae-danger)]' : ''}>{r.outcome === 'error' && r.errorCode ? t('Error ({code})', { code: r.errorCode }) : t(outcomeText[r.outcome])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-muted">{t('No requests yet in this session.')}</div>
      )}
      <p className="text-[10.5px] text-muted">
        {t(
          'Measured by Aether for this session. Token counts come from the server; “—” means the server did not report them. GPU and memory use are not shown because Aether cannot measure them on the AI server.',
        )}
      </p>
    </section>
  );
}
