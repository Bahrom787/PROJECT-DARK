/** The menu: what can be done with this page, and the rest of Aether. */
import {
  AppWindow, Bookmark, BookOpen, Bot, Calculator, Camera, Code2, Columns2, Command, Download, FileDown, FileText, Gauge, History, Image, Info, LayoutGrid, Minus, Monitor, Music, Palette, Plus, Printer, Puzzle, ScanSearch, Search, Settings, Share, SlidersHorizontal, Sparkles, Star, Wrench, Maximize,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CommandId } from '@shared/commands';
import type { TabState } from '@shared/types';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useUi } from '../../../src/renderer/ui/store';
import { phone } from '../native';
import { usePhone } from '../state';
import { useBookmarked } from './BottomBar';
import { Sheet } from './Sheet';

const close = () => usePhone.getState().open(null);

export function MenuSheet({ tab }: { tab: TabState | null }) {
  const open = usePhone((s) => s.sheet === 'menu');
  const desktop = usePhone((s) => Boolean(tab && s.desktopSites[tab.id]));
  const [bookmarked, toggleBookmark] = useBookmarked(open ? tab : null);
  const { t } = useT();
  const web = Boolean(tab && /^https?:/.test(tab.url));
  const run = (id: CommandId) => () => {
    close();
    void call('command:run', id);
  };
  const then = (action: () => void) => () => {
    close();
    action();
  };
  const quick = (label: string, icon: ReactNode, onClick: () => void, o: { disabled?: boolean; active?: boolean } = {}) => (
    <button className={`phone-tile ${o.active ? 'active' : ''}`} disabled={o.disabled} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
  const row = (label: string, icon: ReactNode, onClick: () => void, disabled = false) => (
    <button className="phone-row" disabled={disabled} onClick={onClick}>
      <span className="text-muted flex-none">{icon}</span>
      <span className="flex-1 text-left truncate-1">{label}</span>
    </button>
  );
  const zoom = (action: 'in' | 'out' | 'reset') => tab && void call('tab:zoom', tab.id, action);
  const panel = (name: 'media' | 'widgets' | 'devmode' | 'ai') => then(() => useUi.getState().set({ sidePanel: name }));
  return (
    <Sheet open={open} onClose={close} label={t('Menu')} title={t('Menu')} tall>
      <div className="overflow-y-auto pb-safe">
        <div className="grid grid-cols-4 gap-2 px-4 pb-3">
          {quick(t('Share'), <Share />, then(() => tab && phone.post('share', { url: tab.url, title: tab.title })), { disabled: !web })}
          {quick(t('Bookmark'), <Star fill={bookmarked ? 'currentColor' : 'none'} />, toggleBookmark, { disabled: !web, active: bookmarked })}
          {quick(t('Reader'), <BookOpen />, run('reader.toggle'), { disabled: !web && !tab?.url.startsWith('aether://reader/?') })}
          {quick(t('Find'), <Search />, then(() => useUi.getState().set({ findOpen: true })), { disabled: !tab })}
        </div>
        <div className="flex items-center mx-4 mb-2 rounded-2xl bg-ae-raised h-12" role="group" aria-label={t('Zoom')}>
          <button className="ae-icon-btn flex-1 !h-12" aria-label={t('Zoom out')} disabled={!tab} onClick={() => zoom('out')}>
            <Minus />
          </button>
          <button className="ae-btn !h-12 tabular-nums" aria-label={t('Reset zoom')} disabled={!tab} onClick={() => zoom('reset')}>
            {Math.round((tab?.zoom ?? 1) * 100)}%
          </button>
          <button className="ae-icon-btn flex-1 !h-12" aria-label={t('Zoom in')} disabled={!tab} onClick={() => zoom('in')}>
            <Plus />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2 px-4 py-2">
          {quick(t('AI Assistant'), <Bot />, panel('ai'))}
          {quick(t('AI HUD'), <Sparkles />, run('ai.hud'))}
          {quick(t('Screenshot and AI'), <ScanSearch />, run('ai.screen'))}
          {quick(t('AI Chat'), <AppWindow />, run('ai.open'))}
          {quick(t('Bookmarks'), <Bookmark />, run('bookmarks.open'))}
          {quick(t('History'), <History />, run('history.open'))}
          {quick(t('Downloads'), <Download />, run('downloads.open'))}
          {quick(t('Extensions'), <Puzzle />, run('extensions.panel'))}
          {quick(t('Math Tutor'), <Calculator />, run('math.open'))}
          {quick(t('AI Studio'), <Code2 />, run('code.open'))}
          {quick(t('Media Center'), <Music />, panel('media'))}
          {quick(t('Widgets'), <LayoutGrid />, panel('widgets'))}
          {quick('Dev Studio', <Wrench />, panel('devmode'))}
          {quick(t('Performance'), <Gauge />, then(() => void call('tab:create', { url: 'aether://performance/' })))}
          {quick('Aether Studio', <Palette />, run('studio.open'))}
          {quick(t('Settings'), <Settings />, run('settings.open'))}
        </div>
        <hr className="phone-line" />
        {row(t('Split view'), <Columns2 size={18} />, then(() => window.dispatchEvent(new CustomEvent('aether:split-toggle'))))}
        {row(
          desktop ? t('Mobile version of the site') : t('Desktop version of the site'),
          <Monitor size={18} />,
          then(() => {
            if (!tab) return;
            usePhone.getState().set({ desktopSites: { ...usePhone.getState().desktopSites, [tab.id]: !desktop } });
            phone.post('desktopSite', { tabId: tab.id, on: !desktop });
          }),
          !web,
        )}
        {row(t('Take screenshot of page'), <Camera size={18} />, run('page.screenshot'), !tab)}
        {row(t('Screenshot of the whole page'), <Image size={18} />, then(() => tab && void call('tab:screenshot', tab.id, true)), !web)}
        {row(t('Save page as'), <FileDown size={18} />, run('page.save'), !web)}
        {row(t('Print page'), <Printer size={18} />, run('page.print'), !tab)}
        {row(t('View page source'), <FileText size={18} />, run('page.viewSource'), !web)}
        <hr className="phone-line" />
        {row(t('Browser mode'), <SlidersHorizontal size={18} />, then(() => void call('mode:menu', 0, 0)))}
        {row(t('Hide the interface'), <Maximize size={18} />, run('mode.immersive'))}
        {row(t('Command palette'), <Command size={18} />, run('palette.open'))}
        {row(t('About Aether'), <Info size={18} />, then(() => void call('tab:create', { url: 'aether://about/' })))}
      </div>
    </Sheet>
  );
}
