/** An item of a menu that Aether's logic made, as the interface and Swift get it. */
export interface MenuEntry {
  id: number;
  label: string;
  type: string;
  /** What iOS itself does with the selection of a page (copy, paste). */
  role: string | null;
  enabled: boolean;
  checked: boolean;
  items: MenuEntry[] | null;
}
