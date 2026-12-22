/**
 * Native context menus for web pages and for tabs in the tab strip.
 */
import { GROUP_COLORS } from '@shared/groups';
import { type BrowserWindow, clipboard, Menu, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { AI_ACTIONS, type AiAction } from '@shared/ai-actions';
import { HUD_ACTIONS, type HudActionId } from '@shared/hud';
import { buildSearchUrl, openableFromPage, SEARCH_ENGINES } from '@shared/url';
import { mainTranslator } from './i18n';
import type { Broadcaster } from './broadcaster';
import type { SettingsManager } from './managers/settings-manager';
import type { TabManager } from './managers/tab-manager';
import type { PageTools } from './page-tools';

export interface ContextMenuDeps {
  tabs: TabManager;
  settings: SettingsManager;
  broadcaster: Broadcaster;
  tools: PageTools;
  window: () => BrowserWindow | null;
  bookmarkToggle: (url: string, title: string, tabId: string) => boolean;
  openReader: (tabId: string) => void;
  /** Opens the AI HUD over the page with this action and the selected text (nothing is typed for the user). */
  hud?: (action: HudActionId, text: string, tabId: string) => void;
}

function truncate(text: string, max = 28): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function buildPageMenu(deps: ContextMenuDeps, tabId: string, wc: WebContents, params: Electron.ContextMenuParams): MenuItemConstructorOptions[] {
  const { tabs, settings, broadcaster } = deps;
  const { t } = mainTranslator(settings.get());
  const items: MenuItemConstructorOptions[] = [];
  // Opens the assistant with a prompt and the selection or page attached; nothing is sent until the user does.
  const aiMenu = (actions: AiAction[], text: string): MenuItemConstructorOptions => ({
    label: 'AETHER Intelligence',
    submenu: actions.map((a) => ({ label: t(a.label), click: () => broadcaster.toUi('context:action', { kind: 'ai', action: a.id, text, tabId }) })),
  });
  // The HUD answers over the page; the page keeps the keyboard.
  const hudMenu = (source: 'selection' | 'page', text: string): MenuItemConstructorOptions[] =>
    deps.hud
      ? [
          {
            label: t('AI HUD'),
            submenu: HUD_ACTIONS.filter((a) => (source === 'page' ? a.source !== 'selection' : a.source !== 'page')).map((a) => ({
              label: t(a.label),
              click: () => deps.hud?.(a.id, text, tabId),
            })),
          },
        ]
      : [];
  const sep = (): void => {
    if (items.length && items[items.length - 1]?.type !== 'separator') items.push({ type: 'separator' });
  };
  const tab = tabs.model.getTab(tabId);
  const openInNewTab = (url: string, activate = false) => tabs.create({ url, afterTabId: tabId, workspaceId: tab?.workspaceId, activate });

  // A web page cannot open local files or internal pages through the menu (Chromium refuses those links too).
  const openable = (url: string) => openableFromPage(params.pageURL || wc.getURL(), url);

  if (params.linkURL) {
    if (openable(params.linkURL)) {
      items.push(
        { label: t('Open link in new tab'), click: () => openInNewTab(params.linkURL) },
        { label: t('Open link in new tab and switch'), click: () => openInNewTab(params.linkURL, true) },
      );
    }
    items.push({ label: t('Copy link address'), click: () => clipboard.writeText(params.linkURL) });
    if (params.linkText) items.push({ label: t('Copy link text'), click: () => clipboard.writeText(params.linkText) });
    items.push({ label: t('Save link as…'), click: () => wc.downloadURL(params.linkURL) });
  }

  if (params.mediaType === 'image' && params.srcURL) {
    sep();
    if (openable(params.srcURL)) items.push({ label: t('Open image in new tab'), click: () => openInNewTab(params.srcURL) });
    items.push(
      { label: t('Save image as…'), click: () => wc.downloadURL(params.srcURL) },
      { label: t('Copy image'), click: () => wc.copyImageAt(params.x, params.y) },
      { label: t('Copy image address'), click: () => clipboard.writeText(params.srcURL) },
    );
  }
  if ((params.mediaType === 'video' || params.mediaType === 'audio') && params.srcURL && !params.srcURL.startsWith('blob:')) {
    sep();
    if (openable(params.srcURL)) {
      items.push({ label: params.mediaType === 'video' ? t('Open video in new tab') : t('Open audio in new tab'), click: () => openInNewTab(params.srcURL) });
    }
    items.push({ label: params.mediaType === 'video' ? t('Save video as…') : t('Save audio as…'), click: () => wc.downloadURL(params.srcURL) });
  }

  if (params.isEditable) {
    sep();
    for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
      items.push({ label: suggestion, click: () => wc.replaceMisspelling(suggestion) });
    }
    if (params.misspelledWord) {
      items.push({ label: t('Add to dictionary'), click: () => wc.session.addWordToSpellCheckerDictionary(params.misspelledWord) });
      sep();
    }
    items.push(
      { label: t('Undo'), role: 'undo', enabled: params.editFlags.canUndo },
      { label: t('Redo'), role: 'redo', enabled: params.editFlags.canRedo },
      { type: 'separator' },
      { label: t('Cut'), role: 'cut', enabled: params.editFlags.canCut },
      { label: t('Copy'), role: 'copy', enabled: params.editFlags.canCopy },
      { label: t('Paste'), role: 'paste', enabled: params.editFlags.canPaste },
      { label: t('Paste as plain text'), role: 'pasteAndMatchStyle', enabled: params.editFlags.canPaste },
      { label: t('Select all'), role: 'selectAll' },
    );
  } else if (params.selectionText.trim()) {
    sep();
    const text = params.selectionText.trim();
    const s = settings.get().search;
    const engine = SEARCH_ENGINES.find((e) => e.id === s.engine)?.name;
    const quoted = truncate(text);
    items.push(
      { label: t('Copy'), role: 'copy' },
      { label: engine ? t('Search {engine} for "{text}"', { engine, text: quoted }) : t('Search the web for "{text}"', { text: quoted }), click: () => openInNewTab(buildSearchUrl(text, s.engine, s.customTemplate), true) },
      { type: 'separator' },
      aiMenu(AI_ACTIONS.filter((a) => !a.page && a.menu !== false), text),
      ...hudMenu('selection', text),
    );
  }

  if (!params.linkURL && params.mediaType === 'none' && !params.isEditable && !params.selectionText.trim()) {
    const url = wc.getURL();
    items.push(
      { label: t('Back'), enabled: wc.navigationHistory.canGoBack(), click: () => tabs.back(tabId) },
      { label: t('Forward'), enabled: wc.navigationHistory.canGoForward(), click: () => tabs.forward(tabId) },
      { label: t('Reload'), click: () => tabs.reload(tabId, false) },
      { type: 'separator' },
      { label: t('Bookmark this page'), click: () => deps.bookmarkToggle(url, wc.getTitle(), tabId) },
      { label: t('Open in reader mode'), enabled: /^https?:/.test(url), click: () => deps.openReader(tabId) },
      { label: t('Save page as…'), click: () => wc.downloadURL(url), enabled: /^https?:/.test(url) },
      { label: t('Print…'), click: () => wc.print() },
      { label: t('Take screenshot'), click: () => void deps.tools.screenshot(tabId, false).then((r) => r && broadcaster.toUi('notice', { id: `shot-${Date.now()}`, kind: 'success', message: t('Screenshot saved to {path}', { path: r.path }) })) },
      { type: 'separator' },
      { label: t('View page source'), enabled: /^https?:/.test(url), click: () => openInNewTab(`view-source:${url}`, true) },
    );
    if (/^(https?|file):/.test(url)) items.push({ type: 'separator' }, aiMenu(AI_ACTIONS.filter((a) => a.page), ''), ...hudMenu('page', ''));
  }
  sep();
  items.push({
    label: t('Inspect'),
    click: () => {
      wc.inspectElement(params.x, params.y);
      if (!wc.isDevToolsOpened()) wc.openDevTools({ mode: 'detach' });
    },
  });
  return items;
}

export function showPageMenu(deps: ContextMenuDeps, tabId: string, params: Electron.ContextMenuParams): void {
  const wc = deps.tabs.webContentsOf(tabId);
  const win = deps.window();
  if (!wc || !win) return;
  const view = deps.tabs.views.get(tabId);
  const bounds = view?.getBounds() ?? { x: 0, y: 0 };
  Menu.buildFromTemplate(buildPageMenu(deps, tabId, wc, params)).popup({ window: win, x: bounds.x + params.x, y: bounds.y + params.y });
}

export function showTabMenu(deps: ContextMenuDeps, tabId: string, actions: { newGroup: (tabId: string) => void; split: (tabId: string) => void }): void {
  const { tabs } = deps;
  const { t } = mainTranslator(deps.settings.get());
  const tab = tabs.model.getTab(tabId);
  const win = deps.window();
  if (!tab || !win) return;
  const groups = tabs.model.groups.filter((g) => g.workspaceId === tab.workspaceId);
  const otherWorkspaces = tabs.model.workspaces.filter((w) => w.id !== tab.workspaceId);
  const template: MenuItemConstructorOptions[] = [
    { label: t('New tab to the right'), click: () => tabs.create({ afterTabId: tabId, workspaceId: tab.workspaceId }) },
    { label: t('Reload'), click: () => tabs.reload(tabId, false) },
    { label: t('Duplicate'), click: () => tabs.duplicate(tabId) },
    { label: tab.pinned ? t('Unpin') : t('Pin'), click: () => { tabs.model.setPinned(tabId, !tab.pinned); tabs.emit('changed'); } },
    { label: tab.muted ? t('Unmute site') : t('Mute site'), click: () => tabs.setMuted(tabId, !tab.muted) },
    { label: t('Open in split view'), click: () => actions.split(tabId) },
    { type: 'separator' },
    {
      label: t('Add to group'),
      submenu: [
        { label: t('New group'), click: () => actions.newGroup(tabId) },
        ...(groups.length ? [{ type: 'separator' as const }] : []),
        ...groups.map((g) => ({ label: g.name || t('Unnamed group'), click: () => { tabs.model.setGroup(tabId, g.id); tabs.emit('changed'); } })),
        ...(tab.groupId ? [{ type: 'separator' as const }, { label: t('Remove from group'), click: () => { tabs.model.setGroup(tabId, null); tabs.emit('changed'); } }] : []),
      ],
    },
    ...(tab.groupId
      ? [
          {
            label: t('Group colour'),
            submenu: GROUP_COLORS.map((c) => ({
              label: t(c.name),
              type: 'radio' as const,
              checked: groups.find((g) => g.id === tab.groupId)?.color === c.value,
              click: () => {
                if (tab.groupId) tabs.model.updateGroup(tab.groupId, { color: c.value });
                tabs.emit('changed');
              },
            })),
          },
        ]
      : []),
    {
      label: t('Move to workspace'),
      enabled: otherWorkspaces.length > 0,
      submenu: otherWorkspaces.map((w) => ({ label: w.name, click: () => { tabs.move(tabId, Number.MAX_SAFE_INTEGER, w.id); } })),
    },
    { label: t('Put to sleep'), enabled: !tab.sleeping, click: () => void tabs.sleep(tabId) },
    { label: t('Keep awake until closed'), type: 'checkbox', checked: Boolean(tab.keepAwake), click: () => tabs.setKeepAwake(tabId, !tab.keepAwake) },
    { type: 'separator' },
    { label: t('Close'), click: () => tabs.close(tabId) },
    { label: t('Close other tabs'), click: () => tabs.closeOthers(tabId) },
  ];
  Menu.buildFromTemplate(template).popup({ window: win });
}
