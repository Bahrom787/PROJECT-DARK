import { useCore } from './store';

/**
 * How often a widget with live figures refreshes: as asked ("live"), five times slower ("slow",
 * also under Lite Mode), or not at all after the first reading ("paused", used by Gaming).
 */
export function useWidgetInterval(liveMs: number): number | null {
  const updates = useCore((s) => s.settings?.performance.widgetUpdates ?? 'live');
  const lite = useCore((s) => s.settings?.performance.lite ?? false);
  if (updates === 'paused') return null;
  return updates === 'slow' || lite ? liveMs * 5 : liveMs;
}
