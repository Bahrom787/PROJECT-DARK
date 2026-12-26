/**
 * Shared live state for the browser UI and internal pages: the browser snapshot, settings and
 * the OS colour scheme, kept in sync with the main process through push events.
 */
import { create } from 'zustand';
import type { BrowserSnapshot, Workspace } from '@shared/types';
import { applySettingsPatch, settingsSchema, type Settings, type SettingsPatch } from '@shared/settings';
import { SettingsQueue } from '@shared/settings-queue';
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

/**
 * Every settings change from this page goes through one queue: in order, merged while one is on
 * its way, and shown at once (see shared/settings-queue.ts).
 */
const queue = new SettingsQueue<Settings>({
  send: (op) => (op.kind === 'patch' ? call('settings:update', op.patch) : call('settings:replaceSection', op.key, op.value as never)),
  apply: (s, op) => (op.kind === 'patch' ? applySettingsPatch(s, op.patch) : settingsSchema.parse({ ...s, [op.key]: op.value })),
  publish: (settings) => useCore.setState({ settings }),
});

export const useCore = create<CoreState>(() => ({
  snapshot: null,
  settings: null,
  systemDark: true,
  ready: false,
  ownTabId: null,
  updateSettings: (patch) => queue.patch(patch),
  replaceSection: (key, value) => queue.replace(key, value),
}));

let started = false;

export function startCoreSync(): void {
  if (started) return;
  started = true;
  on('state', (snapshot) => useCore.setState({ snapshot }));
  on('settings', (settings) => queue.received(settings));
  on('system:theme', (systemDark) => useCore.setState({ systemDark }));
  void Promise.all([call('state:get'), call('settings:get'), call('settings:systemDark')]).then(([snapshot, settings, systemDark]) => {
    useCore.setState({ snapshot, systemDark, ready: true });
    queue.received(settings);
  });
  void call('page:ownTab').then(
    (ownTabId) => useCore.setState({ ownTabId }),
    () => undefined,
  );
}

/**
 * Only the settings and the colour scheme, for a surface that has no business knowing the open
 * tabs (the screen assistant's window).
 */
export function startSettingsSync(): void {
  if (started) return;
  started = true;
  on('settings', (settings) => queue.received(settings));
  on('system:theme', (systemDark) => useCore.setState({ systemDark }));
  void Promise.all([call('settings:get'), call('settings:systemDark')]).then(([settings, systemDark]) => {
    useCore.setState({ systemDark, ready: true });
    queue.received(settings);
  });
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
