/** The screen for typing an address or a search, with Aether's own suggestions and pinned sites. */
import { AppWindow, ArrowUpLeft, Bookmark, Clock, Globe, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { quickLabel, sameSite } from '@shared/quick-access';
import type { SuggestionItem, TabState } from '@shared/types';
import { displayUrl } from '@shared/url';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useOverlay, useSnapshot } from '../../../src/renderer/ui/hooks';
import { usePhone } from '../state';

const KIND_ICON = { history: Clock, bookmark: Bookmark, search: Search, url: Globe, tab: AppWindow } as const;

function shownAddress(tab: TabState | null): string {
  if (!tab || tab.url.startsWith('aether://newtab')) return '';
  if (tab.url.startsWith('aether://error') && tab.error?.url) return tab.error.url;
  return tab.url;
}

function Pinned({ onDone }: { onDone: () => void }) {
  const quick = useCore((s) => s.settings?.quickAccess);
  const snapshot = useSnapshot();
  if (!quick?.enabled || !quick.items.length) return null;
  return (
    <div className="grid grid-cols-5 gap-3 px-4 py-4">
      {quick.items.slice(0, 15).map((item) => {
        const favicon = item.icon ? null : (snapshot?.tabs.find((x) => x.favicon && sameSite(x.url, item.url))?.favicon ?? null);
        return (
          <button
            key={item.id}
            className="flex flex-col items-center gap-1.5 min-w-0"
            onClick={() => {
              onDone();
              void call('quick:open', item.id);
            }}
          >
            <span className="w-12 h-12 rounded-2xl grid place-items-center text-[17px] font-semibold overflow-hidden" style={{ background: item.color ?? 'var(--ae-raised)', color: item.color ? '#fff' : 'var(--ae-text)' }}>
              {favicon ? <img src={favicon} alt="" width={26} height={26} className="rounded-[6px]" /> : quickLabel(item)}
            </span>
            <span className="text-[11px] text-muted truncate-1 max-w-full">{item.title}</span>
          </button>
        );
      })}
    </div>
  );
}

function Panel({ tab }: { tab: TabState | null }) {
  const { t } = useT();
  const shown = shownAddress(tab);
  const [value, setValue] = useState(shown);
  const [items, setItems] = useState<SuggestionItem[]>([]);
  const input = useRef<HTMLInputElement | null>(null);
  const close = () => usePhone.getState().open(null);
  useOverlay(true);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useEffect(() => {
    const text = value.trim();
    if (!text || text === shown) {
      setItems([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => void call('omnibox:suggest', text).then((found) => live && setItems(found)), 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value, shown]);
  const open = (item?: SuggestionItem) => {
    const text = item ? item.url : value;
    if (!text.trim()) return;
    close();
    if (item?.kind === 'tab' && item.tabId) void call('tab:activate', item.tabId);
    else void call('tab:navigate', tab?.id ?? null, text);
  };
  return (
    <div className="fixed inset-0 z-[95] flex flex-col phone-screen" role="dialog" aria-modal="true" aria-label={t('Search or enter address')}>
      <form
        className="flex items-center gap-2 px-3 pt-safe-2 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          open();
        }}
      >
        <div className="flex-1 min-w-0 flex items-center gap-2 h-12 px-4 rounded-full bg-ae-raised" data-contour="address">
          <Search size={18} className="text-muted flex-none" />
          <input
            ref={input}
            className="flex-1 min-w-0 bg-transparent outline-none text-[17px]"
            placeholder={t('Search or enter address')}
            aria-label={t('Address and search bar')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            enterKeyHint="go"
            inputMode="web-search"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
          />
          {value ? (
            <button type="button" className="ae-icon-btn phone-round !w-7 !h-7" aria-label={t('Clear')} onClick={() => (setValue(''), input.current?.focus())}>
              <X />
            </button>
          ) : null}
        </div>
        <button type="button" className="ae-btn text-[16px] !px-1" onClick={close}>
          {t('Cancel')}
        </button>
      </form>
      <div className="flex-1 min-h-0 overflow-y-auto pb-safe" role="listbox" aria-label={t('Suggestions')}>
        {items.length === 0 ? <Pinned onDone={close} /> : null}
        {items.map((item, i) => {
          const Icon = KIND_ICON[item.kind];
          return (
            <div key={`${item.kind}-${item.url}-${i}`} className="phone-row !py-0 !pr-1" role="option" aria-selected={false}>
              <button className="flex-1 min-w-0 flex items-center gap-3 h-14 text-left" onClick={() => open(item)}>
                <Icon size={18} className="text-muted flex-none" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate-1">{item.title || item.url}</span>
                  <span className="block truncate-1 text-[12px] text-muted">{item.kind === 'search' ? t('Search') : item.kind === 'tab' ? t('Switch to tab') : displayUrl(item.url)}</span>
                </span>
              </button>
              {item.kind !== 'tab' ? (
                <button className="ae-icon-btn !w-11 !h-11 text-muted" aria-label={t('Edit before opening')} onClick={() => (setValue(item.kind === 'search' ? item.title : item.url), input.current?.focus())}>
                  <ArrowUpLeft />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AddressSheet({ tab }: { tab: TabState | null }) {
  const open = usePhone((s) => s.sheet === 'address');
  return open ? <Panel key={tab?.id ?? 'none'} tab={tab} /> : null;
}
