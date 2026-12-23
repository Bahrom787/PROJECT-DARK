/**
 * Thin bars that sit between the toolbar and the page: bookmarks, find in page, permission
 * prompts, notices and the exit hint for full-screen modes.
 */
import { Bell, Camera, ChevronDown, ChevronUp, Folder, MapPin, Mic, MonitorUp, X, Info, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BookmarkNode, PermissionPrompt, TabState } from '@shared/types';
import { formatAccelerator } from '@shared/commands';
import { effectiveKeybindings } from '@shared/settings';
import { displayUrl } from '@shared/url';
import { msg } from '@shared/i18n';
import { call, platform } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useOverlay } from '../hooks';
import { useUi } from '../store';
import { rich } from '../rich';

function faviconFor(url: string | null): string | null {
  if (!url || !/^https?:/.test(url)) return null;
  try {
    return `${new URL(url).origin}/favicon.ico`;
  } catch {
    return null;
  }
}

function BookmarkFolder({ folder, all }: { folder: BookmarkNode; all: BookmarkNode[] }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  useOverlay(open);
  const children = all.filter((b) => b.parentId === folder.id).sort((a, b) => a.position - b.position);
  return (
    <div className="relative">
      <button className="ae-btn !h-6 !px-2 text-[12px]" onClick={() => setOpen(!open)} onBlur={() => setTimeout(() => setOpen(false), 150)}>
        <Folder size={13} /> {folder.title}
      </button>
      {open ? (
        <div className="absolute top-full left-0 mt-1 glass-solid rounded-[var(--ae-radius-sm)] p-1 min-w-[220px] max-h-[360px] overflow-y-auto z-50">
          {children.length === 0 ? <div className="text-xs text-muted px-3 py-2">{t('Empty folder')}</div> : null}
          {children.map((b) =>
            b.type === 'bookmark' && b.url ? (
              <button
                key={b.id}
                className="ae-btn w-full !justify-start !h-7 text-[12px]"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  void call('tab:navigate', null, b.url as string);
                }}
              >
                <span className="truncate-1">{b.title || displayUrl(b.url)}</span>
              </button>
            ) : (
              <div key={b.id} className="px-3 py-1 text-[11px] text-muted">
                {b.title}
              </div>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function BookmarksBar() {
  const [items, setItems] = useState<BookmarkNode[]>([]);
  const snapshot = useCore((s) => s.snapshot);
  const { t } = useT();
  useEffect(() => {
    void call('bookmarks:list').then(setItems);
  }, [snapshot?.tabs.length]);
  useEffect(() => {
    const refresh = () => void call('bookmarks:list').then(setItems);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 5000);
    return () => {
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, []);
  const bar = items.filter((b) => b.parentId === 'bar').sort((a, b) => a.position - b.position);
  return (
    <div className="flex items-center gap-0.5 h-7 px-2 overflow-hidden no-drag">
      {bar.length === 0 ? <span className="text-[11px] text-muted px-1">{t('Bookmarks you add to the bar appear here.')}</span> : null}
      {bar.map((b) =>
        b.type === 'folder' ? (
          <BookmarkFolder key={b.id} folder={b} all={items} />
        ) : (
          <button
            key={b.id}
            className="ae-btn !h-6 !px-2 text-[12px] max-w-[180px]"
            title={b.url ?? ''}
            onClick={(e) => (e.ctrlKey || e.metaKey ? void call('tab:create', { url: b.url as string, activate: false }) : void call('tab:navigate', null, b.url as string))}
            onAuxClick={(e) => e.button === 1 && void call('tab:create', { url: b.url as string, activate: false })}
          >
            {faviconFor(b.url) ? <img src={faviconFor(b.url) as string} width={13} height={13} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /> : null}
            <span className="truncate-1">{b.title || displayUrl(b.url ?? '')}</span>
          </button>
        ),
      )}
    </div>
  );
}

export function FindBar({ tab }: { tab: TabState }) {
  const [text, setText] = useState(() => useUi.getState().findText);
  const [matchCase, setMatchCase] = useState(false);
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    // Opened from "search the text of open tabs": highlight the words straight away.
    const initial = useUi.getState().findText;
    if (initial) {
      useUi.getState().set({ findText: '' });
      void call('tab:find', tab.id, initial, { forward: true, findNext: false, matchCase: false });
    }
  }, [tab.id]);
  const close = () => {
    void call('tab:stopFind', tab.id);
    useUi.getState().set({ findOpen: false });
  };
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  useEffect(() => {
    const handler = (e: Event) => {
      const forward = (e as CustomEvent<boolean>).detail;
      if (text) void call('tab:find', tab.id, text, { forward, findNext: true, matchCase });
    };
    window.addEventListener('aether:find-next', handler);
    return () => window.removeEventListener('aether:find-next', handler);
  }, [text, matchCase, tab.id]);
  const find = (value: string, forward = true, findNext = false) => void call('tab:find', tab.id, value, { forward, findNext, matchCase });
  return (
    <div className="flex items-center gap-2 px-3 h-10 no-drag">
      <input
        ref={inputRef}
        className="ae-input !h-7 max-w-[320px]"
        placeholder={t('Find in page')}
        aria-label={t('Find in page')}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          find(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') find(text, !e.shiftKey, true);
          if (e.key === 'Escape') close();
        }}
      />
      <span className="text-xs text-muted tabular-nums min-w-[56px]">{tab.find ? `${tab.find.activeMatchOrdinal}/${tab.find.matches}` : text ? '0/0' : ''}</span>
      <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Previous match')} onClick={() => find(text, false, true)}>
        <ChevronUp size={15} />
      </button>
      <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Next match')} onClick={() => find(text, true, true)}>
        <ChevronDown size={15} />
      </button>
      <label className="flex items-center gap-1.5 text-xs text-muted">
        <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> {t('Match case')}
      </label>
      <button className="ae-icon-btn !w-7 !h-7 ml-auto" aria-label={t('Close find bar')} onClick={close}>
        <X size={15} />
      </button>
    </div>
  );
}

/** Whole sentences, so each language can place the site name where it fits; {origin} is shown in bold. */
const PERMISSION_TEXT: Record<string, { label: string; icon: typeof Bell }> = {
  media: { label: msg('{origin} wants to use your camera and microphone'), icon: Camera },
  geolocation: { label: msg('{origin} wants to know your location'), icon: MapPin },
  notifications: { label: msg('{origin} wants to show notifications'), icon: Bell },
  'display-capture': { label: msg('{origin} wants to share your screen'), icon: MonitorUp },
  'clipboard-read': { label: msg('{origin} wants to see text and images in your clipboard'), icon: Info },
  midi: { label: msg('{origin} wants to use MIDI devices'), icon: Info },
  midiSysex: { label: msg('{origin} wants to get full control of MIDI devices'), icon: Info },
  'idle-detection': { label: msg('{origin} wants to know when you are actively using this device'), icon: Info },
  openExternal: { label: msg('{origin} wants to open an external application'), icon: Info },
  'window-management': { label: msg('{origin} wants to see all your screens and place windows on them'), icon: MonitorUp },
  hid: { label: msg('{origin} wants to connect to HID devices'), icon: Info },
  serial: { label: msg('{origin} wants to connect to serial ports'), icon: Info },
  usb: { label: msg('{origin} wants to connect to USB devices'), icon: Info },
};

function promptText(prompt: PermissionPrompt): { label: string; icon: typeof Bell } {
  // "openExternal:zoommtg": the link scheme decides which application opens, so it is named.
  if (prompt.permission.startsWith('openExternal:')) return { label: msg('{origin} wants to open a “{scheme}” link in another application'), icon: Info };
  if (prompt.permission === 'media') {
    const wantsVideo = prompt.mediaTypes.includes('video');
    const wantsAudio = prompt.mediaTypes.includes('audio');
    if (wantsVideo && !wantsAudio) return { label: msg('{origin} wants to use your camera'), icon: Camera };
    if (wantsAudio && !wantsVideo) return { label: msg('{origin} wants to use your microphone'), icon: Mic };
  }
  return PERMISSION_TEXT[prompt.permission] ?? { label: msg('{origin} wants to use "{permission}"'), icon: Info };
}

export function PermissionBar({ prompt }: { prompt: PermissionPrompt }) {
  // Screen sharing is asked every time, so it offers no "remember".
  const rememberable = prompt.permission !== 'display-capture';
  const [remember, setRemember] = useState(rememberable);
  const { t } = useT();
  const { label, icon: Icon } = promptText(prompt);
  const respond = (decision: 'allow' | 'deny') => {
    void call('permissions:respond', prompt.id, decision, remember);
    useUi.getState().set({ prompts: useUi.getState().prompts.filter((p) => p.id !== prompt.id) });
  };
  return (
    <div role="alertdialog" aria-label={t('Permission request')} className="flex items-center gap-3 px-3 h-11 no-drag">
      <Icon size={16} className="text-[var(--ae-accent)]" />
      <span className="text-[13px] truncate-1">
        {rich(t(label, { permission: prompt.permission, scheme: prompt.permission.replace(/^openExternal:/, '') }), { origin: <b>{displayUrl(prompt.origin)}</b> })}
      </span>
      {rememberable ? (
        <label className="flex items-center gap-1.5 text-xs text-muted ml-auto">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t('Remember for this site')}
        </label>
      ) : (
        <span className="ml-auto" />
      )}
      <button className="ae-btn subtle !h-7" onClick={() => respond('deny')}>
        {t('Block')}
      </button>
      <button className="ae-btn primary !h-7" onClick={() => respond('allow')}>
        {t('Allow')}
      </button>
    </div>
  );
}

const NOTICE_ICON = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle } as const;

export function Notices() {
  const notices = useUi((s) => s.notices);
  if (!notices.length) return null;
  return (
    <div className="flex items-center gap-2 no-drag" aria-live="polite">
      {notices.map((n) => {
        const Icon = NOTICE_ICON[n.kind];
        return (
          <div key={n.id} className={`flex items-center gap-1.5 text-[12px] px-2.5 h-7 rounded-full glass ${n.action ? "max-w-[560px]" : "max-w-[360px]"}`} title={n.message}>
            <Icon size={13} style={{ color: n.kind === 'error' ? 'var(--ae-danger)' : n.kind === 'warning' ? 'var(--ae-warning)' : n.kind === 'success' ? 'var(--ae-success)' : 'var(--ae-accent)' }} />
            <span className="truncate-1">{n.message}</span>
            {n.action?.id === 'stop-local-ai' ? (
              <button
                className="ae-btn !h-5 !px-2 !text-[11px] shrink-0"
                data-testid="notice-action"
                onClick={() => {
                  void call('ai:stopLocal');
                  useUi.setState((st) => ({ notices: st.notices.filter((x) => x.id !== n.id) }));
                }}
              >
                {n.action.label}
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Reminds the user how to get the interface back in modes that hide it. */
export function ExitHint({ mode }: { mode: string }) {
  const settings = useCore((s) => s.settings);
  const [visible, setVisible] = useState(true);
  const { t } = useT();
  useEffect(() => {
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 3500);
    return () => clearTimeout(timer);
  }, [mode]);
  if (!settings || !visible || !settings.fullscreen.showExitHint) return null;
  const keys = effectiveKeybindings(settings, platform);
  return (
    <div className="flex items-center justify-center gap-3 h-8 text-[12px] text-muted no-drag">
      <span>
        {rich(t('Press {esc} twice or {keys} to restore the interface'), {
          esc: <span className="ae-kbd">Esc</span>,
          keys: <span className="ae-kbd">{formatAccelerator(keys['fullscreen.exit'], platform)}</span>,
        })}
      </span>
      {keys['ui.reveal'] ? (
        <span>
          · {rich(t('{keys} shows it temporarily'), { keys: <span className="ae-kbd">{formatAccelerator(keys['ui.reveal'], platform)}</span> })}
        </span>
      ) : null}
    </div>
  );
}
