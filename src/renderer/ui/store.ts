/**
 * Browser UI state that only lives in the window (open panels, prompts, notices).
 */
import { create } from 'zustand';
import type { AppNotice, DownloadInfo, PermissionPrompt } from '@shared/types';
import type { ContextAction } from '@shared/ipc';
import { resolveLocale, translator, type Translator } from '@shared/i18n';
import { call, on } from '@common/api';
import { useCore } from '@common/store';

export type SidePanel = 'ai' | 'devmode' | 'downloads' | 'media' | 'widgets' | null;

interface UiState {
  /** Aether 2.3: the AI Tab Organizer dialog. */
  organizerOpen: boolean;
  paletteOpen: boolean;
  paletteQuery: string;
  sidePanel: SidePanel;
  findOpen: boolean;
  /** Text the find bar starts with (set when a text search in open tabs picks a page). */
  findText: string;
  revealed: boolean;
  addressFocus: number;
  sidebarCollapsed: boolean;
  maximizedPane: string | null;
  /** The floating extensions panel (a native view drawn over the page). */
  extensionsOpen: boolean;
  /** Number of open surfaces that need to draw over the page area. */
  overlays: number;
  overlayImage: string | null;
  prompts: PermissionPrompt[];
  downloads: DownloadInfo[];
  notices: AppNotice[];
  /** Requests Aether Shield blocked on each tab's page. */
  shieldCounts: Record<string, number>;
  pendingAiText: ContextAction | null;
  /** The AI HUD shows over the page. */
  hudVisible: boolean;
  /** Counts chats moved to the side panel from the HUD or the AI page (AiPanel takes them). */
  aiHandoff: number;
  set: (patch: Partial<Omit<UiState, 'set'>>) => void;
  togglePanel: (panel: Exclude<SidePanel, null>) => void;
  notify: (kind: AppNotice['kind'], message: string, action?: AppNotice['action']) => void;
}

export const useUi = create<UiState>((set, get) => ({
  organizerOpen: false,
  paletteOpen: false,
  paletteQuery: '',
  sidePanel: null,
  findOpen: false,
  findText: '',
  revealed: false,
  addressFocus: 0,
  sidebarCollapsed: false,
  maximizedPane: null,
  extensionsOpen: false,
  overlays: 0,
  overlayImage: null,
  prompts: [],
  downloads: [],
  notices: [],
  shieldCounts: {},
  pendingAiText: null,
  hudVisible: false,
  aiHandoff: 0,
  set: (patch) => set(patch),
  togglePanel: (panel) => set({ sidePanel: get().sidePanel === panel ? null : panel }),
  notify: (kind, message, action) => {
    const id = Math.random().toString(36).slice(2);
    set({ notices: [...get().notices, { id, kind, message, ...(action ? { action } : {}) }].slice(-3) });
    // A notice with a button stays long enough to be read and pressed.
    setTimeout(() => set({ notices: get().notices.filter((n) => n.id !== id) }), action ? 15000 : 4500);
  },
}));

/** t() and tp() for code outside components (notices, clipboard helpers), in the current interface language. */
export function uiTranslator(): Translator {
  const core = useCore.getState();
  return translator(resolveLocale(core.settings?.language, core.snapshot?.window.systemLanguages ?? navigator.languages));
}

let overlayRequest = 0;

/** Hides the page views (showing a still image of the page) while something overlaps them. */
export function pushOverlay(): () => void {
  const state = useUi.getState();
  const next = state.overlays + 1;
  state.set({ overlays: next });
  if (next === 1) {
    const request = ++overlayRequest;
    void call('views:overlay', true).then((image) => {
      if (request === overlayRequest && useUi.getState().overlays > 0) useUi.getState().set({ overlayImage: image });
    });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = Math.max(0, useUi.getState().overlays - 1);
    useUi.getState().set({ overlays: remaining });
    if (remaining === 0) {
      overlayRequest++;
      useUi.getState().set({ overlayImage: null });
      void call('views:overlay', false);
    }
  };
}

export function startUiSync(): void {
  on('ui:revealed', (revealed) => useUi.getState().set({ revealed }));
  on('permission:prompt', (prompt) => useUi.getState().set({ prompts: [...useUi.getState().prompts.filter((p) => p.id !== prompt.id), prompt] }));
  on('permission:resolved', (id) => useUi.getState().set({ prompts: useUi.getState().prompts.filter((p) => p.id !== id) }));
  on('downloads', (downloads) => useUi.getState().set({ downloads }));
  void call('downloads:list').then((downloads) => useUi.getState().set({ downloads }));
  on('ext:panelClosed', () => useUi.getState().set({ extensionsOpen: false }));
  on('ext:showPanel', () => useUi.getState().set({ extensionsOpen: true, paletteOpen: false }));
  on('notice', (notice) => useUi.getState().notify(notice.kind, notice.message, notice.action));
  on('shield:counts', (shieldCounts) => useUi.getState().set({ shieldCounts }));
  on('download:started', (d) => {
    const { t } = uiTranslator();
    useUi.getState().notify('info', t('Downloading {filename}', { filename: d.filename }));
  });
  on('context:action', (action) => useUi.getState().set({ sidePanel: 'ai', pendingAiText: action }));
  on('hud:state', (state) => useUi.getState().set({ hudVisible: state.visible }));
  on('ai:handoff', () => useUi.getState().set({ sidePanel: 'ai', aiHandoff: useUi.getState().aiHandoff + 1 }));
}
