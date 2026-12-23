/**
 * Aether Studio helpers shared by the Studio page, the new tab page and the tests (Aether 2.3).
 */
import type { Appearance } from './settings';

export type BackgroundType = Appearance['background']['type'];

/** Colours a solid background accepts: hex or rgb()/rgba(). */
export const BACKGROUND_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/;
export const DEFAULT_SOLID = '#101318';

/**
 * The background patch for switching to another kind. The value always fits the new kind: a
 * colour for solid, nothing for the shader and the gradient, and the picked file for an image
 * or a video. Before 2.3, switching from a picture to Solid kept the file's id as the "colour",
 * so the Studio showed one colour while the window showed another.
 */
export function switchBackground(
  current: Appearance['background'],
  type: BackgroundType,
  picked?: { type: 'image' | 'video'; id: string } | null,
): Pick<Appearance['background'], 'type' | 'value'> | null {
  if (type === 'image' || type === 'video') {
    // A picture needs a file; without one nothing changes.
    if (!picked || !picked.id) return null;
    return { type: picked.type, value: picked.id };
  }
  if (type === 'solid') return { type, value: BACKGROUND_COLOR_RE.test(current.value) ? current.value : DEFAULT_SOLID };
  return { type, value: '' };
}

/**
 * Undo and redo for Aether Studio (Aether 2.3). Each entry is the whole appearance after a
 * change. Changes that come quickly one after another (a slider being dragged) make one entry, so
 * one undo takes the whole drag back. The history lasts while Studio is open.
 */
export interface HistoryEntry<T> {
  value: T;
  at: number;
  /** The top-level fields that changed from the entry before. */
  changed: string[];
}

export class StudioHistory<T extends Record<string, unknown>> {
  private entries: HistoryEntry<T>[] = [];
  private index = -1;

  constructor(
    private readonly mergeWithinMs = 700,
    private readonly limit = 100,
  ) {}

  /** Records the value now shown. Returns false when it is what the current entry already holds. */
  record(value: T, now: number): boolean {
    const current = this.entries[this.index];
    if (current && sameJson(current.value, value)) return false;
    const changed = current ? changedKeys(current.value, value) : [];
    // A redo is lost once something new is changed, as in any editor.
    this.entries = this.entries.slice(0, this.index + 1);
    const last = this.entries[this.entries.length - 1];
    const prev = this.entries[this.entries.length - 2];
    if (last && prev && now - last.at < this.mergeWithinMs && sameKeys(last.changed, changed)) {
      // The same control again within a moment: one step, from before the first move.
      this.entries[this.entries.length - 1] = { value, at: now, changed: changedKeys(prev.value, value) };
    } else {
      this.entries.push({ value, at: now, changed });
    }
    if (this.entries.length > this.limit) this.entries.splice(0, this.entries.length - this.limit);
    this.index = this.entries.length - 1;
    return true;
  }

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.entries.length - 1;
  }

  /** The value to go back to, or null. The caller applies it; recording it again is ignored. */
  undo(): T | null {
    if (!this.canUndo) return null;
    this.index--;
    return this.entries[this.index]!.value;
  }

  redo(): T | null {
    if (!this.canRedo) return null;
    this.index++;
    return this.entries[this.index]!.value;
  }

  /** Jumps to an entry of the list (the history panel). */
  goTo(i: number): T | null {
    if (i < 0 || i >= this.entries.length) return null;
    this.index = i;
    return this.entries[i]!.value;
  }

  list(): { at: number; changed: string[]; current: boolean }[] {
    return this.entries.map((e, i) => ({ at: e.at, changed: e.changed, current: i === this.index }));
  }
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameKeys(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((k, i) => k === b[i]);
}

export function changedKeys(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !sameJson(a[k], b[k])).sort();
}

/** Toolbar buttons that always stay: without them the browser has no way to a page or to the menu. */
export const REQUIRED_TOOLBAR_ITEMS = ['address', 'menu'] as const;

/**
 * The toolbar with its required buttons put back where they belong (address in the middle, the
 * menu at the end) if a change, an imported look or a saved file left them out.
 */
export function withRequiredToolbarItems<T extends string>(items: readonly T[]): T[] {
  const out = [...new Set(items)];
  if (!out.includes('address' as T)) out.splice(Math.min(3, out.length), 0, 'address' as T);
  if (!out.includes('menu' as T)) out.push('menu' as T);
  return out;
}
