/** Connection status pieces shared by the assistant panel and Settings → AI assistant. */
import { Fragment, type ReactNode } from 'react';
import { translator, type Locale, type Translator } from '@shared/i18n';
import { isTailscaleHost, networkOfUrl } from '@shared/network';
import type { AiConnectionStatus } from '@shared/ai';
import type { AiProviderKind } from '@shared/settings';
import { useT } from './i18n';
import { formatDate, formatTime } from '@shared/i18n/format';

const COLORS: Record<AiConnectionStatus['state'], string> = {
  unknown: 'var(--ae-muted)',
  checking: 'var(--ae-muted)',
  online: 'var(--ae-success)',
  'no-models': 'var(--ae-warning)',
  offline: 'var(--ae-danger)',
  unauthorized: 'var(--ae-warning)',
  error: 'var(--ae-danger)',
};

/** The status in one line. Pass the interface translator (from useT()); English otherwise. */
export function statusText(status: AiConnectionStatus | null, checking: boolean, tr: Translator = translator('en')): string {
  const { t } = tr;
  if (checking && !status) return t('Checking the connection…');
  if (!status) return t('Not checked yet');
  const text = baseStatusText(status, tr);
  return status.state !== 'online' && status.lastOnlineAt ? `${text} · ${t('last connected {time}', { time: formatWhen(status.lastOnlineAt, Date.now(), tr.locale) })}` : text;
}

/** "14:05" today, otherwise "17 Dec, 14:05", in the interface language when given. */
export function formatWhen(at: number, now = Date.now(), locale?: Locale): string {
  const d = new Date(at);
  const time = locale ? formatTime(d, locale) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = locale ? formatDate(d, locale, { day: 'numeric', month: 'short' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  return new Date(now).toDateString() === d.toDateString() ? time : `${day}, ${time}`;
}

function baseStatusText(status: AiConnectionStatus, tr: Translator): string {
  const { t, tp } = tr;
  switch (status.state) {
    case 'online':
      return `${tp(status.models.length, 'Connected · {n} model', 'Connected · {n} models')}${status.latencyMs !== undefined ? ` · ${t('{ms} ms', { ms: status.latencyMs })}` : ''}`;
    case 'no-models':
      return t('Connected, but no models are available');
    case 'offline':
      return t('Not reachable');
    case 'unauthorized':
      return t('Needs an API token');
    case 'checking':
      return t('Checking the connection…');
    default:
      return t('Connection problem');
  }
}

/** Puts elements (bold text, commands) into a translated sentence at its {placeholders}. */
export function rich(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((piece, i) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={i}>{name && name in parts ? parts[name] : piece}</Fragment>;
  });
}

export function StatusDot({ status }: { status: AiConnectionStatus | null }) {
  return (
    <span
      aria-hidden
      className="inline-block w-2 h-2 rounded-full shrink-0"
      style={{ background: COLORS[status?.state ?? 'unknown'] }}
    />
  );
}

/** What to do when a local server is not answering. Shown only after a real failed check. */
export function StartServerSteps({ kind, baseUrl }: { kind: AiProviderKind; baseUrl: string }) {
  const { t } = useT();
  if (kind === 'lmstudio') {
    return (
      <ol className="list-decimal pl-4 flex flex-col gap-0.5">
        <li>{t('Open LM Studio on the computer at {host}.', { host: hostLabel(baseUrl) })}</li>
        <li>{rich(t('In the Developer tab, turn on {button} (or run {command}).'), { button: <b>Start server</b>, command: <code>lms server start</code> })}</li>
        <li>{rich(t('Load a model (or run {command}), or turn on just-in-time loading.'), { command: <code>lms load</code> })}</li>
        <li>{t('Make sure the port matches the address above (LM Studio uses 1234 by default).')}</li>
      </ol>
    );
  }
  if (kind === 'ollama') {
    return (
      <ol className="list-decimal pl-4 flex flex-col gap-0.5">
        <li>{rich(t('Start Ollama (or run {command}).'), { command: <code>ollama serve</code> })}</li>
        <li>{rich(t('Download a model with {command} if you have none.'), { command: <code>ollama pull</code> })}</li>
      </ol>
    );
  }
  return <p>{t('Start the server and check that the address and port are right.')}</p>;
}

function hostLabel(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

/** Where the server is, and whether Aether's traffic to it is encrypted. English unless a translator is given. */
export function networkLabel(baseUrl: string, tr: Pick<Translator, 't'> = translator('en')): { text: string; warn: boolean } {
  const { t } = tr;
  const network = networkOfUrl(baseUrl);
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { text: t('Invalid address'), warn: true };
  }
  const host = url.hostname;
  const http = url.protocol === 'http:';
  if (network === 'this-device') return { text: t('This computer'), warn: false };
  if (network === 'internet') return { text: t('Internet'), warn: false };
  if (isTailscaleHost(host)) return { text: http ? t('Private network (Tailscale, encrypted by Tailscale)') : t('Private network (Tailscale)'), warn: false };
  return http ? { text: t('Private network, not encrypted (use https or a VPN such as Tailscale)'), warn: true } : { text: t('Private network'), warn: false };
}

export function NetworkNote({ baseUrl }: { baseUrl: string }) {
  const tr = useT();
  const { text, warn } = networkLabel(baseUrl, tr);
  return <span className={warn ? 'text-[var(--ae-warning)]' : undefined}>{text}</span>;
}
