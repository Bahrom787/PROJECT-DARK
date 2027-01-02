/**
 * The browser on a phone. Pages are native web views, placed by the app into the rectangles
 * that ContentArea measures, as on the desktop; here they lie under this page, which is clear
 * where a page shows, so sheets and bars can be drawn over a live page.
 */
import { useEffect, useMemo } from 'react';
import { chromeVisibility, type FullscreenPreset } from '@shared/fullscreen';
import { call, on } from '@common/api';
import { useEffects } from '@common/effects';
import { useDocumentLanguage, useT } from '@common/i18n';
import { LiquidFilterDefs } from '@common/LiquidLogo';
import { useCore } from '@common/store';
import { applyAppearance, resolveTheme } from '@common/theme';
import { AiPanel } from '../../src/renderer/ui/components/AiPanel';
import { BookmarksBar, FindBar, Notices, PermissionBar } from '../../src/renderer/ui/components/Bars';
import { CommandPalette } from '../../src/renderer/ui/components/CommandPalette';
import { ContentArea, SplitBar } from '../../src/renderer/ui/components/ContentArea';
import { DevPanel } from '../../src/renderer/ui/components/DevPanel';
import { DownloadsPanel } from '../../src/renderer/ui/components/DownloadsPanel';
import { ExtensionsAnchor } from '../../src/renderer/ui/components/ExtensionsAnchor';
import { MediaPanel } from '../../src/renderer/ui/components/MediaPanel';
import { TabOrganizer } from '../../src/renderer/ui/components/TabOrganizer';
import { WidgetPanel } from '../../src/renderer/ui/components/WidgetPanel';
import { toggleSplit } from '../../src/renderer/ui/split';
import { activeTabOf, splitOf, targetTabOf, useSnapshot } from '../../src/renderer/ui/hooks';
import { useUi, type SidePanel } from '../../src/renderer/ui/store';
import { AddressSheet } from './components/AddressSheet';
import { BottomBar } from './components/BottomBar';
import { CoreMenu } from './components/CoreMenu';
import { MenuSheet } from './components/MenuSheet';
import { Sheet } from './components/Sheet';
import { TabGrid } from './components/TabGrid';
import { phone } from './native';
import { usePhone } from './state';

/** Commands that Aether's logic hands to the interface. */
function useCommands(): void {
  useEffect(() => {
    // A phone is taller than wide, so the pages go one above the other.
    const split = () => void toggleSplit('vertical');
    window.addEventListener('aether:split-toggle', split);
    const offCommand = on('command', ({ id }) => {
      const ui = useUi.getState();
      const core = useCore.getState();
      const sheet = (sidePanel: SidePanel) => ui.set({ sidePanel: ui.sidePanel === sidePanel ? null : sidePanel });
      switch (id) {
        case 'address.focus':
          usePhone.getState().open('address');
          break;
        case 'find.open':
          ui.set({ findOpen: true });
          break;
        case 'find.next':
        case 'find.previous':
          if (!ui.findOpen) ui.set({ findOpen: true });
          else window.dispatchEvent(new CustomEvent('aether:find-next', { detail: id === 'find.next' }));
          break;
        case 'palette.open':
          ui.set({ paletteOpen: !ui.paletteOpen, paletteQuery: '' });
          break;
        case 'sidebar.toggle':
          usePhone.getState().open(usePhone.getState().sheet === 'tabs' ? null : 'tabs');
          break;
        case 'ai.toggle':
          sheet('ai');
          break;
        case 'devmode.toggle':
          sheet('devmode');
          break;
        case 'media.panel':
          sheet('media');
          break;
        case 'widgets.panel':
          sheet('widgets');
          break;
        case 'tabs.organize':
          ui.set({ organizerOpen: true, paletteOpen: false });
          break;
        case 'split.toggle':
          split();
          break;
        case 'extensions.panel':
          // With no extension yet, the page for adding one is what the user needs.
          if (core.settings?.extensions.paths.length) ui.set({ extensionsOpen: !ui.extensionsOpen });
          else void call('tab:create', { url: 'aether://extensions/' });
          break;
        case 'fullscreen.exit':
          ui.set({ paletteOpen: false, maximizedPane: null });
          break;
      }
    });
    const offPhone = phone.on((message) => {
      if (message.type === 'menu') usePhone.getState().set({ menu: message.items });
      else if (message.type === 'devtools') useUi.getState().set({ sidePanel: 'devmode' });
      else if (message.type === 'address') usePhone.getState().open('address');
      else if (message.type === 'touched' && useUi.getState().revealed) void call('ui:reveal', false);
    });
    return () => {
      window.removeEventListener('aether:split-toggle', split);
      offCommand();
      offPhone();
    };
  }, []);
}

/** Notices and buttons drawn over a page: touches on them are for this page, not for the one below. */
function useOverPage(): void {
  useEffect(() => {
    let sent = '[]';
    let waiting = 0;
    const measure = () => {
      waiting = 0;
      const rects = [...document.querySelectorAll('.phone-page [aria-live] > *, .phone-leave')].map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      const text = JSON.stringify(rects);
      if (text === sent) return;
      sent = text;
      phone.post('over', { rects });
    };
    // After the notice has moved into its place.
    const soon = () => (waiting ||= window.setTimeout(measure, 350));
    const watch = new MutationObserver(soon);
    watch.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', soon);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', soon);
      clearTimeout(waiting);
    };
  }, []);
}

const PANELS = { ai: AiPanel, devmode: DevPanel, media: MediaPanel, widgets: WidgetPanel, downloads: DownloadsPanel } as const;

/** What stands beside the page on a desktop opens here as a sheet over it. */
function PanelSheet() {
  const panel = useUi((s) => s.sidePanel);
  const { t } = useT();
  const labels = { ai: t('AI Assistant'), devmode: 'Dev Studio', media: t('Media Center'), widgets: t('Widgets'), downloads: t('Downloads') };
  const Panel = panel ? PANELS[panel] : null;
  return (
    <Sheet open={panel !== null} onClose={() => useUi.getState().set({ sidePanel: null })} label={panel ? labels[panel] : ''} tall>
      <div className="phone-panel flex-1 min-h-0" data-contour={panel === 'ai' ? 'aiPanel' : undefined}>
        {Panel ? <Panel /> : null}
      </div>
    </Sheet>
  );
}

export function PhoneApp() {
  const settings = useCore((s) => s.settings);
  const systemDark = useCore((s) => s.systemDark);
  const snapshot = useSnapshot();
  const revealed = useUi((s) => s.revealed);
  const findOpen = useUi((s) => s.findOpen);
  const prompts = useUi((s) => s.prompts);
  const { t } = useT();
  const effects = useEffects();
  useCommands();
  useOverPage();
  useDocumentLanguage();

  const workspace = snapshot?.workspaces.find((w) => w.id === snapshot.activeWorkspaceId) ?? null;
  useEffect(() => {
    if (settings) applyAppearance(settings, systemDark, workspace?.themeId, effects.quality);
  }, [settings, systemDark, workspace?.themeId, effects.quality]);
  const dark = useMemo(() => (settings ? resolveTheme(settings, systemDark, workspace?.themeId).scheme !== 'light' : true), [settings, systemDark, workspace?.themeId]);
  // The clock and the battery at the top of the screen follow the theme.
  useEffect(() => void call('window:setChrome', true, dark), [dark]);

  if (!settings || !snapshot) return <div className="h-full" style={{ background: 'var(--ae-base)' }} />;

  const active = activeTabOf(snapshot);
  const target = targetTabOf(snapshot);
  const split = splitOf(snapshot, active?.id);
  const visible = split ? split.tabIds : active ? [active.id] : [];
  const fs = settings.fullscreen;
  const preset = (fs.presets.find((p) => p.id === fs.activePresetId) ?? fs.presets[0] ?? null) as FullscreenPreset | null;
  const vis = chromeVisibility(fs.mode, { sidebarVisible: false, bookmarksBarVisible: settings.layout.bookmarksBarVisible, verticalTabs: false, panelOpacity: fs.panelOpacity }, preset, revealed);
  const bar = vis.addressBar || vis.tabs;
  const atTop = settings.appearance.addressBarPosition === 'top';
  const prompt = prompts.find((p) => p.tabId === null || visible.includes(p.tabId));
  // The page's own view is hidden then, so this page shows what happened.
  const noPage = !active || visible.some((id) => snapshot.tabs.some((x) => x.id === id && (x.crashed || x.sleeping)));
  const bars = bar ? (
    <div className="phone-bars" style={{ opacity: vis.opacity }}>
      {vis.bookmarksBar && !atTop ? <BookmarksBar /> : null}
      <BottomBar tab={target} compact={vis.compact} atTop={atTop} />
      {vis.bookmarksBar && atTop ? <BookmarksBar /> : null}
    </div>
  ) : null;

  return (
    <div className="relative h-full w-full overflow-hidden select-none flex flex-col" data-mode={fs.mode}>
      <LiquidFilterDefs />
      {/* Hidden too in the modes that give the whole screen to the page. */}
      {bar || fs.mode === 'standard' ? <div className="phone-status" /> : null}
      {atTop ? bars : null}
      <main className="flex-1 min-h-0 flex flex-col">
        {split && bar ? (
          <div className="phone-strip px-2">
            <SplitBar split={split} />
          </div>
        ) : null}
        {prompt ? (
          <div className="phone-strip phone-prompt">
            <PermissionBar key={prompt.id} prompt={prompt} />
          </div>
        ) : null}
        <div className={`phone-page relative flex flex-1 min-h-0 ${noPage ? 'phone-page-empty' : ''}`}>
          <ContentArea fullBleed />
          <ExtensionsAnchor hidden={false} />
          <div className="absolute bottom-3 inset-x-3 flex justify-center pointer-events-none">
            <Notices />
          </div>
        </div>
        {findOpen && target ? (
          <div className="phone-strip phone-find">
            <FindBar tab={target} />
          </div>
        ) : null}
      </main>
      {atTop ? (bar ? <div className="phone-home" /> : null) : bars}
      {!bar ? (
        <button className="phone-reveal" aria-label={t('Show the interface')} onClick={() => void call('ui:reveal', true)}>
          <span />
        </button>
      ) : null}
      {bar && vis.autoHide ? (
        <button className="phone-leave ae-btn subtle" onClick={() => void call('command:run', 'mode.standard')}>
          {t('Keep the interface visible')}
        </button>
      ) : null}
      <AddressSheet tab={target} />
      <TabGrid />
      <MenuSheet tab={target} />
      <PanelSheet />
      <CommandPalette />
      <TabOrganizer />
      <CoreMenu />
    </div>
  );
}
