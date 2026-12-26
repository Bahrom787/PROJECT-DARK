/** A button that records a keyboard shortcut (Settings → Mouse & keyboard, AI Screen Assistant). */
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { acceleratorFromInput, formatAccelerator } from '@shared/commands';
import { call, platform } from '@common/api';
import { useT } from '@common/i18n';

export function ShortcutRecorder({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [recording, setRecording] = useState(false);
  const { t } = useT();
  useEffect(() => {
    if (!recording) return;
    void call('shortcuts:recording', true);
    return () => void call('shortcuts:recording', false);
  }, [recording]);
  return (
    <div className="flex items-center gap-1.5">
      <button
        className={`ae-btn !h-8 min-w-[130px] ${recording ? 'primary' : 'subtle'}`}
        onClick={() => setRecording(!recording)}
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          if (!recording) return;
          e.preventDefault();
          if (e.key === 'Escape') {
            setRecording(false);
            return;
          }
          const accel = acceleratorFromInput({ key: e.key, code: e.code, control: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey }, platform);
          if (accel) {
            onChange(accel);
            setRecording(false);
          }
        }}
      >
        {recording ? t('Press keys…') : value ? formatAccelerator(value, platform) : t('Not set')}
      </button>
      {value ? (
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Clear shortcut')} onClick={() => onChange(null)}>
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
  );
}
