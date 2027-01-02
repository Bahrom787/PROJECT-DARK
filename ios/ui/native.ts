/**
 * What only the phone has: messages between this page and the app around it, next to the
 * ordinary bridge (window.aether) that it shares with the desktop interface.
 */
import type { MenuEntry } from '../core/electron/system';

export type PhoneMessage =
  /** A menu of Aether's logic (a tab's, the modes, the application menu) to show as a sheet. */
  | { type: 'menu'; items: MenuEntry[] }
  /** "Inspect" in a page's menu: Dev Studio is what a phone has for it. */
  | { type: 'devtools' }
  /** The user touched a page. */
  | { type: 'touched' }
  /** Open the screen for typing an address (from a Shortcut, a widget or a keyboard). */
  | { type: 'address' };

export interface PhoneBridge {
  post(name: 'menu.pick' | 'desktopSite' | 'share' | 'haptic' | 'paste', args?: Record<string, unknown>): void;
  on(listener: (message: PhoneMessage) => void): () => void;
}

declare global {
  interface Window {
    aetherPhone?: PhoneBridge;
  }
}

/** Absent only when this page is looked at outside the app, during development. */
export const phone: PhoneBridge = window.aetherPhone ?? { post: () => undefined, on: () => () => undefined };
