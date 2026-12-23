/**
 * Settings → AI Control Center (Aether 2.3): every connection with its state and where it runs,
 * the models each server lists with what they can do, which model does which task, Smart Model
 * Routing, and this computer's memory and graphics card.
 *
 * Servers on this computer and the private network are checked when the page opens. A server on
 * the internet is checked only when the user presses Check: nothing is sent to it unasked.
 */
import { Activity, Cpu, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AiConnectionStatus, AiDetectedServer, AiSystemInfo } from '@shared/ai';
import { networkOfUrl } from '@shared/network';
import type { Settings } from '@shared/settings';
import { call, on } from '@common/api';
import { StatusDot, networkLabel, statusText } from '@common/ai-status';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { Field, Section, Toggle } from '@common/ui';
import { errorText } from '../Shell';
import { ModeConnectionsSettings } from './AiOptions';
import { formatBytes } from './Downloads';

export default function AiControlCenter() {
  const settings = useCore((s) => s.settings) as Settings | null;
  const tr = useT();
  const { t, tp } = tr;
  const [statuses, setStatuses] = useState<Record<string, AiConnectionStatus | null>>({});
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const [detected, setDetected] = useState<AiDetectedServer[] | null>(null);
  const [system, setSystem] = useState<AiSystemInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const providers = settings?.ai.providers ?? [];
  const providerKey = providers.map((p) => `${p.id}|${p.baseUrl}`).join(',');

  const check = (id: string) => {
    setChecking((c) => ({ ...c, [id]: true }));
    void call('ai:check', id)
      .then((s) => setStatuses((all) => ({ ...all, [id]: s })), (e: unknown) => setError(errorText(e)))
      .finally(() => setChecking((c) => ({ ...c, [id]: false })));
  };

  useEffect(() => {
    let alive = true;
    const off = on('ai:status', (s) => alive && setStatuses((all) => (s.providerId in all ? { ...all, [s.providerId]: s } : all)));
    for (const p of providers) {
      void call('ai:status', p.id)
        .catch(() => null)
        .then((known) => {
          if (!alive) return;
          setStatuses((all) => ({ ...all, [p.id]: known }));
          // Only servers on this computer or the home network are checked without a press.
          if (!known && networkOfUrl(p.baseUrl) !== 'internet') check(p.id);
        });
    }
    void call('ai:system').then((s) => alive && setSystem(s), () => undefined);
    return () => {
      alive = false;
      off();
    };
  }, [providerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings) return null;
  const ai = settings.ai;
  const online = providers.filter((p) => statuses[p.id]?.state === 'online');

  return (
    <>
      <Section
        title={t('AI Control Center')}
        description={t('Your AI connections, their models and what each one is used for. Servers on this computer and your network are checked now; one on the internet only when you press Check.')}
        actions={
          <button className="ae-btn subtle" onClick={() => void call('ai:detectLocal').then(setDetected, (e: unknown) => setError(errorText(e)))}>
            <Search /> {t('Find local servers')}
          </button>
        }
      >
        {error ? <div className="text-sm text-[var(--ae-danger)] mb-2">{error}</div> : null}
        {detected ? (
          <p className="text-sm py-2" data-testid="aicc-detected">
            {detected.length === 0
              ? t('No Magnitude, LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.')
              : detected.map((d) => t('{name} at {address}', { name: d.name, address: d.baseUrl })).join(' · ')}
          </p>
        ) : null}
        {providers.length === 0 ? <p className="text-sm text-muted py-2">{t('No AI connection yet. Add one in Settings → AI assistant.')}</p> : null}
        <div className="flex flex-col gap-2 py-2" data-testid="aicc-connections">
          {providers.map((p) => {
            const status = statuses[p.id] ?? null;
            const where = networkLabel(p.baseUrl, tr);
            return (
              <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-[var(--ae-radius-sm)] bg-ae-raised text-sm" data-provider={p.id}>
                <StatusDot status={status} />
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {p.name} {ai.activeProviderId === p.id ? <span className="text-[11px] text-muted">· {t('active')}</span> : null}
                  </div>
                  <div className="text-xs text-muted truncate">
                    {p.baseUrl} · <span className={where.warn ? 'text-[var(--ae-warning)]' : ''}>{where.text}</span>
                  </div>
                  <div className="text-xs mt-0.5">{status ? statusText(status, !!checking[p.id], tr) : checking[p.id] ? t('Checking…') : t('Not checked yet')}</div>
                </div>
                {status?.state === 'online' ? <span className="text-xs text-muted">{tp(status.models.length, '{n} model', '{n} models')}</span> : null}
                <button className="ae-btn subtle" disabled={!!checking[p.id]} onClick={() => check(p.id)} aria-label={t('Check {name}', { name: p.name })}>
                  <RefreshCw /> {t('Check')}
                </button>
              </div>
            );
          })}
        </div>
      </Section>

      {online.length ? (
        <Section title={t('Models and what they can do')} description={t('As each server reports it. “Unknown” means the server does not say.')}>
          <div className="overflow-x-auto">
            <table className="ae-md-table text-xs w-full" data-testid="aicc-models">
              <thead>
                <tr>
                  <th>{t('Connection')}</th>
                  <th>{t('Model')}</th>
                  <th>{t('In memory')}</th>
                  <th>{t('Pictures')}</th>
                  <th>{t('Reasoning effort')}</th>
                  <th>{t('Context')}</th>
                </tr>
              </thead>
              <tbody>
                {online.flatMap((p) =>
                  (statuses[p.id]?.models ?? []).map((m) => (
                    <tr key={`${p.id}/${m.id}`}>
                      <td>{p.name}</td>
                      <td className="font-mono">{m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id}</td>
                      <td>{m.loaded === undefined ? t('Unknown') : m.loaded ? t('Yes') : t('No')}</td>
                      <td>{m.vision === undefined ? t('Unknown') : m.vision ? t('Yes') : t('No')}</td>
                      <td>{m.reasoningEfforts?.length ? m.reasoningEfforts.join(', ') : t('Not listed')}</td>
                      <td className="tabular-nums">{m.loadedContext ?? m.maxContext ?? '—'}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      <Section title={t('Smart Model Routing')}>
        <Field
          label={t('Send each message to the mode that fits it')}
          hint={t('While a chat is on its default mode, math goes to Math, code to Coding, “translate…” to a translation mode and pictures to Vision, with the model you chose for that mode below. A mode you pick yourself always wins, and routing never moves a message to a server on the internet that the chat was not using.')}
        >
          <Toggle checked={ai.smartRouting} onChange={(smartRouting) => void useCore.getState().updateSettings({ ai: { smartRouting } })} label={t('Smart Model Routing')} />
        </Field>
      </Section>
      <ModeConnectionsSettings />

      <Section title={t('This computer')}>
        <Field label={t('Memory')} hint={t('Free and total, as the system reports them.')}>
          <span className="text-sm tabular-nums" data-testid="aicc-ram">
            <Cpu size={14} className="inline mr-1" />
            {system ? t('{free} free of {total}', { free: formatBytes(system.freeMemoryBytes, tr), total: formatBytes(system.totalMemoryBytes, tr) }) : '…'}
          </span>
        </Field>
        <Field label={t('Graphics card')} hint={t('Its memory use (VRAM) is not shown: neither Chromium nor the model servers report it reliably.')}>
          <span className="text-sm">{system?.gpu ?? t('Unknown')}</span>
        </Field>
        <Field label={t('Speed test')} hint={t('Tokens per second, time to the first token, total time and correct answers, on your own models.')}>
          <a className="ae-btn subtle" href="aether://performance/">
            <Activity /> {t('Open the AI benchmark')}
          </a>
        </Field>
      </Section>
    </>
  );
}
