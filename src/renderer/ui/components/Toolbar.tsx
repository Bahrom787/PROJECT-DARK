/**
 * Navigation toolbar. Which buttons appear, and in what order, is set in Aether Studio.
 */
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Music,
  Puzzle,
  Bot,
  Columns2,
  Command,
  Download,
  Home,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  RotateCw,
  Star,
  Wrench,
  X,
  Sparkles,
  Gamepad2,
  Briefcase,
  GraduationCap,
  Code2,
  BatteryLow,
  LayoutGrid,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { ToolbarItem } from '@shared/settings';
import { BROWSER_MODE_INFO, type BrowserMode } from '@shared/browser-modes';
import { formatNumber } from '@shared/i18n/format';
import type { ExtensionInfo, TabState } from '@shared/types';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useSnapshot } from '../hooks';
import { useUi } from '../store';
import { Omnibox } from './Omnibox';

function useBookmarked(tab: TabState | null): [boolean, () => void] {
  const [bookmarked, setBookmarked] = useState(false);
  const url = tab?.url ?? '';
  useEffect(() => {
    if (!url || url.startsWith('aether://')) {
      setBookmarked(false);
      return;
    }
    let live = true;
    void call('bookmarks:findByUrl', url).then((b) => live && setBookmarked(Boolean(b)));
    return () => {
      live = false;
    };
  }, [url]);
  return [
    bookmarked,
    () => {
      if (!tab || url.startsWith('aether://')) return;
      void call('bookmarks:toggle', url, tab.title).then(setBookmarked);
    },
  ];
}

/** Toolbar buttons of extensions pinned on the Extensions page; each opens its popup in the panel. */
function usePinnedExtensions(): ExtensionInfo[] {
  const pinned = useCore((s) => s.settings?.extensions.pinned);
  const disabled = useCore((s) => s.settings?.extensions.disabled);
  const key = `${(pinned ?? []).join('\n')}|${(disabled ?? []).join('\n')}`;
  const [list, setList] = useState<ExtensionInfo[]>([]);
  useEffect(() => {
    if (!key || key === '|') {
      setList([]);
      return;
    }
    let live = true;
    void call('ext:list').then((all) => live && setList(all.filter((x) => x.pinned && x.enabled && x.id && x.popup)));
    return () => {
      live = false;
    };
  }, [key]);
  return list;
}

const MODE_ICON = { standard: Sparkles, gaming: Gamepad2, productivity: Briefcase, study: GraduationCap, coding: Code2, battery: BatteryLow } as const;

function ModeIcon({ mode }: { mode: BrowserMode }) {
  const Icon = MODE_ICON[mode];
  return <Icon />;
}

/**
 * Aether's own memory and processor use (all its processes), and the computer's free memory,
 * every 3 seconds while Gaming is on. These are the figures Electron and the system report.
 */
function GameHud() {
  const tr = useT();
  const { t } = tr;
  const [figures, setFigures] = useState<{ memKb: number; cpu: number; freeKb: number; totalKb: number } | null>(null);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      const [metrics, system] = await Promise.all([call('perf:metrics'), call('perf:system')]);
      if (stop) return;
      setFigures({ memKb: metrics.reduce((sum, m) => sum + m.memoryKb, 0), cpu: metrics.reduce((sum, m) => sum + m.cpu, 0), freeKb: system.freeKb, totalKb: system.totalKb });
    };
    void load().catch(() => undefined);
    const timer = setInterval(() => void load().catch(() => undefined), 3000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);
  if (!figures) return null;
  const gb = (kb: number) => formatNumber(kb / 1024 / 1024, tr.locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  return (
    <span
      className="no-drag text-[11px] tabular-nums px-2 h-6 rounded-full bg-ae-raised flex items-center gap-2 whitespace-nowrap"
      data-testid="game-hud"
      title={t('Memory and processor time used by all of Aether’s processes; free memory of the computer')}
    >
      <span>{t('Aether {size} GB', { size: gb(figures.memKb) })}</span>
      <span>{t('CPU {percent}%', { percent: formatNumber(figures.cpu, tr.locale, { maximumFractionDigits: 0 }) })}</span>
      {figures.totalKb > 0 ? <span className="text-muted">{t('{size} GB free', { size: gb(figures.freeKb) })}</span> : null}
    </span>
  );
}

export function Toolbar({ tab, compact }: { tab: TabState | null; compact: boolean }) {
  const settings = useCore((s) => s.settings);
  const snapshot = useSnapshot();
  const ui = useUi();
  const [bookmarked, toggleBookmark] = useBookmarked(tab);
  const pinnedExtensions = usePinnedExtensions();
  const { t } = useT();
  if (!settings) return null;
  const items = settings.appearance.toolbarItems;
  const activeDownloads = ui.downloads.filter((d) => d.status === 'progressing').length;
  const inSplit = Boolean(tab && snapshot?.splits.some((s) => s.tabIds.includes(tab.id)));

  const button = (key: string, label: string, icon: ReactNode, onClick: () => void, opts: { disabled?: boolean; active?: boolean; badge?: number } = {}) => (
    <button
      key={key}
      className={`ae-icon-btn no-drag relative ${opts.active ? 'active' : ''}`}
      aria-label={label}
      title={label}
      disabled={opts.disabled}
      onClick={onClick}
      style={compact ? { width: 26, height: 26 } : undefined}
    >
      {icon}
      {opts.badge ? <span className="absolute -top-0.5 -right-0.5 min-w-3.5 h-3.5 rounded-full bg-[var(--ae-accent)] text-[9px] text-[var(--ae-accent-text)] grid place-items-center">{opts.badge}</span> : null}
    </button>
  );

  const pinned = () =>
    pinnedExtensions.map((x) =>
      button(
        `ext-${x.id}`,
        x.name,
        x.icon ? <img src={x.icon} alt="" width={18} height={18} className="rounded-sm" /> : <Puzzle />,
        () => {
          ui.set({ extensionsOpen: true, paletteOpen: false });
          void call('ext:requestPage', x.id, 'popup');
        },
      ),
    );

  const render = (item: ToolbarItem) => {
    switch (item) {
      case 'back':
        return button('back', t('Back'), <ArrowLeft />, () => tab && void call('tab:back', tab.id), { disabled: !tab?.canGoBack });
      case 'forward':
        return button('forward', t('Forward'), <ArrowRight />, () => tab && void call('tab:forward', tab.id), { disabled: !tab?.canGoForward });
      case 'reload':
        return tab?.loading
          ? button('reload', t('Stop'), <X />, () => void call('tab:stop', tab.id))
          : button('reload', t('Reload'), <RotateCw />, () => tab && void call('tab:reload', tab.id, false), { disabled: !tab });
      case 'home':
        return button('home', t('Home'), <Home />, () => void call('tab:navigate', tab?.id ?? null, settings.startup.homepage || 'aether://newtab/'));
      case 'address':
        return settings.appearance.addressBarPosition === 'sidebar' ? null : <Omnibox key="address" tab={tab} compact={compact} />;
      case 'bookmark':
        return button('bookmark', bookmarked ? t('Remove bookmark') : t('Bookmark this page'), <Star fill={bookmarked ? 'currentColor' : 'none'} />, toggleBookmark, {
          active: bookmarked,
          disabled: !tab || tab.url.startsWith('aether://'),
        });
      case 'reader': {
        const inReader = Boolean(tab?.url.startsWith('aether://reader/?'));
        return button('reader', inReader ? t('Leave reader mode') : t('Reader mode'), <BookOpen />, () => void call('command:run', 'reader.toggle'), {
          active: inReader,
          disabled: !tab || (!inReader && !/^https?:/.test(tab.url)),
        });
      }
      case 'media': {
        const playing = snapshot?.tabs.filter((t) => t.mediaPlaying || t.audible).length ?? 0;
        const hasMedia = Boolean(snapshot?.tabs.some((t) => t.mediaAt !== null && !t.sleeping));
        if (!hasMedia && ui.sidePanel !== 'media') return null;
        return button('media', t('Media Center'), <Music />, () => ui.togglePanel('media'), { active: ui.sidePanel === 'media', badge: playing });
      }
      case 'downloads':
        return button('downloads', t('Downloads'), <Download />, () => ui.togglePanel('downloads'), { active: ui.sidePanel === 'downloads', badge: activeDownloads });
      case 'split':
        return button('split', inSplit ? t('Split view settings') : t('Split view'), <Columns2 />, () => window.dispatchEvent(new CustomEvent('aether:split-toggle')), { active: inSplit });
      case 'ai':
        return button('ai', t('AI assistant'), <Bot />, () => ui.togglePanel('ai'), { active: ui.sidePanel === 'ai' });
      case 'hud':
        return button('hud', t('AI HUD over the page'), <Sparkles />, () => void call('hud:toggle', true), { active: ui.hudVisible });
      case 'devmode':
        return button('devmode', 'Dev Studio', <Wrench />, () => ui.togglePanel('devmode'), { active: ui.sidePanel === 'devmode' });
      case 'extensions':
        return button('extensions', t('Extensions'), <Puzzle />, () => ui.set({ extensionsOpen: !ui.extensionsOpen, paletteOpen: false }), { active: ui.extensionsOpen });
      case 'mode':
        return button('mode', t('Interface mode'), <Maximize2 />, () => ui.set({ paletteOpen: true, paletteQuery: 'mode ' }));
      case 'widgets':
        return button('widgets', t('Widgets'), <LayoutGrid />, () => ui.togglePanel('widgets'), { active: ui.sidePanel === 'widgets' });
      case 'browsermode': {
        const mode = settings.browserModes.active;
        return (
          <span key="browsermode" className="flex items-center gap-1">
            {button(
              'browsermode',
              t('Browser mode: {mode}', { mode: t(BROWSER_MODE_INFO[mode].title) }),
              <ModeIcon mode={mode} />,
              () => {
                const rect = document.querySelector('[data-browsermode-anchor]')?.getBoundingClientRect();
                void call('mode:menu', rect ? rect.left : 0, rect ? rect.bottom + 4 : 48);
              },
              { active: mode !== 'standard' },
            )}
            <span data-browsermode-anchor />
            {mode === 'gaming' && settings.browserModes.gameHud ? <GameHud /> : null}
          </span>
        );
      }
      case 'palette':
        return button('palette', t('Command palette'), <Command />, () => ui.set({ paletteOpen: true, paletteQuery: '' }));
      case 'menu':
        return button('menu', t('Menu'), <MoreHorizontal />, () => {
          const el = document.activeElement as HTMLElement | null;
          el?.blur();
          const rect = document.querySelector('[data-menu-anchor]')?.getBoundingClientRect();
          void call('window:showAppMenu', rect ? rect.left : window.innerWidth - 220, rect ? rect.bottom + 4 : 48);
        });
    }
  };

  return (
    <div className="flex items-center gap-1 flex-1 min-w-0" data-menu-anchor-parent>
      {items.map((item) =>
        item === 'menu' ? (
          <span key="menu-wrap" className="flex items-center gap-1">
            {pinned()}
            <span data-menu-anchor>{render(item)}</span>
          </span>
        ) : (
          render(item)
        ),
      )}
      {pinnedExtensions.length > 0 && !items.includes('menu') ? pinned() : null}
      {/* In window fullscreen the window buttons are gone: this is the visible way out. */}
      {snapshot?.window.isFullScreen ? button('exit-fullscreen', t('Exit fullscreen'), <Minimize2 />, () => void call('command:run', 'fullscreen.exit')) : null}
    </div>
  );
}
