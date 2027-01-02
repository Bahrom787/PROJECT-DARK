import { create } from 'zustand';
import type { MenuEntry } from '../core/electron/system';

export type Sheet = 'tabs' | 'menu' | 'address' | null;

interface PhoneState {
  sheet: Sheet;
  /** A menu from Aether's logic, shown above everything else. */
  menu: MenuEntry[] | null;
  /** Pages shown as for a computer, by tab. */
  desktopSites: Record<string, boolean>;
  open: (sheet: Sheet) => void;
  set: (patch: Partial<PhoneState>) => void;
}

export const usePhone = create<PhoneState>((set) => ({
  sheet: null,
  menu: null,
  desktopSites: {},
  open: (sheet) => set({ sheet }),
  set: (patch) => set(patch),
}));
