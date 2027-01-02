/**
 * Aether Shield's button in the address bar: how many requests were blocked on this page, and the
 * Shield settings of this site. A change takes effect for new requests; reloading applies it to
 * the whole page.
 */
import { RotateCw, Settings2, Shield, ShieldCheck, ShieldOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShieldStatus, ShieldTabInfo, TabState } from '@shared/types';
import { formatDate } from '@shared/i18n/format';
import { msg } from '@shared/i18n';
import { call, isPhone } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useOverlay } from '../hooks';
import { useUi } from '../store';

const TYPE_LABEL: Record<string, string> = {
  script: msg('script'),
  image: msg('image'),
  xhr: msg('data request'),
  subFrame: msg('embedded frame'),
  stylesheet: msg('style sheet'),
  media: msg('video or audio'),
  font: msg('font'),
  ping: msg('ping'),
  object: msg('plug-in'),
  webSocket: msg('live connection'),
  other: msg('other'),
};

export function ShieldButton({ tab }: { tab: TabState }) {
  const { t, tp, locale } = useT();
  const enabled = useCore((s) => s.settings?.shield.enabled ?? true);
  const count = useUi((s) => s.shieldCounts[tab.id] ?? 0);
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<ShieldTabInfo | null>(null);
  const [status, setStatus] = useState<ShieldStatus | null>(null);
  const [changed, setChanged] = useState(false);
  const [at, setAt] = useState<{ right: number; top: number } | null>(null);
  useOverlay(open);
  const root = useRef<HTMLDivElement | null>(null);
  const popover = useRef<HTMLDivElement | null>(null);
  // Closes on a press outside or Esc.
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!root.current?.contains(target) && !popover.current?.contains(target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    setChanged(false);
    void call('shield:tab', tab.id).then(setInfo, () => setInfo(null));
    void call('shield:status').then(setStatus, () => setStatus(null));
  }, [open, tab.id, count]);
  const off = !enabled || info?.siteMode === 'off';
  const Icon = !enabled ? ShieldOff : count > 0 ? ShieldCheck : Shield;
  const setSite = async (mode: 'default' | 'off' | 'trackers') => {
    if (!info?.host) return;
    await call('shield:setSite', info.host, mode);
    setInfo(await call('shield:tab', tab.id));
    setChanged(true);
  };
  return (
    // The address bar starts editing on a press; the shield keeps its own clicks.
    <div ref={root} className="relative flex items-center" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button
        className="relative flex items-center gap-1 text-[11px] text-muted px-1 h-6 rounded hover:bg-[var(--ae-raised)]"
        // WebKit blocks by itself on an iPhone and never says how much.
        aria-label={!enabled ? t('Aether Shield is off') : isPhone ? t('Aether Shield') : tp(count, 'Aether Shield: {n} request blocked', 'Aether Shield: {n} requests blocked')}
        title={t('Aether Shield')}
        aria-expanded={open}
        data-testid="shield-button"
        onClick={(e) => {
          // Fixed to the window, so no toolbar container can clip or scroll it.
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ right: Math.max(8, window.innerWidth - r.right), top: r.bottom + 8 });
          setOpen(!open);
        }}
      >
        <Icon size={14} style={{ color: off ? undefined : count > 0 ? 'var(--ae-accent)' : undefined }} />
        {enabled && count > 0 ? <span className="tabular-nums" data-testid="shield-count">{count}</span> : null}
      </button>
      {open && at
        ? createPortal(
        <div
          className="fixed w-80 glass-solid rim rounded-[var(--ae-radius)] p-3 z-50 text-sm flex flex-col gap-2"
          style={{ position: 'fixed', right: at.right, top: at.top }}
          data-contour="menu"
          data-testid="shield-popover"
          ref={popover}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            <Icon size={16} />
            <span className="font-semibold flex-1">{t('Aether Shield')}</span>
            <span className="text-xs text-muted">{!enabled ? t('Off') : info?.siteMode === 'off' ? t('Off on this site') : t('On')}</span>
          </div>
          {info?.host ? (
            <>
              <div className="text-xs text-muted">
                {t('On {site}: {ads} adverts and {trackers} trackers blocked on this page.', { site: info.host, ads: info.ads, trackers: info.trackers })}
              </div>
              <div className="flex flex-col gap-1" role="radiogroup" aria-label={t('Shield on this site')}>
                {(
                  [
                    ['default', t('Block adverts and trackers')],
                    ['trackers', t('Block trackers only')],
                    ['off', t('Allow everything on this site')],
                  ] as const
                ).map(([mode, label]) => (
                  <label key={mode} className="flex items-center gap-2 text-xs">
                    <input type="radio" name="shield-site" checked={(info.siteMode ?? 'default') === mode} onChange={() => void setSite(mode)} disabled={!enabled} /> {label}
                  </label>
                ))}
              </div>
              {changed ? (
                <button className="ae-btn !h-7 self-start" onClick={() => void call('tab:reload', tab.id, false).then(() => setOpen(false))}>
                  <RotateCw size={13} /> {t('Reload to apply')}
                </button>
              ) : null}
              {info.recent.length ? (
                <details className="text-xs">
                  <summary className="text-muted cursor-default">{t('What was blocked')}</summary>
                  <ul className="mt-1 max-h-40 overflow-y-auto flex flex-col gap-0.5" data-testid="shield-recent">
                    {info.recent.map((b, i) => (
                      <li key={i} className="truncate-1">
                        {b.category === 'ads' ? t('Advert') : t('Tracker')} · {t(TYPE_LABEL[b.type] ?? TYPE_LABEL['other']!)} {t('from {host}', { host: b.host })}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : null}
          <div className="text-[11px] text-muted">
            {status?.updatedAt ? t('Filters from {date} (EasyList and EasyPrivacy).', { date: formatDate(new Date(status.updatedAt), locale, { day: 'numeric', month: 'long', year: 'numeric' }) }) : null}{' '}
            {t('Some adverts can still show.')}
          </div>
          <button className="ae-btn subtle !h-7 self-start" onClick={() => void call('tab:create', { url: 'aether://settings/#shield' }).then(() => setOpen(false))}>
            <Settings2 size={13} /> {t('Shield settings')}
          </button>
        </div>,
            document.body,
          )
        : null}
    </div>
  );
}
