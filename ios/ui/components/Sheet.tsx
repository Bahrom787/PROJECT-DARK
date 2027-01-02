/** A sheet from the bottom of the screen. It closes by pulling it down, by its button or by a tap beside it. */
import { X } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import type { ReactNode } from 'react';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { motionDuration } from '@common/theme';
import { useOverlay } from '../../../src/renderer/ui/hooks';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Shown with a title and a close button; without it the content draws its own top. */
  title?: string;
  /** As tall as the screen allows, for lists and panels. */
  tall?: boolean;
  children: ReactNode;
}

function Body({ onClose, label, title, tall, children }: Omit<SheetProps, 'open'>) {
  const { t } = useT();
  const settings = useCore((s) => s.settings);
  const controls = useDragControls();
  const duration = motionDuration(settings, 0.24);
  useOverlay(true);
  return (
    <div className="fixed inset-0 z-[90] flex flex-col justify-end">
      <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration }} onClick={onClose} aria-hidden />
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`phone-sheet relative flex flex-col ${tall ? 'phone-sheet-tall' : ''}`}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration, ease: [0.2, 0.8, 0.2, 1] }}
        drag="y"
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        onDragEnd={(_e, info) => {
          if (info.offset.y > 110 || info.velocity.y > 600) onClose();
        }}
      >
        <div className="phone-grip" onPointerDown={(e) => controls.start(e)}>
          <span />
        </div>
        {title ? (
          <header className="flex items-center px-4 pb-2" onPointerDown={(e) => controls.start(e)}>
            <h2 className="flex-1 text-[17px] font-semibold truncate-1">{title}</h2>
            <button className="ae-icon-btn phone-round" aria-label={t('Close')} onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>
              <X />
            </button>
          </header>
        ) : null}
        <div className="flex-1 min-h-0 flex flex-col">{children}</div>
      </motion.section>
    </div>
  );
}

export function Sheet({ open, ...rest }: SheetProps) {
  return <AnimatePresence>{open ? <Body key={rest.label} {...rest} /> : null}</AnimatePresence>;
}
