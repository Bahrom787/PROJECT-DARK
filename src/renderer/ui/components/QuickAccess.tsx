/**
 * Quick Access: pinned sites in the sidebar (or before the tabs when they are on top).
 * Click: switch to the site's tab or open it, as set for the site. Middle click: always a new
 * tab. Right click: edit. Drag to reorder or onto a group.
 */
import { Columns2, FolderPlus, Layers, Pencil, Plus, SquareArrowOutUpRight, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { pinnableUrl, QUICK_SUGGESTIONS, quickLabel, sameSite, type QuickAccess as QuickAccessSettings, type QuickItem } from '@shared/quick-access';
import { moveItem } from '@shared/widget-panel';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useOverlay, useSnapshot } from '../hooks';

const newId = () => Math.random().toString(36).slice(2, 10);

function save(next: QuickAccessSettings) {
  void useCore.getState().replaceSection('quickAccess', next);
}

function Icon({ item, size }: { item: QuickItem; size: number }) {
  const snapshot = useSnapshot();
  const favicon = item.icon ? null : (snapshot?.tabs.find((t) => t.favicon && sameSite(t.url, item.url))?.favicon ?? null);
  if (favicon) return <img src={favicon} alt="" width={size - 10} height={size - 10} className="rounded-[4px]" draggable={false} />;
  return (
    <span className="grid place-items-center w-full h-full rounded-[inherit] text-[13px] font-semibold" style={{ background: item.color ?? 'var(--ae-raised)', color: item.color ? '#fff' : 'var(--ae-text)' }}>
      {quickLabel(item)}
    </span>
  );
}

function Editor({ item, quick, onClose }: { item: QuickItem | null; quick: QuickAccessSettings; onClose: () => void }) {
  const { t } = useT();
  const snapshot = useSnapshot();
  const current = snapshot ? snapshot.tabs.find((tab) => tab.id === snapshot.activeTabs[snapshot.activeWorkspaceId]) : undefined;
  const [title, setTitle] = useState(item?.title ?? (current && /^https?:/.test(current.url) ? current.title.slice(0, 60) : ''));
  const [url, setUrl] = useState(item?.url ?? (current && /^https?:/.test(current.url) ? current.url : ''));
  const [icon, setIcon] = useState(item?.icon ?? '');
  const [groupId, setGroupId] = useState(item?.groupId ?? '');
  const [open, setOpen] = useState<QuickItem['open']>(item?.open ?? 'tab');
  const [color, setColor] = useState(item?.color ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const clean = pinnableUrl(url);
    if (!clean) return setError(t('Enter a web address that starts with http or https.'));
    const name = (title.trim() || new URL(clean).hostname).slice(0, 60);
    const next: QuickItem = { id: item?.id ?? newId(), title: name, url: clean, icon: icon.trim().slice(0, 8) || null, color: /^#[0-9a-f]{6}$/i.test(color) ? color : null, groupId: groupId || null, open, workspaceId: item?.workspaceId ?? null };
    save({ ...quick, items: item ? quick.items.map((i) => (i.id === item.id ? next : i)) : [...quick.items, next] });
    onClose();
  };
  return (
    <form
      className="glass-solid rounded-[var(--ae-radius-sm)] p-2 flex flex-col gap-1.5 text-xs no-drag"
      data-testid="quick-editor"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {!item ? (
        <div className="flex flex-wrap gap-1">
          {QUICK_SUGGESTIONS.filter((s) => !quick.items.some((i) => i.url === s.url)).map((s) => (
            <button
              key={s.url}
              type="button"
              className="ae-btn subtle !h-6 !text-[11px] !px-2"
              onClick={() => {
                setTitle(s.title);
                setUrl(s.url);
              }}
            >
              {s.title}
            </button>
          ))}
        </div>
      ) : null}
      <input className="ae-input !h-7 !text-xs" aria-label={t('Site address')} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
      <input className="ae-input !h-7 !text-xs" aria-label={t('Name')} placeholder={t('Name')} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
      <div className="flex gap-1">
        <input className="ae-input !h-7 !text-xs !w-20" aria-label={t('Icon: an emoji or letters')} placeholder={t('Icon')} value={icon} maxLength={8} onChange={(e) => setIcon(e.target.value)} />
        <input type="color" aria-label={t('Icon colour')} value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#7c9cff'} onChange={(e) => setColor(e.target.value)} className="w-7 h-7 rounded border border-ae-border bg-transparent p-0" />
        <select className="ae-input !h-7 !text-xs flex-1" aria-label={t('Group')} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">{t('No group')}</option>
          {quick.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      <select className="ae-input !h-7 !text-xs" aria-label={t('Opens in')} value={open} onChange={(e) => setOpen(e.target.value as QuickItem['open'])}>
        <option value="tab">{t('Opens in a tab')}</option>
        <option value="split">{t('Opens in Split View')}</option>
        <option value="workspace">{t('Opens in its own workspace')}</option>
      </select>
      {error ? <div className="text-[var(--ae-danger)]">{error}</div> : null}
      <div className="flex gap-1 justify-end">
        {item ? (
          <button
            type="button"
            className="ae-icon-btn !w-7 !h-7 mr-auto"
            aria-label={t('Unpin {name}', { name: item.title })}
            onClick={() => {
              save({ ...quick, items: quick.items.filter((i) => i.id !== item.id) });
              onClose();
            }}
          >
            <Trash2 size={13} />
          </button>
        ) : null}
        <button type="button" className="ae-btn subtle !h-7" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="submit" className="ae-btn primary !h-7">
          {item ? t('Save') : t('Pin')}
        </button>
      </div>
    </form>
  );
}

export function QuickAccess({ horizontal = false }: { horizontal?: boolean }) {
  const quick = useCore((s) => s.settings?.quickAccess);
  const { t } = useT();
  const [editing, setEditing] = useState<QuickItem | 'new' | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  // Menus and the editor reach over the page area, where native page views draw above HTML.
  useOverlay(menu !== null || (horizontal && editing !== null));
  if (!quick || !quick.enabled) return null;
  const size = horizontal ? 28 : 36;
  const button = (item: QuickItem) => (
    <div key={item.id} className="relative">
      <button
        className="rounded-[var(--ae-radius-sm)] grid place-items-center hover:bg-[var(--ae-raised)] no-drag overflow-hidden"
        style={{ width: size, height: size }}
        title={`${item.title}\n${item.url}`}
        aria-label={item.title}
        data-quick={item.id}
        draggable
        onDragStart={(e) => {
          setDragged(item.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!dragged || dragged === item.id) return;
          const from = quick.items.findIndex((i) => i.id === dragged);
          const to = quick.items.findIndex((i) => i.id === item.id);
          const moved = moveItem(quick.items, from, to).map((i) => (i.id === dragged ? { ...i, groupId: item.groupId } : i));
          save({ ...quick, items: moved });
          setDragged(null);
        }}
        onClick={() => void call('quick:open', item.id)}
        onAuxClick={(e) => {
          if (e.button === 1) void call('quick:open', item.id, 'newTab');
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(menu === item.id ? null : item.id);
        }}
      >
        <Icon item={item} size={size} />
      </button>
      {menu === item.id ? (
        <div className="absolute z-50 left-full top-0 ml-1 glass-solid rounded-[var(--ae-radius-sm)] p-1 flex flex-col text-xs min-w-40 no-drag" data-contour="menu" role="menu" onMouseLeave={() => setMenu(null)}>
          {[
            { label: t('Open in a new tab'), icon: <SquareArrowOutUpRight size={13} />, run: () => void call('quick:open', item.id, 'newTab') },
            { label: t('Open in Split View'), icon: <Columns2 size={13} />, run: () => void call('quick:open', item.id, 'split') },
            { label: t('Open in its own workspace'), icon: <Layers size={13} />, run: () => void call('quick:open', item.id, 'workspace') },
            { label: t('Edit'), icon: <Pencil size={13} />, run: () => setEditing(item) },
          ].map((entry) => (
            <button
              key={entry.label}
              role="menuitem"
              className="flex items-center gap-2 px-2 h-7 rounded hover:bg-[var(--ae-raised)] text-left"
              onClick={() => {
                setMenu(null);
                entry.run();
              }}
            >
              {entry.icon} {entry.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
  const ungrouped = quick.items.filter((i) => !i.groupId || !quick.groups.some((g) => g.id === i.groupId));
  const add = (
    <button className="ae-icon-btn no-drag text-muted" style={{ width: size, height: size }} aria-label={t('Pin a site')} title={t('Pin a site')} onClick={() => setEditing(editing === 'new' ? null : 'new')}>
      <Plus size={16} />
    </button>
  );
  if (horizontal) {
    return (
      <div className="flex items-center gap-0.5 pr-1 border-r border-ae-border mr-1 no-drag" data-testid="quick-access">
        {quick.items.slice(0, 12).map(button)}
        {add}
        {editing ? (
          <div className="absolute top-full left-2 z-50 w-72 mt-1">
            <Editor item={editing === 'new' ? null : editing} quick={quick} onClose={() => setEditing(null)} />
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="px-1 flex flex-col gap-1" data-testid="quick-access">
      <div className="flex flex-wrap gap-1">
        {ungrouped.map(button)}
        {add}
      </div>
      {quick.groups.map((g) => {
        const members = quick.items.filter((i) => i.groupId === g.id);
        return (
          <div key={g.id}>
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted px-1">
              <button className="flex-1 text-left truncate-1" onClick={() => save({ ...quick, groups: quick.groups.map((x) => (x.id === g.id ? { ...x, collapsed: !x.collapsed } : x)) })}>
                {g.collapsed ? '▸' : '▾'} {g.name} · {members.length}
              </button>
              <button
                aria-label={t('Remove group {name}', { name: g.name })}
                onClick={() => save({ ...quick, groups: quick.groups.filter((x) => x.id !== g.id), items: quick.items.map((i) => (i.groupId === g.id ? { ...i, groupId: null } : i)) })}
              >
                <X size={11} />
              </button>
            </div>
            {!g.collapsed ? (
              <div
                className="flex flex-wrap gap-1 min-h-6"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragged) save({ ...quick, items: quick.items.map((i) => (i.id === dragged ? { ...i, groupId: g.id } : i)) });
                  setDragged(null);
                }}
              >
                {members.map(button)}
              </div>
            ) : null}
          </div>
        );
      })}
      {quick.items.length ? (
      <div className="flex">
        <button
          className="text-[10px] text-muted flex items-center gap-1 px-1 hover:text-[var(--ae-text)] no-drag"
          onClick={() => {
            const name = t('Group {number}', { number: quick.groups.length + 1 });
            if (quick.groups.length < 12) save({ ...quick, groups: [...quick.groups, { id: newId(), name, collapsed: false }] });
          }}
        >
          <FolderPlus size={11} /> {t('New group')}
        </button>
      </div>
      ) : null}
      {editing ? <Editor item={editing === 'new' ? null : editing} quick={quick} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
