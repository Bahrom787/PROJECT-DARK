/** Aether 2.3: Aether Studio 2.0 (undo, redo, history, navigation that always stays). */
import { describe, expect, it } from 'vitest';
import { StudioHistory, changedKeys, withRequiredToolbarItems } from '@shared/studio';
import { applySettingsPatch, defaultSettings, settingsSchema } from '@shared/settings';

describe('Studio history', () => {
  it('a slider drag is one step; undo and redo walk the steps', () => {
    const h = new StudioHistory<Record<string, unknown>>(700);
    h.record({ blur: 10, radius: 8 }, 0);
    h.record({ blur: 11, radius: 8 }, 1000);
    h.record({ blur: 14, radius: 8 }, 1100);
    h.record({ blur: 20, radius: 8 }, 1200);
    h.record({ blur: 20, radius: 12 }, 5000);
    expect(h.list().map((e) => e.changed)).toEqual([[], ['blur'], ['radius']]);
    expect(h.undo()).toEqual({ blur: 20, radius: 8 });
    expect(h.undo()).toEqual({ blur: 10, radius: 8 });
    expect(h.canUndo).toBe(false);
    // Applying the undone value records nothing new.
    expect(h.record({ blur: 10, radius: 8 }, 6000)).toBe(false);
    expect(h.redo()).toEqual({ blur: 20, radius: 8 });
    // A new change after an undo drops what could have been redone.
    h.record({ blur: 20, radius: 3 }, 9000);
    expect(h.canRedo).toBe(false);
    expect(h.list()).toHaveLength(3);
  });
  it('keeps at most the limit and can jump to an entry', () => {
    const h = new StudioHistory<Record<string, unknown>>(0, 5);
    for (let i = 0; i < 9; i++) h.record({ v: i }, i * 1000);
    expect(h.list()).toHaveLength(5);
    expect(h.goTo(0)).toEqual({ v: 4 });
    expect(h.goTo(99)).toBeNull();
    expect(changedKeys({ a: 1, b: [1] }, { a: 1, b: [2], c: 0 })).toEqual(['b', 'c']);
  });
});

describe('navigation always stays', () => {
  it('puts the address bar and the menu back', () => {
    expect(withRequiredToolbarItems(['back', 'reload'])).toEqual(['back', 'reload', 'address', 'menu']);
    expect(withRequiredToolbarItems(['address', 'menu', 'back'])).toEqual(['address', 'menu', 'back']);
  });
  it('no saved, imported or patched toolbar can lose them', () => {
    const s = applySettingsPatch(defaultSettings(), { appearance: { toolbarItems: ['back'] } });
    expect(s.appearance.toolbarItems).toContain('address');
    expect(s.appearance.toolbarItems).toContain('menu');
    const parsed = settingsSchema.parse({ ...defaultSettings(), appearance: { ...defaultSettings().appearance, toolbarItems: [] } });
    expect(parsed.appearance.toolbarItems).toEqual(['address', 'menu']);
  });
});
