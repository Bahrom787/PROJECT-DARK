/** Settings → Aether Shield: lists, the user's own rules, site settings and totals. */
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ShieldStatus } from '@shared/types';
import { formatDate, formatNumber } from '@shared/i18n/format';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { Field, Section, Toggle } from '@common/ui';
import { errorText } from '../Shell';

export function ShieldSettings() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const tr = useT();
  const { t } = tr;
  const [status, setStatus] = useState<ShieldStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rules, setRules] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reload = () => void call('shield:status').then(setStatus, (e: unknown) => setMessage(errorText(e)));
  useEffect(reload, []);
  if (!settings) return null;
  const shield = settings.shield;
  const date = (at: number) => formatDate(new Date(at), tr.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const run = async (fn: () => Promise<ShieldStatus | void>, done?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const next = await fn();
      if (next) setStatus(next);
      else reload();
      if (done) setMessage(done);
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const sites = Object.entries(shield.sites);
  return (
    <div data-testid="shield-settings">
      <Section
        title={t('Aether Shield')}
        description={t('Blocks requests to advertising and tracking servers listed by EasyList and EasyPrivacy. It never changes the page you open and does not turn off any of Chromium’s protections. Some adverts can still show: those served from a site’s own domain, inside videos, or by rules Aether does not apply.')}
      >
        <Field label={t('Block adverts and trackers')}>
          <Toggle checked={shield.enabled} onChange={(enabled) => void update({ shield: { enabled } })} label={t('Aether Shield')} />
        </Field>
        <Field label={t('Advertising servers (EasyList)')}>
          <Toggle checked={shield.ads} onChange={(ads) => void update({ shield: { ads } })} label={t('Advertising servers (EasyList)')} />
        </Field>
        <Field label={t('Tracking servers (EasyPrivacy)')}>
          <Toggle checked={shield.trackers} onChange={(trackers) => void update({ shield: { trackers } })} label={t('Tracking servers (EasyPrivacy)')} />
        </Field>
        {status ? (
          <div className="text-sm text-muted mt-2" data-testid="shield-status">
            {t('{rules} domain rules in use, from {date} ({source}).', {
              rules: formatNumber(status.rules, tr.locale),
              date: status.updatedAt ? date(status.updatedAt) : '—',
              source: status.source === 'bundled' ? t('lists that came with Aether') : t('downloaded on this computer'),
            })}{' '}
            {t('{n} rules of the lists are not applied because they are not for a whole domain.', { n: formatNumber(status.skipped, tr.locale) })}
          </div>
        ) : null}
        <div className="flex gap-2 mt-3 flex-wrap">
          <button className="ae-btn" disabled={busy} onClick={() => void run(() => call('shield:update'), t('The filter lists were updated.'))} data-testid="shield-update">
            <Download size={14} /> {busy ? t('Updating…') : t('Update the lists now')}
          </button>
          {status?.source === 'downloaded' ? (
            <button className="ae-btn subtle" disabled={busy} onClick={() => void run(() => call('shield:useBundled'))}>
              <RotateCcw size={14} /> {t('Use the lists that came with Aether')}
            </button>
          ) : null}
        </div>
        <div className="text-xs text-muted mt-1">{t('Updating downloads easylist.txt and easyprivacy.txt from easylist.to. Nothing else is sent.')}</div>
        {message ? (
          <div className="text-sm mt-2" role="status">
            {message}
          </div>
        ) : null}
      </Section>

      <Section title={t('Your own rules')} description={t('One per line: a domain to block (ads.example.com), or @@ and a domain to always allow (@@cdn.example.com). Subdomains are included.')}>
        <textarea
          className="ae-input !h-32 w-full font-mono !text-xs !py-2"
          aria-label={t('Your own rules')}
          spellCheck={false}
          value={rules ?? shield.customRules}
          onChange={(e) => {
            const value = e.target.value;
            setRules(value);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => void update({ shield: { customRules: value } }).then(reload), 500);
          }}
        />
        {status?.customInvalidLines.length ? (
          <div className="text-xs text-[var(--ae-warning)] mt-1">{t('Not understood, so not applied: lines {lines}.', { lines: status.customInvalidLines.join(', ') })}</div>
        ) : null}
      </Section>

      <Section title={t('Site settings')} description={t('Change them from the shield in the address bar while you are on a site.')}>
        {sites.length === 0 ? <div className="text-sm text-muted">{t('No site has its own setting.')}</div> : null}
        {sites.map(([host, mode]) => (
          <div key={host} className="flex items-center gap-3 py-1.5 border-b border-ae-border last:border-0 text-sm" data-testid="shield-site">
            <span className="flex-1 truncate-1">{host}</span>
            <span className="text-xs text-muted">{mode === 'off' ? t('Everything allowed') : t('Trackers only')}</span>
            <button className="ae-icon-btn" aria-label={t('Remove {site}', { site: host })} onClick={() => void call('shield:setSite', host, 'default')}>
              <Trash2 />
            </button>
          </div>
        ))}
      </Section>

      <Section title={t('Statistics')}>
        {status ? (
          <div className="text-sm" data-testid="shield-totals">
            {t('Since {date}: {ads} adverts and {trackers} trackers blocked.', {
              date: date(status.totals.since),
              ads: formatNumber(status.totals.ads, tr.locale),
              trackers: formatNumber(status.totals.trackers, tr.locale),
            })}
          </div>
        ) : null}
        <button className="ae-btn subtle mt-2" onClick={() => void run(() => call('shield:resetTotals'))}>
          <RotateCcw size={14} /> {t('Reset statistics')}
        </button>
        <div className="text-xs text-muted mt-3">{t('Filter data: EasyList and EasyPrivacy by The EasyList authors, used under CC BY-SA 3.0; only whole-domain rules are kept.')}</div>
      </Section>
    </div>
  );
}
