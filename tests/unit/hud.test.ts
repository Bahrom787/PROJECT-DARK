/**
 * Aether 2.2 Ambient AI HUD: where it goes, how it moves and resizes, its settings, which
 * reasoning efforts it offers, and which IPC channels and events its page gets.
 */
import { describe, expect, it } from 'vitest';
import { effortToSend, listedEfforts } from '@shared/ai';
import { HUD_ACTIONS, draggedOffsets, hudBounds, hudLook, hudSchema, hudSelfPatchSchema, normalizeRegion, resizedSize, translationTarget } from '@shared/hud';
import { HUD_CHANNELS, HUD_EVENTS, INTERNAL_CHANNELS, PAGE_ONLY_CHANNELS, UI_CHANNELS } from '@shared/ipc';
import { defaultSettings, parseParamsPatch, settingsSchema } from '@shared/settings';
import { bridgeKindFor, HUD_URL, SERVED_PAGES } from '@shared/url';
import { COMMANDS } from '@shared/commands';
import { classifySender, isChannelAllowed } from '../../src/main/ipc';
import { receivesEvent } from '../../src/main/broadcaster';

const area = { x: 60, y: 90, width: 1200, height: 700 };
const base = hudSchema.parse({});

describe('HUD place and size', () => {
  it('starts in the top right corner of the page area', () => {
    expect(hudBounds(area, base, false)).toEqual({ x: 60 + 1200 - 380 - 16, y: 90 + 16, width: 380, height: 440 });
  });
  it('anchors to each corner', () => {
    expect(hudBounds(area, { ...base, anchor: 'top-left' }, false)).toMatchObject({ x: 76, y: 106 });
    expect(hudBounds(area, { ...base, anchor: 'bottom-left' }, false)).toMatchObject({ x: 76, y: 90 + 700 - 440 - 16 });
    expect(hudBounds(area, { ...base, anchor: 'bottom-right' }, false)).toMatchObject({ x: 60 + 1200 - 380 - 16 });
  });
  it('covers the page area in full screen', () => {
    expect(hudBounds(area, base, true)).toEqual(area);
  });
  it('shrinks to fit a small window and stays inside it', () => {
    const small = { x: 0, y: 40, width: 300, height: 200 };
    const b = hudBounds(small, { ...base, offsetX: 900, offsetY: 900 }, false);
    expect(b.width).toBeLessThanOrEqual(300);
    expect(b.height).toBeLessThanOrEqual(200);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(40);
  });
  it('moves with the pointer whatever corner it is anchored to', () => {
    // Anchored right: moving the pointer left by 100 makes the distance from the right edge larger.
    expect(draggedOffsets(base, -100, 50, area, { width: 380, height: 440 })).toEqual({ offsetX: 116, offsetY: 66 });
    expect(draggedOffsets({ ...base, anchor: 'bottom-left' }, 30, -20, area, { width: 380, height: 440 })).toEqual({ offsetX: 46, offsetY: 36 });
    // It cannot leave the page area.
    expect(draggedOffsets(base, 5000, -5000, area, { width: 380, height: 440 })).toEqual({ offsetX: 0, offsetY: 0 });
  });
  it('grows when the free corner is dragged outward, within limits', () => {
    expect(resizedSize(base, -50, 60, area)).toEqual({ width: 430, height: 500 });
    expect(resizedSize(base, 5000, -5000, area)).toEqual({ width: 260, height: 150 });
    expect(resizedSize(base, -5000, 5000, area)).toEqual({ width: 1200, height: 700 });
  });
  it('turns a drag into a capture region and ignores a click', () => {
    expect(normalizeRegion({ x: 200, y: 150 }, { x: 40, y: 30 }, { width: 800, height: 600 })).toEqual({ x: 40, y: 30, width: 160, height: 120 });
    expect(normalizeRegion({ x: 10, y: 10 }, { x: 12, y: 13 }, { width: 800, height: 600 })).toBeNull();
    expect(normalizeRegion({ x: -40, y: 10 }, { x: 900, y: 700 }, { width: 800, height: 600 })).toEqual({ x: 0, y: 10, width: 800, height: 590 });
  });
});

describe('HUD settings', () => {
  it('has defaults in the settings and keeps older settings files valid', () => {
    expect(defaultSettings().hud).toMatchObject({ preset: 'liquid-glass', anchor: 'top-right', pinned: false, shortAnswers: true, reasoningEffort: null, focusOnShortcut: true });
    expect(settingsSchema.parse({ ai: { providers: [] } }).hud.width).toBe(380);
    expect(defaultSettings().appearance.toolbarItems).toContain('hud');
  });
  it('lets the HUD change only its pin, effort, short answers, place and size', () => {
    expect(hudSelfPatchSchema.safeParse({ pinned: true, offsetX: 40, reasoningEffort: 'xhigh' }).success).toBe(true);
    // A patch keeps only what it changes; it must not bring back defaults for the rest.
    expect(hudSelfPatchSchema.parse({ pinned: true })).toEqual({ pinned: true });
    expect(hudSelfPatchSchema.safeParse({ templates: [] }).success).toBe(false);
    expect(hudSelfPatchSchema.safeParse({ width: 10 }).success).toBe(false);
  });
  it('presets set the look; custom keeps the user’s values', () => {
    expect(hudLook({ ...base, preset: 'minimal', blur: 30 })).toMatchObject({ blur: 0, border: false });
    expect(hudLook({ ...base, preset: 'liquid-glass', blur: 0 }).blur).toBeGreaterThan(0);
    expect(hudLook({ ...base, preset: 'custom', blur: 7, opacity: 0.5 })).toMatchObject({ blur: 7, opacity: 0.5 });
  });
  it('rejects colours that are not #rrggbb and templates without a request', () => {
    expect(hudSchema.safeParse({ background: 'red' }).success).toBe(false);
    expect(hudSchema.safeParse({ templates: [{ id: 'a', name: 'A', prompt: '' }] }).success).toBe(false);
  });
  it('has a shortcut that no other command uses', () => {
    const hud = COMMANDS.find((c) => c.id === 'ai.hud');
    expect(hud?.defaultKey).toBe('CmdOrCtrl+Shift+A');
    expect(COMMANDS.filter((c) => c.defaultKey === hud?.defaultKey)).toHaveLength(1);
  });
});

describe('HUD actions', () => {
  it('cover explaining, translating, summarizing, code and study material', () => {
    expect(HUD_ACTIONS.map((a) => a.id)).toEqual(['explain', 'translate', 'summarize-page', 'code', 'study', 'ask-page']);
    expect(HUD_ACTIONS.find((a) => a.id === 'study')?.prompt).toMatch(/Do not solve graded test or exam questions/);
    expect(translationTarget('uz')).toBe('Uzbek');
  });
});

describe('reasoning efforts', () => {
  it('offers only what the server lists, in order', () => {
    expect(listedEfforts({ id: 'm', reasoningEfforts: ['high', 'low', 'medium'] })).toEqual(['low', 'medium', 'high']);
    expect(listedEfforts({ id: 'm', reasoningEfforts: ['none', 'xhigh', 'turbo'] })).toEqual(['none', 'xhigh']);
    expect(listedEfforts({ id: 'm' })).toBeNull();
    expect(listedEfforts(undefined)).toBeNull();
  });
  it('drops an effort the model does not list, keeps one when nothing is listed', () => {
    expect(effortToSend('xhigh', { id: 'm', reasoningEfforts: ['low', 'high'] })).toBeNull();
    expect(effortToSend('high', { id: 'm', reasoningEfforts: ['low', 'high'] })).toBe('high');
    expect(effortToSend('low', { id: 'm' })).toBe('low');
    expect(effortToSend(null, { id: 'm', reasoningEfforts: ['low'] })).toBeNull();
  });
  it('settings accept every effort value', () => {
    for (const e of ['none', 'minimal', 'low', 'medium', 'high', 'xhigh']) {
      expect(settingsSchema.shape.ai.unwrap().shape.providers.unwrap().element.shape.params.unwrap().shape.reasoningEffort.safeParse(e).success).toBe(true);
    }
  });
});

describe('HUD IPC', () => {
  it('serves aether://hud with its own bridge', () => {
    expect(SERVED_PAGES).toContain('hud');
    expect(bridgeKindFor(HUD_URL)).toBe('hud');
    expect(bridgeKindFor('aether://hud/x')).toBe('hud');
  });
  it('accepts the HUD only from its own view and only on its own page', () => {
    expect(classifySender(HUD_URL, true, false, false, false, true)).toEqual({ kind: 'hud', page: 'hud' });
    expect(classifySender('aether://settings/', true, false, false, false, true)).toBeNull();
    // aether://hud in an ordinary tab is not the HUD.
    expect(classifySender(HUD_URL, true, false, true, false, false)).toBeNull();
    expect(classifySender(HUD_URL, false, false, false, false, true)).toBeNull();
  });
  it('gives the HUD a small set of channels', () => {
    for (const c of ['ai:chat', 'ai:cancel', 'ai:follow', 'chats:save', 'hud:context', 'hud:capture'] as const) expect(isChannelAllowed('hud', c)).toBe(true);
    for (const c of ['ai:setKey', 'history:query', 'bookmarks:list', 'tab:navigate', 'views:layout', 'chats:delete', 'backup:export', 'dev:pageText'] as const) expect(isChannelAllowed('hud', c)).toBe(false);
    expect(HUD_CHANNELS.every((c) => !c.startsWith('sync:') && !c.startsWith('backup:'))).toBe(true);
  });
  it('keeps page reading and captures to the HUD; chats move only between AI surfaces', () => {
    expect(INTERNAL_CHANNELS.includes('hud:context')).toBe(false);
    expect(UI_CHANNELS.includes('hud:capture')).toBe(false);
    expect(PAGE_ONLY_CHANNELS['ai:follow']).toEqual(['ai']);
    expect(isChannelAllowed('internal', 'ai:follow', 'newtab')).toBe(false);
    expect(isChannelAllowed('internal', 'ai:follow', 'ai')).toBe(true);
  });
  it('sends the HUD its events and no others', () => {
    expect(receivesEvent(HUD_URL, 'ai:stream')).toBe(true);
    expect(receivesEvent(HUD_URL, 'hud:request')).toBe(true);
    expect(receivesEvent(HUD_URL, 'downloads')).toBe(false);
    expect(receivesEvent('https://example.com/', 'hud:request')).toBe(false);
    expect(HUD_EVENTS).not.toContain('downloads');
  });
});

describe('request values', () => {
  it('keep only what the request sets, so the connection keeps its system prompt and limits', () => {
    expect(parseParamsPatch({ reasoningEffort: 'high' })).toEqual({ reasoningEffort: 'high' });
    expect(parseParamsPatch({ temperature: 0.2, maxTokens: 400 })).toEqual({ temperature: 0.2, maxTokens: 400 });
    expect(parseParamsPatch({ temperature: 9 })).toBeNull();
    expect(parseParamsPatch({ unknown: 1 })).toBeNull();
    expect(parseParamsPatch(null)).toBeNull();
  });
});
