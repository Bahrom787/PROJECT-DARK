/**
 * Shared live state for the browser UI and internal pages: the browser snapshot, settings and
 * the OS colour scheme, kept in sync with the main process through push events.
 */
import { create } from 'zustand';
import type { BrowserSnapshot, Workspace } from '@shared/types';
import type { Settings, SettingsPatch } from '@shared/settings';
import { call, on } from './api';

interface CoreState {
  snapshot: BrowserSnapshot | null;
  settings: Settings | null;
  systemDark: boolean;
  ready: boolean;
  /** The tab showing this internal page; null in the browser UI and outside tabs. */
  ownTabId: string | null;
  updateSettings: (patch: SettingsPatch) => Promise<void>;
  replaceSection: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>;
}

export const useCore = create<CoreState>((set) => ({
  snapshot: null,
  settings: null,
  systemDark: true,
  ready: false,
  ownTabId: null,
  updateSettings: async (patch) => {
    const next = await call('settings:update', patch);
    set({ settings: next });
  },
  replaceSection: async (key, value) => {
    const next = await call('settings:replaceSection', key, value);
    set({ settings: next });
  },
}));

let started = false;

export function startCoreSync(): void {
  if (started) return;
  started = true;
  on('state', (snapshot) => useCore.setState({ snapshot }));
  on('settings', (settings) => useCore.setState({ settings }));
  on('system:theme', (systemDark) => useCore.setState({ systemDark }));
  void Promise.all([call('state:get'), call('settings:get'), call('settings:systemDark')]).then(([snapshot, settings, systemDark]) =>
    useCore.setState({ snapshot, settings, systemDark, ready: true }),
  );
  void call('page:ownTab').then(
    (ownTabId) => useCore.setState({ ownTabId }),
    () => undefined,
  );
}

/**
 * The workspace this surface belongs to: an internal page's own tab's workspace (a background
 * tab or split pane may be in another one), otherwise the workspace on screen.
 */
export function useOwnWorkspace(): Workspace | null {
  return useCore((s) => {
    const snap = s.snapshot;
    if (!snap) return null;
    const own = s.ownTabId ? snap.tabs.find((t) => t.id === s.ownTabId)?.workspaceId : undefined;
    return snap.workspaces.find((w) => w.id === (own ?? snap.activeWorkspaceId)) ?? null;
  });
}

export function useSettings(): Settings | null {
  return useCore((s) => s.settings);
}
