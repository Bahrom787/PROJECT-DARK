/**
 * Command palette (Ctrl/Cmd+K): fuzzy search over commands, open tabs, workspaces, interface
 * modes, themes, bookmarks and history. Typing a URL or a search opens it directly.
 */
import { AppWindow, Bookmark, Command, FileSearch, Globe, History, Layers, Loader2, Monitor, Palette, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { COMMANDS, formatAccelerator, type CommandId } from '@shared/commands';
import { UI_MODES, type UiMode } from '@shared/fullscreen';
import { msg } from '@shared/i18n';
import { fuzzyMatch } from '@shared/fuzzy';
import { effectiveKeybindings } from '@shared/settings';
import { BUILT_IN_THEMES, themeLabel, themeAppearance } from '@shared/themes';
import type { TabTextMatch } from '@shared/tab-search';
import type { BookmarkNode, HistoryEntry } from '@shared/types';
import { displayUrl } from '@shared/url';
import { call, platform } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { Favicon } from '@common/ui';
import { NamedIcon } from '@common/Icon';
import { useOverlay } from '../hooks';
import { useUi } from '../store';

interface PaletteItem {
  key: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  shortcut?: string;
  score: number;
  /** Keep the palette open after running (the item fills in more results). */
  keepOpen?: boolean;
  run: () => void | Promise<void>;
}

/** Group names; the English name also sets the order of groups. */
const GROUP = {
  tabs: msg('Open tabs'),
  text: msg('Text in open tabs'),
  commands: msg('Commands'),
  mode: msg('Interface mode'),
  workspaces: msg('Workspaces'),
  themes: msg('Themes'),
  bookmarks: msg('Bookmarks'),
  history: msg('History'),
  go: msg('Go'),
  search: msg('Search'),
} as const;

const MODE_TITLE: Record<UiMode, string> = {
  standard: msg('Standard mode'),
  compact: msg('Compact mode'),
  immersive: msg('Immersive mode'),
  pure: msg('Pure fullscreen mode'),
  custom: msg('Custom mode'),
};

function score(query: string, ...texts: string[]): number | null {
  if (!query) return 0;
  let best: number | null = null;
  for (const t of texts) {
    const m = fuzzyMatch(query, t);
    if (m && (best === null || m.score > best)) best = m.score;
  }
  return best;
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const initialQuery = useUi((s) => s.paletteQuery);
  const snapshot = useCore((s) => s.snapshot);
  const settings = useCore((s) => s.settings);
  const { t, tp } = useT();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [bookmarks, setBookmarks] = useState<BookmarkNode[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  /** Results of "search the text of open tabs", for the query they were made for. */
  const [textHits, setTextHits] = useState<{ query: string; hits: TabTextMatch[] | null } | null>(null);
  const [preview, setPreview] = useState<{ tabId: string; image: string | null } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  useOverlay(open);

  const close = () => useUi.getState().set({ paletteOpen: false, paletteQuery: '' });

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setSelected(0);
    setTextHits(null);
    setPreview(null);
    void call('bookmarks:list').then(setBookmarks);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setHistory([]);
      return;
    }
    const timer = setTimeout(() => void call('history:query', query.trim(), 8, 0).then(setHistory), 80);
    return () => clearTimeout(timer);
  }, [open, query]);

  const items = useMemo<PaletteItem[]>(() => {
    if (!snapshot || !settings) return [];
    const q = query.trim();
    // "mode ..." / "theme ..." / "tab ..." narrow the search to one group.
    const prefix = q.match(/^(mode|theme|tab|ws|workspace)\s+(.*)$/i);
    const scope = prefix?.[1]?.toLowerCase() ?? null;
    const text = prefix ? (prefix[2] ?? '') : q;
    const keys = effectiveKeybindings(settings, platform);
    const out: PaletteItem[] = [];
    const add = (item: Omit<PaletteItem, 'score'>, ...texts: string[]) => {
      const s = score(text, ...texts);
      if (s !== null) out.push({ ...item, score: s });
    };
    const inScope = (name: string) => scope === null || scope === name || (scope === 'ws' && name === 'workspace');

    if (inScope('tab')) {
      for (const tab of snapshot.tabs) {
        const ws = snapshot.workspaces.find((w) => w.id === tab.workspaceId);
        add(
          {
            key: `tab:${tab.id}`,
            group: GROUP.tabs,
            title: tab.title || displayUrl(tab.url),
            subtitle: `${displayUrl(tab.url)}${ws && snapshot.workspaces.length > 1 ? ` · ${ws.name}` : ''}`,
            icon: <Favicon url={tab.favicon} />,
            run: async () => {
              if (tab.workspaceId !== snapshot.activeWorkspaceId) await call('workspace:activate', tab.workspaceId);
              await call('tab:activate', tab.id);
            },
          },
          tab.title,
          tab.url,
        );
      }
    }
    if (inScope('mode')) {
      for (const mode of UI_MODES) {
        add(
          {
            key: `mode:${mode.id}`,
            group: GROUP.mode,
            title: t(MODE_TITLE[mode.id]),
            subtitle: t(mode.description),
            icon: <Monitor size={16} />,
            shortcut: formatAccelerator(keys[`mode.${mode.id}` as CommandId] ?? null, platform),
            run: () => call('ui:setMode', mode.id as UiMode),
          },
          mode.title,
          t(MODE_TITLE[mode.id]),
          'mode fullscreen',
        );
      }
      for (const preset of settings.fullscreen.presets) {
        add(
          {
            key: `preset:${preset.id}`,
            group: GROUP.mode,
            title: t('Preset: {name}', { name: t(preset.name) }),
            subtitle: t('Custom mode with this preset'),
            icon: <Monitor size={16} />,
            run: () => call('ui:setMode', 'custom', preset.id),
          },
          preset.name,
          t(preset.name),
          'preset custom',
        );
      }
    }
    if (inScope('workspace')) {
      for (const ws of snapshot.workspaces) {
        add(
          {
            key: `ws:${ws.id}`,
            group: GROUP.workspaces,
            title: ws.name,
            subtitle: ws.id === snapshot.activeWorkspaceId ? t('Current workspace') : t('Switch workspace'),
            icon: <NamedIcon name={ws.icon} />,
            run: () => call('workspace:activate', ws.id),
          },
          ws.name,
          'workspace',
        );
      }
    }
    if (inScope('theme')) {
      const themes = [...BUILT_IN_THEMES, ...settings.appearance.customThemes];
      for (const theme of themes) {
        add(
          {
            key: `theme:${theme.id}`,
            group: GROUP.themes,
            title: themeLabel(theme, t),
            subtitle: theme.id === settings.appearance.themeId ? t('Current theme') : t('Apply theme'),
            icon: <Palette size={16} />,
            run: () => useCore.getState().updateSettings({ appearance: themeAppearance(theme) }),
          },
          `${theme.name} ${themeLabel(theme, t)}`,
          'theme',
        );
      }
    }
    if (scope === null) {
      for (const c of COMMANDS) {
        add(
          {
            key: `cmd:${c.id}`,
            group: GROUP.commands,
            title: t(c.title),
            subtitle: t(c.category),
            icon: <Command size={16} />,
            shortcut: formatAccelerator(keys[c.id], platform),
            run: () => call('command:run', c.id),
          },
          c.title,
          t(c.title),
          c.category,
          t(c.category),
        );
      }
      for (const b of bookmarks) {
        if (b.type !== 'bookmark' || !b.url) continue;
        const url = b.url;
        add(
          {
            key: `bm:${b.id}`,
            group: GROUP.bookmarks,
            title: b.title || displayUrl(url),
            subtitle: displayUrl(url),
            icon: <Bookmark size={16} />,
            run: () => call('tab:navigate', null, url),
          },
          b.title,
          url,
        );
      }
      for (const h of history) {
        out.push({
          key: `h:${h.id}`,
          group: GROUP.history,
          title: h.title || displayUrl(h.url),
          subtitle: displayUrl(h.url),
          icon: <History size={16} />,
          score: -1,
          run: () => call('tab:navigate', null, h.url),
        });
      }
    }
    const textQuery = text.trim();
    if (textHits && textHits.query === textQuery && textHits.hits) {
      for (const hit of textHits.hits) {
        out.push({
          key: `text:${hit.tabId}`,
          group: GROUP.text,
          title: hit.title || displayUrl(hit.url),
          subtitle: `${tp(hit.count, '{n} match', '{n} matches', hit.count >= 99 ? { n: '99+' } : undefined)} · ${hit.before}${hit.match}${hit.after}`,
          icon: <FileSearch size={16} />,
          score: hit.count,
          run: async () => {
            const tab = snapshot.tabs.find((t) => t.id === hit.tabId);
            if (tab && tab.workspaceId !== snapshot.activeWorkspaceId) await call('workspace:activate', tab.workspaceId);
            await call('tab:activate', hit.tabId);
            useUi.getState().set({ findText: textQuery, findOpen: true });
          },
        });
      }
    }
    // Rank by score inside each group, groups in a fixed order, and cap the list.
    const order: string[] = [GROUP.tabs, GROUP.text, GROUP.commands, GROUP.mode, GROUP.workspaces, GROUP.themes, GROUP.bookmarks, GROUP.history];
    out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.score - a.score);
    const perGroup = new Map<string, number>();
    const limited = out.filter((item) => {
      const n = (perGroup.get(item.group) ?? 0) + 1;
      perGroup.set(item.group, n);
      return n <= (text ? 8 : item.group === GROUP.commands ? 12 : 6);
    });
    if (text && scope === null) {
      limited.unshift({
        key: 'go',
        group: GROUP.go,
        title: t('Open "{text}"', { text }),
        subtitle: t('Search or go to address'),
        icon: /\.|:\/\//.test(text) ? <Globe size={16} /> : <Search size={16} />,
        score: 0,
        run: () => call('tab:create', { url: text, activate: true }).then(() => undefined),
      });
    }
    if (textQuery.length >= 2 && (scope === null || scope === 'tab')) {
      const searching = textHits?.query === textQuery && textHits.hits === null;
      const done = textHits?.query === textQuery && textHits.hits !== null;
      limited.push({
        key: 'text-search',
        group: GROUP.search,
        title: searching
          ? t('Searching the text of open tabs for “{query}”…', { query: textQuery })
          : done
            ? t('Search the text of open tabs again for “{query}”', { query: textQuery })
            : t('Search the text of open tabs for “{query}”', { query: textQuery }),
        subtitle:
          done && textHits?.hits?.length === 0
            ? t('No open tab has this text. Sleeping tabs are not searched.')
            : t('Reads the pages that are open now. Sleeping tabs are not searched.'),
        icon: searching ? <Loader2 size={16} className="ae-spin" /> : <FileSearch size={16} />,
        score: 0,
        keepOpen: true,
        run: async () => {
          setTextHits({ query: textQuery, hits: null });
          const hits = await call('tabs:searchText', textQuery).catch(() => []);
          setTextHits((current) => (current?.query === textQuery ? { query: textQuery, hits } : current));
        },
      });
    }
    return limited;
  }, [snapshot, settings, query, bookmarks, history, textHits, t, tp]);

  // When text results arrive, select the first one so Enter opens it.
  useEffect(() => {
    if (!textHits?.hits?.length) return;
    const first = items.findIndex((i) => i.key.startsWith('text:'));
    if (first >= 0) setSelected(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textHits]);

  // A picture of the tab under the cursor or keyboard selection.
  const selectedKey = items[selected]?.key ?? '';
  useEffect(() => {
    const tabId = selectedKey.startsWith('tab:') ? selectedKey.slice(4) : selectedKey.startsWith('text:') ? selectedKey.slice(5) : null;
    if (!open || !tabId) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void call('tab:preview', tabId)
        .catch(() => null)
        .then((image) => !cancelled && setPreview({ tabId, image }));
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, selectedKey]);
  const previewTab = preview ? snapshot?.tabs.find((t) => t.id === preview.tabId) : undefined;

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  if (!open) return null;

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    if (!item.keepOpen) close();
    void item.run();
  };

  let lastGroup = '';
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] no-drag" onMouseDown={close}>
      <div className="absolute inset-0 bg-black/30" />
      <motion.div
        role="dialog"
        aria-label={t('Command palette')}
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.14 }}
        data-contour="menu"
        className="relative w-[min(640px,92vw)] glass-solid rim rounded-[calc(var(--ae-radius)+4px)] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 h-12 border-b border-[var(--ae-border)]">
          <Search size={17} className="text-muted" />
          <input
            ref={inputRef}
            className="flex-1 bg-transparent outline-none text-[15px]"
            placeholder={t('Search commands, tabs, themes, modes…  (try “mode”, “theme”, “tab”)')}
            aria-label={t('Command palette search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((s) => Math.min(items.length - 1, s + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((s) => Math.max(0, s - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(items[selected]);
              }
            }}
          />
          <span className="ae-kbd">Esc</span>
        </div>
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-1.5" role="listbox">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted">
              <Layers size={20} className="mx-auto mb-2 opacity-60" />
              {t('Nothing matches “{query}”.', { query })}
            </div>
          ) : null}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <div key={item.key}>
                {header && header !== GROUP.go ? <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-muted">{t(header)}</div> : null}
                <button
                  data-index={index}
                  role="option"
                  aria-selected={index === selected}
                  className={`w-full flex items-center gap-3 px-3 h-10 rounded-[var(--ae-radius-sm)] text-left ${index === selected ? 'bg-[var(--ae-accent-soft)]' : ''}`}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => run(item)}
                >
                  <span className="w-5 flex justify-center text-muted">{item.icon ?? <AppWindow size={16} />}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate-1 text-[13px]">{item.title}</span>
                    {item.subtitle ? <span className="block truncate-1 text-[11px] text-muted">{item.subtitle}</span> : null}
                  </span>
                  {item.shortcut ? <span className="ae-kbd">{item.shortcut}</span> : null}
                </button>
              </div>
            );
          })}
        </div>
        {previewTab ? (
          <div className="flex items-center gap-3 px-3 py-2 border-t border-[var(--ae-border)]" data-testid="tab-preview">
            {preview?.image ? (
              <img src={preview.image} alt={t('Preview of {title}', { title: previewTab.title })} className="w-40 rounded-[var(--ae-radius-sm)] border border-[var(--ae-border)]" />
            ) : (
              <div className="w-40 h-24 flex items-center justify-center rounded-[var(--ae-radius-sm)] border border-dashed border-[var(--ae-border)] text-[11px] text-muted text-center px-2">
                {previewTab.sleeping ? t('Sleeping: the page loads when you open it') : t('No picture yet')}
              </div>
            )}
            <div className="min-w-0 text-[12px]">
              <div className="truncate-1 font-medium">{previewTab.title || displayUrl(previewTab.url)}</div>
              <div className="truncate-1 text-muted">{displayUrl(previewTab.url)}</div>
              <div className="text-muted">
                {[previewTab.pinned ? t('Pinned') : '', previewTab.audible ? t('Playing sound') : '', previewTab.muted ? t('Muted') : '', previewTab.sleeping ? t('Sleeping') : ''].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}
