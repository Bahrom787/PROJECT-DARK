import { useEffect, useState } from 'react';
import { call, isPhone, on } from '@common/api';
import { LiquidLogo } from '@common/LiquidLogo';
import { Section } from '@common/ui';
import { useCore } from '@common/store';
import { resolveTheme } from '@common/theme';
import { useEffects } from '@common/effects';
import { animatedBackgrounds } from '@shared/performance';
import { useT } from '@common/i18n';
import type { Translator } from '@shared/i18n';

type Info = Awaited<ReturnType<typeof call<'app:info'>>>;
type Update = Awaited<ReturnType<typeof call<'update:status'>>>;

function updateText(u: Update, t: Translator['t']): string {
  switch (u.state) {
    case 'idle':
      return t('Aether only looks for updates when you ask it to.');
    case 'unsupported':
      return u.message ?? t('Updates are not available in this build.');
    case 'checking':
      return t('Checking…');
    case 'none':
      return t('You have the latest version.');
    case 'available':
      return t('Version {version} is available.', { version: u.version ?? '' });
    case 'downloading':
      return t('Downloading version {version}… {percent}%', { version: u.version ?? '', percent: u.percent ?? 0 });
    case 'ready':
      return t('Version {version} is ready. Aether restarts to install it.', { version: u.version ?? '' });
    case 'error':
      return t('The update check failed: {message}', { message: u.message ?? t('unknown error') });
  }
}

function Updates() {
  const { t } = useT();
  const [status, setStatus] = useState<Update>({ state: 'idle' });
  useEffect(() => {
    void call('update:status').then(setStatus);
    return on('update', setStatus);
  }, []);
  const busy = status.state === 'checking' || status.state === 'downloading';
  return (
    <Section title={t('Updates')}>
      <div className="flex items-center justify-between gap-4 py-2">
        <p className="text-sm text-muted" aria-live="polite">
          {updateText(status, t)}
        </p>
        {status.state === 'available' ? (
          <button className="ae-btn primary" onClick={() => void call('update:download')}>
            {t('Download')}
          </button>
        ) : status.state === 'ready' ? (
          <button className="ae-btn primary" onClick={() => void call('update:install')}>
            {t('Restart and install')}
          </button>
        ) : (
          <button className="ae-btn subtle" disabled={busy} onClick={() => void call('update:check').then(setStatus)}>
            {t('Check for updates')}
          </button>
        )}
      </div>
    </Section>
  );
}

export default function About() {
  const { t } = useT();
  const [info, setInfo] = useState<Info | null>(null);
  const settings = useCore((s) => s.settings);
  const systemDark = useCore((s) => s.systemDark);
  const effects = useEffects();
  useEffect(() => void call('app:info').then(setInfo), []);
  const accent = settings ? resolveTheme(settings, systemDark).colors.accent : '#7c9cff';
  return (
    <div className="max-w-3xl mx-auto px-8 py-12">
      <div className="flex items-center gap-5 mb-8">
        <LiquidLogo size={84} tint={accent} animate={animatedBackgrounds(effects.quality, effects.reducedMotion)} />
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Aether</h1>
          <p className="text-muted">{t('Version {version}', { version: info?.version ?? '…' })}</p>
        </div>
      </div>
      <Section title={t('Under the hood')}>
        <div className="grid grid-cols-2 gap-y-2 text-sm py-2">
          {isPhone ? null : (
            <>
          <span className="text-muted">Electron</span>
          <span className="select-text">{info?.electron}</span>
          <span className="text-muted">Chromium</span>
          <span className="select-text">{info?.chrome}</span>
          <span className="text-muted">Node.js</span>
          <span className="select-text">{info?.node}</span>
            </>
          )}
          <span className="text-muted">{t('Platform')}</span>
          <span className="select-text">
            {info?.platform} {info?.arch}
          </span>
          <span className="text-muted">{t('Profile folder')}</span>
          <span className="select-text break-all">{info?.userData}</span>
          {info?.portable ? (
            <>
              <span className="text-muted">{t('Edition')}</span>
              <span data-testid="about-portable">
                {info.portableProblem
                  ? t('Portable, but the folder next to the program cannot be written, so the profile is kept in the usual place for this Windows account.')
                  : t('Portable: the profile is kept in the "Aether Data" folder next to the program. Saved API keys are tied to this Windows account and are asked for again on another computer.')}
              </span>
            </>
          ) : null}
        </div>
      </Section>
      <Updates />
      <Section title={t('Good to know')}>
        <ul className="text-sm text-muted list-disc pl-5 space-y-1.5 py-2">
          <li>{t('Aether is built on Electron, which ships its own copy of Chromium. It updates when Aether updates.')}</li>
          <li>{t('Extensions are limited to what Electron supports. Many Chrome Web Store extensions will not work.')}</li>
          <li>{t('Web pages run in Chromium’s sandbox with context isolation; Aether does not turn these protections off.')}</li>
          <li>{t('The AI assistant only talks to the providers you configure, and only sees a page when you choose to share it.')}</li>
        </ul>
      </Section>
    </div>
  );
}
