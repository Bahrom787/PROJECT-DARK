/**
 * The bar with the address and the buttons. Which buttons it has comes from Aether Studio
 * (toolbar buttons), the tabs and the menu are always there. Swipe the address sideways to go
 * to the next tab, up to see all tabs.
 */
import { ArrowLeft, ArrowRight, BookOpen, Bot, Columns2, Download, Globe, Home, LayoutGrid, Lock, LockOpen, Menu, Music, Plus, Puzzle, RotateCw, Search, ShieldAlert, Sparkles, Star, Wrench, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { ToolbarItem } from '@shared/settings';
import type { TabState } from '@shared/types';
import { displayUrl, hostOf } from '@shared/url';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { ShieldButton } from '../../../src/renderer/ui/components/ShieldButton';
import { useSnapshot, workspaceTabs } from '../../../src/renderer/ui/hooks';
import { useUi } from '../../../src/renderer/ui/store';
import { phone } from '../native';
import { usePhone } from '../state';

export function useBookmarked(tab: TabState | null): [boolean, () => void] {
  const [bookmarked, setBookmarked] = useState(false);
  const url = tab && !tab.url.startsWith('aether://') ? tab.url : '';
  useEffect(() => {
    setBookmarked(false);
    if (!url) return;
    let live = true;
    void call('bookmarks:findByUrl', url).then((b) => live && setBookmarked(Boolean(b)));
    return () => {
      live = false;
    };
  }, [url]);
  return [bookmarked, () => void (url && tab && call('bookmarks:toggle', url, tab.title).then(setBookmarked))];
}

function Security({ tab }: { tab: TabState }) {
  const { t } = useT();
  switch (tab.security) {
    case 'secure':
      return <Lock size={13} className="text-muted flex-none" aria-label={t('Secure connection')} />;
    case 'insecure':
      return (
        <span className="flex items-center gap-1 text-[12px] text-[var(--ae-warning)] flex-none">
          <LockOpen size={13} /> {t('Not secure')}
        </span>
      );
    case 'error':
      return <ShieldAlert size={14} className="text-[var(--ae-danger)] flex-none" aria-label={t('Connection problem')} />;
    case 'internal':
      return <Sparkles size={13} className="text-[var(--ae-accent)] flex-none" aria-label={t('Aether page')} />;
    default:
      return <Globe size={13} className="text-muted flex-none" />;
  }
}

/** What the address says at rest: the site, or the page of Aether. */
function Address({ tab }: { tab: TabState | null }) {
  const { t } = useT();
  const empty = !tab || tab.url.startsWith('aether://newtab') || tab.url === 'about:blank';
  if (empty)
    return (
      <span className="flex items-center gap-2 text-muted">
        <Search size={15} /> {t('Search or enter address')}
      </span>
    );
  const url = tab.url.startsWith('aether://error') && tab.error?.url ? tab.error.url : tab.url;
  return (
    <span className="flex items-center gap-1.5 min-w-0">
      <Security tab={tab} />
      <span className="truncate-1">{url.startsWith('aether://') ? tab.title : hostOf(url) || displayUrl(url)}</span>
    </span>
  );
}

function AddressPill({ tab }: { tab: TabState | null }) {
  const { t } = useT();
  const snapshot = useSnapshot();
  const start = useRef<{ x: number; y: number } | null>(null);
  const [shift, setShift] = useState(0);
  const moved = useRef(false);
  const tabs = workspaceTabs(snapshot);
  const index = tabs.findIndex((x) => x.id === tab?.id);
  const down = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    moved.current = false;
  };
  const move = (e: PointerEvent) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    if (Math.abs(dx) < 10 && !moved.current) return;
    moved.current = true;
    // No tab on that side: the address only gives a little.
    const end = (dx > 0 && index <= 0) || (dx < 0 && index >= tabs.length - 1);
    setShift(end ? dx / 5 : dx);
  };
  const up = (e: PointerEvent) => {
    const from = start.current;
    start.current = null;
    setShift(0);
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (dy < -40 && Math.abs(dy) > Math.abs(dx)) {
      moved.current = true;
      usePhone.getState().open('tabs');
    } else if (Math.abs(dx) > 70) {
      const next = tabs[index + (dx < 0 ? 1 : -1)];
      if (next) {
        phone.post('haptic');
        void call('tab:activate', next.id);
      }
    }
  };
  return (
    <div className="relative flex-1 min-w-0 h-11 rounded-full bg-ae-raised flex items-center overflow-hidden" data-contour="address" style={{ boxShadow: 'inset 0 0 0 1px var(--ae-border)' }}>
      {tab && /^https?:/.test(tab.url) ? <span className="pl-2 flex-none"><ShieldButton tab={tab} /></span> : <span className="w-11 flex-none" />}
      <button
        className="flex-1 min-w-0 h-full flex items-center justify-center text-[15px] touch-none"
        aria-label={t('Address and search bar')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => ((start.current = null), setShift(0))}
        onClick={() => !moved.current && usePhone.getState().open('address')}
        style={{ transform: shift ? `translateX(${shift}px)` : undefined, transition: shift ? 'none' : 'transform 0.18s' }}
      >
        <Address tab={tab} />
      </button>
      <button
        className="ae-icon-btn !w-11 !h-11 flex-none !rounded-full"
        aria-label={tab?.loading ? t('Stop') : t('Reload')}
        disabled={!tab}
        onClick={() => tab && void (tab.loading ? call('tab:stop', tab.id) : call('tab:reload', tab.id, false))}
      >
        {tab?.loading ? <X /> : <RotateCw />}
      </button>
      {tab?.loading ? <span className="phone-progress" aria-hidden /> : null}
    </div>
  );
}

export function TabsButton() {
  const { t, tp } = useT();
  const count = workspaceTabs(useSnapshot()).length;
  return (
    <button className="ae-icon-btn phone-button" aria-label={`${t('Tabs')}: ${tp(count, '{n} tab', '{n} tabs')}`} onClick={() => usePhone.getState().open('tabs')}>
      <span className="grid place-items-center w-[22px] h-[22px] rounded-[6px] text-[11px] font-semibold tabular-nums" style={{ boxShadow: 'inset 0 0 0 1.8px currentColor' }}>
        {count > 99 ? '∞' : count}
      </span>
    </button>
  );
}

export function BottomBar({ tab, compact, atTop }: { tab: TabState | null; compact: boolean; atTop: boolean }) {
  const settings = useCore((s) => s.settings);
  const snapshot = useSnapshot();
  const ui = useUi();
  const [bookmarked, toggleBookmark] = useBookmarked(tab);
  const { t } = useT();
  if (!settings) return null;
  const button = (key: string, label: string, icon: ReactNode, onClick: () => void, o: { disabled?: boolean; active?: boolean; badge?: number } = {}) => (
    <button key={key} className={`ae-icon-btn phone-button relative ${o.active ? 'active' : ''}`} aria-label={label} disabled={o.disabled} onClick={onClick}>
      {icon}
      {o.badge ? <span className="absolute top-1 right-1 min-w-4 h-4 px-0.5 rounded-full bg-[var(--ae-accent)] text-[10px] text-[var(--ae-accent-text)] grid place-items-center">{o.badge}</span> : null}
    </button>
  );
  const menu = button('menu', t('Menu'), <Menu />, () => usePhone.getState().open('menu'));
  const render = (item: ToolbarItem): ReactNode => {
    switch (item) {
      case 'back':
        return button('back', t('Back'), <ArrowLeft />, () => tab && void call('tab:back', tab.id), { disabled: !tab?.canGoBack });
      case 'forward':
        return button('forward', t('Forward'), <ArrowRight />, () => tab && void call('tab:forward', tab.id), { disabled: !tab?.canGoForward });
      case 'home':
        return button('home', t('Home'), <Home />, () => void call('command:run', 'nav.home'));
      case 'bookmark':
        return button('bookmark', bookmarked ? t('Remove bookmark') : t('Bookmark this page'), <Star fill={bookmarked ? 'currentColor' : 'none'} />, toggleBookmark, { active: bookmarked, disabled: !tab || tab.url.startsWith('aether://') });
      case 'reader': {
        const reading = Boolean(tab?.url.startsWith('aether://reader/?'));
        return button('reader', reading ? t('Leave reader mode') : t('Reader mode'), <BookOpen />, () => void call('command:run', 'reader.toggle'), { active: reading, disabled: !tab || (!reading && !/^https?:/.test(tab.url)) });
      }
      case 'media':
        return snapshot?.tabs.some((x) => x.mediaAt !== null && !x.sleeping) ? button('media', t('Media Center'), <Music />, () => ui.togglePanel('media'), { badge: snapshot.tabs.filter((x) => x.mediaPlaying || x.audible).length }) : null;
      case 'downloads':
        return button('downloads', t('Downloads'), <Download />, () => ui.togglePanel('downloads'), { badge: ui.downloads.filter((d) => d.status === 'progressing').length });
      case 'split':
        return button('split', t('Split view'), <Columns2 />, () => window.dispatchEvent(new CustomEvent('aether:split-toggle')), { active: Boolean(tab && snapshot?.splits.some((s) => s.tabIds.includes(tab.id))) });
      case 'ai':
        return button('ai', t('AI assistant'), <Bot />, () => ui.togglePanel('ai'));
      case 'hud':
        return button('hud', t('AI HUD over the page'), <Sparkles />, () => void call('hud:toggle', true), { active: ui.hudVisible });
      case 'devmode':
        return button('devmode', 'Dev Studio', <Wrench />, () => ui.togglePanel('devmode'));
      case 'extensions':
        return button('extensions', t('Extensions'), <Puzzle />, () => ui.set({ extensionsOpen: !ui.extensionsOpen }), { active: ui.extensionsOpen });
      case 'widgets':
        return button('widgets', t('Widgets'), <LayoutGrid />, () => ui.togglePanel('widgets'));
      default:
        return null;
    }
  };
  const chosen = settings.appearance.toolbarItems.map(render).filter(Boolean).slice(0, 4);
  return (
    <div className={`phone-bar ${atTop ? 'phone-bar-top' : ''}`} data-contour="toolbar">
      <div className="flex items-center gap-1 px-3 pt-2">
        {compact ? render('back') : null}
        <AddressPill tab={tab} />
        {compact ? (
          <>
            <TabsButton />
            {menu}
          </>
        ) : null}
      </div>
      {compact ? (
        <div className="h-2" />
      ) : (
        <nav className="flex items-center justify-between px-3 h-12" aria-label={t('Navigation')}>
          {chosen}
          {button('new', t('New tab'), <Plus />, () => void call('tab:create', {}))}
          <TabsButton />
          {menu}
        </nav>
      )}
    </div>
  );
}
