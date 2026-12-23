/** Shows which mode Smart Model Routing used for an answer (Aether 2.3). */
import { findMode } from '@shared/ai-modes';
import { useT } from '../i18n';
import { useCore } from '../store';

export function RoutedNote({ mode }: { mode: string | undefined }) {
  const { t } = useT();
  const custom = useCore((s) => s.settings?.ai.customModes);
  if (!mode) return null;
  const m = findMode(mode, custom);
  return (
    <div className="text-[11px] text-muted mt-1" data-testid="ai-routed">
      {t('Smart routing chose the {mode} mode', { mode: m.custom ? m.name : t(m.name) })}
    </div>
  );
}
