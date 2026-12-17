import { Minus, Square, X } from 'lucide-react';
import { call } from '@common/api';
import { useT } from '@common/i18n';

/** Custom window buttons, used when the user moves them away from the native position. */
export function WindowControls() {
  const { t } = useT();
  return (
    <div className="flex items-center gap-1 no-drag">
      <button className="ae-icon-btn" aria-label={t('Minimize')} onClick={() => void call('window:minimize')}>
        <Minus />
      </button>
      <button className="ae-icon-btn" aria-label={t('Maximize')} onClick={() => void call('window:toggleMaximize')}>
        <Square className="scale-75" />
      </button>
      <button className="ae-icon-btn hover:!bg-[var(--ae-danger)] hover:!text-white" aria-label={t('Close')} onClick={() => void call('window:close')}>
        <X />
      </button>
    </div>
  );
}
