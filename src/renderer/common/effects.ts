/**
 * The visual effects quality in use right now, for any renderer that shows Aether's look.
 */
import { useSyncExternalStore } from 'react';
import { resolveEffects, type EffectsDecision } from '@shared/performance';
import { useCore } from './store';

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
  );
}

export interface EffectsState extends EffectsDecision {
  reducedMotion: boolean;
}

export function useEffects(): EffectsState {
  const performance = useCore((s) => s.settings?.performance);
  const reduceMotionSetting = useCore((s) => Boolean(s.settings?.appearance.reduceMotion || s.settings?.appearance.animationSpeed === 0));
  const onBattery = useCore((s) => s.snapshot?.window.onBattery ?? false);
  const softwareGraphics = useCore((s) => s.snapshot?.window.softwareGraphics ?? false);
  const reducedTransparency = useMediaQuery('(prefers-reduced-transparency: reduce)');
  const systemReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const reducedMotion = reduceMotionSetting || systemReducedMotion;
  if (!performance) return { quality: 'high', reason: '', reducedMotion };
  return { ...resolveEffects(performance, { onBattery, reducedTransparency, reducedMotion, softwareGraphics }), reducedMotion };
}
