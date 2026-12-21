/**
 * Interface modes. Three separate things exist and are kept apart on purpose:
 *  1. Window fullscreen  – the OS window covers the screen (F11 / Ctrl+Cmd+F).
 *  2. Page fullscreen    – a web page called requestFullscreen() (video players).
 *  3. Interface mode     – how much browser UI is shown (standard, compact, immersive...).
 * Interface modes work both inside and outside window fullscreen.
 * Mode titles, descriptions and preset names are English, marked with msg(); show them with t().
 */
import { msg } from './i18n';

export type UiMode = 'standard' | 'compact' | 'immersive' | 'pure' | 'custom';

export const UI_MODES: { id: UiMode; title: string; description: string }[] = [
  { id: 'standard', title: msg('Standard'), description: msg('All panels visible.') },
  { id: 'compact', title: msg('Compact'), description: msg('Slim tabs, toolbar and sidebar.') },
  { id: 'immersive', title: msg('Immersive'), description: msg('Panels hide and appear at the screen edge or on a hotkey.') },
  { id: 'pure', title: msg('Pure fullscreen'), description: msg('Only the page. Press the reveal hotkey to see controls.') },
  { id: 'custom', title: msg('Custom'), description: msg('Your own preset of visible panels.') },
];

export type RevealAnimation = 'slide' | 'fade' | 'scale' | 'none';
export type PanelEdge = 'top' | 'bottom' | 'left' | 'right';

export interface FullscreenPreset {
  id: string;
  name: string;
  showTabs: boolean;
  showAddressBar: boolean;
  showSidebar: boolean;
  showBookmarksBar: boolean;
  /** Hide panels until the cursor reaches a sensitive edge or the reveal hotkey is pressed. */
  autoHide: boolean;
  /** Panels float above the page as detached cards instead of docking. */
  floating: boolean;
  /** 0.3 – 1 */
  panelOpacity: number;
  /** Milliseconds the cursor must stay at the edge before panels appear. */
  revealDelay: number;
  /** Width of the sensitive screen edge in pixels. */
  sensitivity: number;
  animation: RevealAnimation;
  /** Which screen edges reveal the panels. */
  revealEdges: PanelEdge[];
  /** Also switch the window into OS fullscreen when this preset is applied. */
  enterWindowFullscreen: boolean;
  /** Optional accelerator that applies this preset. */
  hotkey: string | null;
}

export const DEFAULT_PRESETS: FullscreenPreset[] = [
  {
    id: 'reading',
    name: msg('Reading'),
    showTabs: false,
    showAddressBar: true,
    showSidebar: false,
    showBookmarksBar: false,
    autoHide: true,
    floating: true,
    panelOpacity: 0.85,
    revealDelay: 250,
    sensitivity: 6,
    animation: 'slide',
    revealEdges: ['top'],
    enterWindowFullscreen: false,
    hotkey: null,
  },
  {
    id: 'focus-coding',
    name: msg('Focus coding'),
    showTabs: true,
    showAddressBar: true,
    showSidebar: false,
    showBookmarksBar: false,
    autoHide: false,
    floating: false,
    panelOpacity: 1,
    revealDelay: 200,
    sensitivity: 4,
    animation: 'fade',
    revealEdges: ['top', 'left'],
    enterWindowFullscreen: true,
    hotkey: null,
  },
];

export interface ChromeVisibility {
  tabs: boolean;
  addressBar: boolean;
  sidebar: boolean;
  bookmarksBar: boolean;
  compact: boolean;
  floating: boolean;
  /** Panels are hidden until revealed. */
  autoHide: boolean;
  opacity: number;
}

export interface UserChromePrefs {
  sidebarVisible: boolean;
  bookmarksBarVisible: boolean;
  /** Whether the layout keeps tabs in the sidebar (vertical) instead of a strip. */
  verticalTabs: boolean;
  /** Opacity of floating panels in Immersive and Pure modes (0.3 – 1); presets have their own. */
  panelOpacity?: number;
}

export function chromeVisibility(
  mode: UiMode,
  prefs: UserChromePrefs,
  preset: FullscreenPreset | null,
  revealed: boolean,
): ChromeVisibility {
  const base: ChromeVisibility = {
    tabs: true,
    addressBar: true,
    sidebar: prefs.sidebarVisible || prefs.verticalTabs,
    bookmarksBar: prefs.bookmarksBarVisible,
    compact: false,
    floating: false,
    autoHide: false,
    opacity: 1,
  };
  switch (mode) {
    case 'standard':
      return base;
    case 'compact':
      return { ...base, compact: true, bookmarksBar: false };
    case 'immersive':
      return revealed
        ? { ...base, floating: true, autoHide: true, bookmarksBar: false, opacity: prefs.panelOpacity ?? 1 }
        : { ...base, tabs: false, addressBar: false, sidebar: false, bookmarksBar: false, autoHide: true, floating: true };
    case 'pure':
      return revealed
        ? { ...base, sidebar: false, bookmarksBar: false, floating: true, autoHide: true, compact: true, opacity: prefs.panelOpacity ?? 1 }
        : { ...base, tabs: false, addressBar: false, sidebar: false, bookmarksBar: false, autoHide: true, floating: true };
    case 'custom': {
      const p = preset ?? (DEFAULT_PRESETS[0] as FullscreenPreset);
      const visible = !p.autoHide || revealed;
      return {
        tabs: visible && p.showTabs,
        addressBar: visible && p.showAddressBar,
        sidebar: visible && p.showSidebar,
        bookmarksBar: visible && p.showBookmarksBar,
        compact: false,
        floating: p.floating,
        autoHide: p.autoHide,
        opacity: p.panelOpacity,
      };
    }
  }
}

/** Edge reveal configuration for the current mode, consumed by the main-process edge watcher. */
export interface EdgeWatchConfig {
  enabled: boolean;
  edges: PanelEdge[];
  sensitivity: number;
  delay: number;
}

export function edgeWatchConfig(mode: UiMode, preset: FullscreenPreset | null, sensitivity: number, delay: number, sidebarSide: 'left' | 'right' = 'left'): EdgeWatchConfig {
  // The tabs and address bar come from the top, the sidebar from its own side.
  if (mode === 'immersive') return { enabled: true, edges: ['top', sidebarSide], sensitivity, delay };
  if (mode === 'custom' && preset?.autoHide) {
    return { enabled: true, edges: preset.revealEdges, sensitivity: preset.sensitivity, delay: preset.revealDelay };
  }
  // Pure mode intentionally ignores the edges so the page can use the whole screen; the reveal
  // hotkey and the always-available exit shortcut still work.
  return { enabled: false, edges: [], sensitivity, delay };
}

export function isEdgeHit(
  cursor: { x: number; y: number },
  bounds: { x: number; y: number; width: number; height: number },
  edges: PanelEdge[],
  sensitivity: number,
): boolean {
  const inside =
    cursor.x >= bounds.x && cursor.x <= bounds.x + bounds.width && cursor.y >= bounds.y && cursor.y <= bounds.y + bounds.height;
  if (!inside) return false;
  const s = Math.max(1, sensitivity);
  return edges.some((edge) => {
    switch (edge) {
      case 'top':
        return cursor.y - bounds.y <= s;
      case 'bottom':
        return bounds.y + bounds.height - cursor.y <= s;
      case 'left':
        return cursor.x - bounds.x <= s;
      case 'right':
        return bounds.x + bounds.width - cursor.x <= s;
    }
  });
}
