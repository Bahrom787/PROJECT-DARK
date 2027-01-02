/** All tabs of the workspace as pictures, with the workspaces, groups, search and what was closed lately. */
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Moon, MoreHorizontal, Pin, Plus, RotateCcw, Search, Settings2, Shapes, Volume2, VolumeX, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { TabGroup, TabState } from '@shared/types';
import { displayUrl, hostOf } from '@shared/url';
import { fuzzyMatch } from '@shared/fuzzy';
import { call } from '@common/api';
import { NamedIcon } from '@common/Icon';
import { useT } from '@common/i18n';
import { Favicon } from '@common/ui';
import { activeTabOf, splitOf, useSnapshot, workspaceTabs } from '../../../src/renderer/ui/hooks';
import { useUi } from '../../../src/renderer/ui/store';
import { usePhone } from '../state';
import { Sheet } from './Sheet';

const done = () => usePhone.getState().open(null);

function Card({ tab, active, group, index, sorting }: { tab: TabState; active: boolean; group: TabGroup | null; index: number; sorting: boolean }) {
  const { t } = useT();
  const [picture, setPicture] = useState<string | null>(null);
  const hold = useRef<number | null>(null);
  const held = useRef(false);
  const title = tab.title || displayUrl(tab.url) || t('New Tab');
  useEffect(() => {
    let live = true;
    void call('tab:preview', tab.id).then((data) => live && setPicture(data), () => undefined);
    return () => {
      live = false;
    };
  }, [tab.id, tab.url]);
  const release = () => {
    if (hold.current !== null) clearTimeout(hold.current);
    hold.current = null;
  };
  const menu = () => void call('window:tabMenu', tab.id);
  const move = (to: number) => void call('tab:move', tab.id, Math.max(0, to));
  return (
    <motion.div
      layout="position"
      className="phone-card"
      drag={sorting ? false : 'x'}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.9, right: 0.2 }}
      onDragStart={release}
      onDragEnd={(_e, info) => info.offset.x < -90 && void call('tab:close', tab.id)}
      data-active={active || undefined}
      data-contour={active ? 'activeTab' : 'tab'}
      style={group ? { boxShadow: `inset 0 3px 0 ${group.color}` } : undefined}
    >
      <div className="flex items-center gap-1.5 h-9 pl-2.5">
        <Favicon url={tab.favicon} size={15} />
        <span className="flex-1 truncate-1 text-[12.5px]">{title}</span>
        {tab.pinned ? <Pin size={12} className="text-muted" /> : null}
        {tab.audible || tab.muted ? (
          <button className="ae-icon-btn !w-7 !h-9" aria-label={tab.muted ? t('Unmute tab') : t('Mute tab')} onClick={() => void call('tab:mute', tab.id, !tab.muted)}>
            {tab.muted ? <VolumeX /> : <Volume2 />}
          </button>
        ) : null}
        <button className="ae-icon-btn !w-9 !h-9" aria-label={`${t('Close tab')}: ${title}`} onClick={() => void call('tab:close', tab.id)}>
          <X />
        </button>
      </div>
      <button
        className="phone-picture"
        aria-label={title}
        aria-current={active || undefined}
        onPointerDown={() => {
          held.current = false;
          hold.current = window.setTimeout(() => {
            held.current = true;
            menu();
          }, 450);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (held.current) return;
          done();
          void call('tab:activate', tab.id);
        }}
      >
        {picture ? <img src={picture} alt="" draggable={false} /> : <span className="text-[12px] text-muted px-3 truncate-1">{hostOf(tab.url) || title}</span>}
        {tab.sleeping ? (
          <span className="absolute left-2 bottom-2 flex items-center gap-1 text-[11px] px-2 h-6 rounded-full glass-solid">
            <Moon size={11} /> {t('Sleeping')}
          </span>
        ) : null}
      </button>
      {sorting ? (
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 p-2">
          <button className="ae-icon-btn phone-round glass-solid" aria-label={`${t('Move earlier')}: ${title}`} onClick={() => move(index - 1)}>
            <ArrowUp />
          </button>
          <button className="ae-icon-btn phone-round glass-solid" aria-label={`${t('Move later')}: ${title}`} onClick={() => move(index + 1)}>
            <ArrowDown />
          </button>
        </div>
      ) : (
        <button className="ae-icon-btn phone-round glass-solid absolute right-2 bottom-2" aria-label={`${t('Tab menu')}: ${title}`} onClick={menu}>
          <MoreHorizontal />
        </button>
      )}
    </motion.div>
  );
}

function Workspaces() {
  const snapshot = useSnapshot();
  const { t, tp } = useT();
  if (!snapshot) return null;
  const all = [...snapshot.workspaces].sort((a, b) => a.order - b.order);
  return (
    <div className="flex items-center gap-2 px-4 pb-3 overflow-x-auto flex-none" role="tablist" aria-label={t('Workspaces')}>
      {all.map((w) => {
        const on = w.id === snapshot.activeWorkspaceId;
        const count = snapshot.tabs.filter((x) => x.workspaceId === w.id).length;
        return (
          <button key={w.id} role="tab" aria-selected={on} aria-label={`${w.name}, ${tp(count, '{n} tab', '{n} tabs')}`} className="phone-chip" data-on={on || undefined} style={{ color: on ? w.color : undefined }} onClick={() => void call('workspace:activate', w.id)}>
            <NamedIcon name={w.icon} size={15} /> {w.name} <span className="opacity-60 tabular-nums">{count}</span>
          </button>
        );
      })}
      <button
        className="ae-icon-btn phone-round flex-none"
        aria-label={t('New workspace')}
        onClick={async () => {
          const id = await call('workspace:create', { name: t('Workspace {number}', { number: all.length + 1 }), icon: 'layers', color: '#a78bfa' });
          await call('workspace:activate', id);
        }}
      >
        <Plus />
      </button>
      <button
        className="ae-icon-btn phone-round flex-none"
        aria-label={t('Edit workspaces')}
        onClick={() => {
          done();
          void call('tab:create', { url: 'aether://settings/#workspaces' });
        }}
      >
        <Settings2 />
      </button>
    </div>
  );
}

function Closed() {
  const count = useSnapshot()?.closedTabsCount ?? 0;
  const [list, setList] = useState<{ title: string; url: string }[]>([]);
  const { t } = useT();
  useEffect(() => void call('tabs:recentlyClosed').then(setList), [count]);
  if (!list.length) return null;
  return (
    <section className="px-4 pt-5" aria-label={t('Recently closed')}>
      <h3 className="text-[13px] text-muted pb-1">{t('Recently closed')}</h3>
      {list.map((c, i) => (
        <button
          key={`${c.url}-${i}`}
          className="phone-row !px-0"
          onClick={() => {
            done();
            void call('tab:reopenClosed', i);
          }}
        >
          <RotateCcw size={16} className="text-muted flex-none" />
          <span className="truncate-1 flex-1 text-left">{c.title || displayUrl(c.url)}</span>
        </button>
      ))}
    </section>
  );
}

export function TabGrid() {
  const open = usePhone((s) => s.sheet === 'tabs');
  const snapshot = useSnapshot();
  const { t, tp } = useT();
  const [query, setQuery] = useState('');
  const [sorting, setSorting] = useState(false);
  useEffect(() => {
    if (!open) {
      setQuery('');
      setSorting(false);
    }
  }, [open]);
  const mine = workspaceTabs(snapshot);
  const active = activeTabOf(snapshot);
  const split = splitOf(snapshot, active?.id);
  const q = query.trim();
  // A search looks in every workspace, as the command palette does.
  const tabs = q ? (snapshot?.tabs ?? []).filter((x) => fuzzyMatch(q, x.title) || fuzzyMatch(q, x.url)) : mine;
  const groups = snapshot?.groups ?? [];
  let last: string | null = null;
  return (
    <Sheet open={open} onClose={done} label={t('Tabs')} title={tp(mine.length, '{n} tab', '{n} tabs')} tall>
      <div className="px-4 pb-3 flex-none">
        <label className="flex items-center gap-2 h-10 px-3 rounded-full bg-ae-raised">
          <Search size={16} className="text-muted" />
          <input className="flex-1 min-w-0 bg-transparent outline-none text-[16px]" placeholder={t('Search tabs')} aria-label={t('Search tabs')} value={query} onChange={(e) => setQuery(e.target.value)} autoCapitalize="none" autoCorrect="off" />
        </label>
      </div>
      {q ? null : <Workspaces />}
      <div className="flex-1 min-h-0 overflow-y-auto pb-3">
        <div className="phone-grid px-4">
          {tabs.map((tab, index) => {
            const group = groups.find((g) => g.id === tab.groupId) ?? null;
            const header = !q && group && group.id !== last ? group : null;
            last = group?.id ?? null;
            const hidden = !q && group?.collapsed && tab.id !== active?.id;
            return [
              header ? (
                <button key={`g-${header.id}`} className="col-span-full flex items-center gap-1.5 h-8 text-[13px] font-semibold" style={{ color: header.color }} aria-expanded={!header.collapsed} onClick={() => void call('group:update', header.id, { collapsed: !header.collapsed })}>
                  {header.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />} {header.name || t('Group')}
                </button>
              ) : null,
              hidden ? null : <Card key={tab.id} tab={tab} active={tab.id === active?.id || Boolean(split?.tabIds.includes(tab.id))} group={group} index={index} sorting={sorting} />,
            ];
          })}
        </div>
        {q && !tabs.length ? <p className="text-center text-muted py-10">{t('No tabs found')}</p> : null}
        {q ? null : <Closed />}
      </div>
      <footer className="flex items-center gap-2 px-4 pt-2 pb-safe flex-none">
        <button className="ae-btn subtle phone-wide !flex-none" aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
          {sorting ? t('Done') : t('Reorder')}
        </button>
        <button
          className="ae-btn primary phone-wide"
          onClick={() => {
            done();
            void call('tab:create', {});
          }}
        >
          <Plus /> {t('New tab')}
        </button>
        <button
          className="ae-btn subtle phone-wide !flex-none"
          aria-label={t('AI Tab Organizer')}
          onClick={() => {
            done();
            useUi.getState().set({ organizerOpen: true });
          }}
        >
          <Shapes />
        </button>
      </footer>
    </Sheet>
  );
}
