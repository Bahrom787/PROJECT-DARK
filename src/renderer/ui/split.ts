import type { SplitMode } from '@shared/types';
import { call } from '@common/api';
import { activeTabOf, splitOf } from './hooks';

/** Opens a split with the active tab and the most recently used other tab, or closes it. */
export async function toggleSplit(mode: SplitMode = 'horizontal'): Promise<void> {
  // Asked for now: what the window last heard can be a moment old, and a tab opened just before
  // would then be left out of its own split, which "Close split view" could not close.
  const snapshot = await call('state:get');
  const active = activeTabOf(snapshot);
  if (!active) return;
  const existing = splitOf(snapshot, active.id);
  if (existing) {
    await call('split:remove', existing.id);
    return;
  }
  const candidates = snapshot.tabs
    .filter((t) => t.workspaceId === active.workspaceId && t.id !== active.id && !splitOf(snapshot, t.id))
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  const other = candidates[0]?.id ?? (await call('tab:create', { activate: false, afterTabId: active.id }));
  await call('split:create', [active.id, other], mode);
}
