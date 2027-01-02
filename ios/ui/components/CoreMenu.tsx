/** Menus that Aether's logic builds (a tab's menu, browser modes), as a list with pages for submenus. */
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '@common/i18n';
import type { MenuEntry } from '../../core/electron/system';
import { phone } from '../native';
import { usePhone } from '../state';
import { Sheet } from './Sheet';

export function CoreMenu() {
  const menu = usePhone((s) => s.menu);
  const { t } = useT();
  const [path, setPath] = useState<MenuEntry[]>([]);
  useEffect(() => setPath([]), [menu]);
  const close = () => usePhone.getState().set({ menu: null });
  const current = path.at(-1);
  const items = current?.items ?? menu ?? [];
  return (
    <Sheet open={menu !== null} onClose={close} label={t('Menu')}>
      {current ? (
        <button className="phone-row font-semibold" onClick={() => setPath(path.slice(0, -1))}>
          <ChevronLeft size={18} /> {current.label}
        </button>
      ) : null}
      <div role="menu" className="overflow-y-auto pb-safe">
        {items.map((item, i) =>
          item.type === 'separator' ? (
            i > 0 && i < items.length - 1 ? <hr key={item.id} className="phone-line" /> : null
          ) : (
            <button
              key={item.id}
              role={item.type === 'radio' ? 'menuitemradio' : item.type === 'checkbox' ? 'menuitemcheckbox' : 'menuitem'}
              aria-checked={item.type === 'radio' || item.type === 'checkbox' ? item.checked : undefined}
              disabled={!item.enabled || (item.items !== null && item.items.length === 0)}
              className="phone-row"
              onClick={() => {
                if (item.items) {
                  setPath([...path, item]);
                  return;
                }
                close();
                phone.post('menu.pick', { id: item.id });
              }}
            >
              <span className="flex-1 min-w-0 truncate-1 text-left">{item.label}</span>
              {item.checked ? <Check size={18} className="text-[var(--ae-accent)]" /> : null}
              {item.items ? <ChevronRight size={18} className="text-muted" /> : null}
            </button>
          ),
        )}
      </div>
    </Sheet>
  );
}
