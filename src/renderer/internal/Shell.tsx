import { useEffect, type ReactNode } from 'react';
import type { InternalPage } from '@shared/url';
import { isPhone } from '@common/api';
import { startCoreSync, useCore, useOwnWorkspace } from '@common/store';
import { applyAppearance, resolveTheme } from '@common/theme';
import { LiquidBackground } from '@common/LiquidBackground';
import { useEffects } from '@common/effects';
import { LiquidFilterDefs } from '@common/LiquidLogo';
import { useDocumentLanguage, useT } from '@common/i18n';
import { msg } from '@shared/i18n';

const TITLES: Partial<Record<InternalPage, string>> = {
  newtab: msg('New Tab'),
  ai: msg('AI Chat'),
  settings: msg('Settings'),
  studio: msg('Aether Studio'),
  history: msg('History'),
  bookmarks: msg('Bookmarks'),
  downloads: msg('Downloads'),
  about: msg('About Aether'),
  performance: msg('Performance'),
  extensions: msg('Extensions'),
  reader: msg('Reader'),
  math: msg('Math Tutor'),
  code: msg('AI Studio'),
};

/** Pages that talk to the browser: they follow the live theme and settings. */
export function BridgeShell({ page, children }: { page: InternalPage; children: ReactNode }) {
  const settings = useCore((s) => s.settings);
  const systemDark = useCore((s) => s.systemDark);
  const snapshot = useCore((s) => s.snapshot);
  const { t } = useT();
  useDocumentLanguage();
  useEffect(() => {
    startCoreSync();
  }, []);
  useEffect(() => {
    const title = TITLES[page];
    document.title = title ? t(title) : 'Aether';
  }, [page, t]);
  // This page's own tab decides the workspace (a background tab or a split pane may belong to
  // another one than the workspace on screen).
  const workspaceTheme = useOwnWorkspace()?.themeId ?? null;
  const effects = useEffects();
  useEffect(() => {
    if (settings) applyAppearance(settings, systemDark, workspaceTheme, effects.quality);
  }, [settings, systemDark, workspaceTheme, effects.quality]);
  if (!settings) return <div className="h-full" style={{ background: 'var(--ae-base)' }} />;
  const { colors, scheme } = resolveTheme(settings, systemDark, workspaceTheme);
  const bg = settings.appearance.background;
  // Only the new tab page shows the wallpaper; other pages use a calm, still gradient.
  const showWallpaper = page === 'newtab' && settings.dashboard.showWallpaper;
  // On a small screen in daylight, small dark text needs a lighter ground than on a computer.
  const calm = isPhone && scheme === 'light' ? 0.05 : 0.35;
  return (
    <>
      <LiquidFilterDefs />
      <LiquidBackground
        type={showWallpaper ? bg.type : 'gradient'}
        value={bg.value}
        dim={showWallpaper ? bg.dim : calm}
        colors={{ base: colors.base, g1: colors.gradient[0], g2: colors.gradient[1], g3: colors.gradient[2] }}
        paused={settings.performance.pauseBackgroundAnimations && !(snapshot?.window.isFocused ?? true)}
        quality={effects.quality}
        reducedMotion={effects.reducedMotion}
        mediaUrl={(id) => `aether://media/${encodeURIComponent(id)}`}
      />
      <div className="relative min-h-full">{children}</div>
    </>
  );
}

/** Pages without the bridge use the system colour scheme and the default palette. */
export function PlainShell({ children }: { children: ReactNode }) {
  useDocumentLanguage();
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => (document.documentElement.dataset['scheme'] = media.matches ? 'dark' : 'light');
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);
  return <div className="min-h-full" style={{ background: 'radial-gradient(1000px 700px at 20% 10%, var(--ae-g1), transparent 60%), var(--ae-base)' }}>{children}</div>;
}

export function PageHeader({ title, icon, actions, subtitle }: { title: string; icon?: ReactNode; actions?: ReactNode; subtitle?: string }) {
  return (
    <header className="flex items-center gap-3 mb-6">
      {icon ? <span className="text-[var(--ae-accent)]">{icon}</span> : null}
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="text-sm text-muted mt-0.5">{subtitle}</p> : null}
      </div>
      {actions}
    </header>
  );
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e);
}
