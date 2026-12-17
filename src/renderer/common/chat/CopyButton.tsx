import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useT } from '../i18n';

/** Copies text to the clipboard and says so for a moment. */
export function CopyButton({ text, label, className = '' }: { text: string; label?: string; className?: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`flex items-center gap-1 text-[11px] text-muted hover:text-[var(--ae-text)] ${className}`}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? <Check size={11} /> : <Copy size={11} />} {done ? t('Copied') : (label ?? t('Copy'))}
    </button>
  );
}
