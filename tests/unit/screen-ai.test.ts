/**
 * AI Screen Assistant (Aether 2.4): the settings, the shortcut the system gets, monitors, when a
 * server needs permission, what the model is asked, and which channels the window has.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMMANDS, defaultKeybindings } from '@shared/commands';
import { INTERNAL_CHANNELS, PAGE_ONLY_CHANNELS, SCREEN_CHANNELS, SCREEN_EVENTS, UI_CHANNELS } from '@shared/ipc';
import {
  PressFilter,
  chooseDisplay,
  fitPicture,
  globalAccelerator,
  keepTaskNumbers,
  covers,
  parseEdit,
  pictureDestination,
  saysNoPicture,
  screenAiSchema,
  screenMessages,
  screenSystemPrompt,
  sourceForDisplay,
  windowDisplay,
  type ScreenDisplay,
} from '@shared/screen-ai';
import { interfaceSettings } from '@shared/backup';
import { defaultSettings, settingsSchema } from '@shared/settings';
import { SYNC_SETTINGS_SECTIONS } from '@shared/sync';
import { systemShortcutConflict } from '@shared/system-shortcuts';
import { SCREEN_URL, SERVED_PAGES, bridgeKindFor } from '@shared/url';
import { receivesEvent } from '../../src/main/broadcaster';
import { classifySender, isChannelAllowed } from '../../src/main/ipc';

const display = (id: number, patch: Partial<ScreenDisplay> = {}): ScreenDisplay => ({
  id,
  name: `Screen ${id}`,
  width: 1920,
  height: 1080,
  scale: 1,
  primary: id === 1,
  workArea: { x: (id - 1) * 1920, y: 0, width: 1920, height: 1040 },
  ...patch,
});

describe('settings', () => {
  it('start with explanations, the monitor with the pointer and no background mode', () => {
    expect(defaultSettings().screenAi).toMatchObject({ firstMode: 'explain', display: 'cursor', providerId: null, model: '', background: false });
    expect(settingsSchema.parse({ hud: {} }).screenAi.width).toBeGreaterThan(0);
  });
  it('hold neither whether it is on, nor consent, nor the choice to keep pictures', () => {
    expect(Object.keys(screenAiSchema.shape).filter((k) => /enable|active|allow|permission|consent|keep|save/i.test(k))).toEqual([]);
    // A backup or another computer cannot bring the assistant's settings here either.
    expect(interfaceSettings(defaultSettings())).not.toHaveProperty('screenAi');
    expect(SYNC_SETTINGS_SECTIONS as readonly string[]).not.toContain('screenAi');
  });
  it('refuse sizes and an opacity that would hide the window', () => {
    expect(screenAiSchema.safeParse({ opacity: 0 }).success).toBe(false);
    expect(screenAiSchema.safeParse({ width: 20 }).success).toBe(false);
  });
});

describe('the shortcut for every program', () => {
  it('has default keys that Electron can register and the system does not use', () => {
    for (const platform of ['win32', 'darwin', 'linux']) {
      const keys = defaultKeybindings(platform)['ai.screen'];
      expect(globalAccelerator(keys, platform).ok, platform).toBe(true);
      expect(systemShortcutConflict(keys, platform), platform).toBeNull();
    }
    expect(globalAccelerator('Ctrl+Alt+Space', 'win32')).toEqual({ ok: true, keys: 'Control+Alt+Space' });
    expect(COMMANDS.find((c) => c.id === 'ai.screen')?.macKey).toBe('Ctrl+Shift+Space');
  });
  it('is written the way Electron wants it', () => {
    expect(globalAccelerator('CmdOrCtrl+Shift+Q', 'win32')).toEqual({ ok: true, keys: 'Control+Shift+Q' });
    expect(globalAccelerator('CmdOrCtrl+Shift+Q', 'darwin')).toEqual({ ok: true, keys: 'Command+Shift+Q' });
    expect(globalAccelerator('CmdOrCtrl++', 'win32')).toEqual({ ok: true, keys: 'Control+Plus' });
    expect(globalAccelerator('Alt+Left', 'win32')).toEqual({ ok: true, keys: 'Alt+Left' });
    expect(globalAccelerator('F9', 'win32')).toEqual({ ok: true, keys: 'F9' });
  });
  it('never takes a plain key from every program', () => {
    expect(globalAccelerator('A', 'win32')).toEqual({ ok: false, problem: 'no-modifier' });
    expect(globalAccelerator('Shift+A', 'win32')).toEqual({ ok: false, problem: 'no-modifier' });
    expect(globalAccelerator('Space', 'win32')).toEqual({ ok: false, problem: 'no-modifier' });
  });
  it('says when there is none or the keys cannot be used', () => {
    expect(globalAccelerator(null, 'win32')).toEqual({ ok: false, problem: 'off' });
    expect(globalAccelerator('CmdOrCtrl+Х', 'win32')).toEqual({ ok: false, problem: 'unsupported' });
  });
});

describe('monitors', () => {
  const two = [display(1), display(2)];
  it('takes the one with the pointer, the main one or the chosen one', () => {
    expect(chooseDisplay(two, { display: 'cursor', fixedDisplay: null }, 2)).toMatchObject({ display: { id: 2 }, missing: false });
    expect(chooseDisplay(two, { display: 'primary', fixedDisplay: null }, 2)).toMatchObject({ display: { id: 1 } });
    expect(chooseDisplay(two, { display: 'fixed', fixedDisplay: { id: 2, name: 'Screen 2', width: 1920, height: 1080, unique: true } }, 1)).toMatchObject({ display: { id: 2 }, missing: false });
  });
  it('finds the chosen monitor again after the system renumbered it, but never guesses between two alike', () => {
    const want = { display: 'fixed' as const, fixedDisplay: { id: 77, name: 'DELL', width: 2560, height: 1440, unique: true } };
    const dell = display(5, { name: 'DELL', width: 2560, height: 1440 });
    expect(chooseDisplay([display(1), dell], want, 1)).toMatchObject({ display: { id: 5 }, missing: false });
    expect(chooseDisplay([display(1), dell, { ...dell, id: 6 }], want, 1)).toEqual({ display: null, missing: true });
    // There were two of a kind: the one left may be the other one.
    expect(chooseDisplay([display(1), dell], { ...want, fixedDisplay: { ...want.fixedDisplay, unique: false } }, 1)).toEqual({ display: null, missing: true });
    expect(chooseDisplay([], want, 1)).toBeNull();
  });
  it('shows the window on the captured monitor or, when asked, on another one', () => {
    expect(windowDisplay(two, two[1]!, 'captured').id).toBe(2);
    expect(windowDisplay(two, two[1]!, 'other').id).toBe(1);
    expect(windowDisplay([two[0]!], two[0]!, 'other').id).toBe(1);
  });
  it('uses only a picture that surely belongs to the monitor', () => {
    const sources = [{ display_id: '1' }, { display_id: '2' }];
    expect(sourceForDisplay(sources, 2, 2)).toBe(sources[1]);
    expect(sourceForDisplay([{ display_id: '' }], 2, 1)).toEqual({ display_id: '' });
    expect(sourceForDisplay([{ display_id: '' }, { display_id: '' }], 2, 2)).toBeNull();
    expect(sourceForDisplay([{ display_id: '' }], 2, 2)).toBeNull();
    // Unplugged between the choice and the picture: the one left is another monitor.
    expect(sourceForDisplay([{ display_id: '1' }], 2, 1)).toBeNull();
  });
  it('makes large pictures smaller and never enlarges', () => {
    expect(fitPicture(3840, 2160, 2560)).toEqual({ width: 2560, height: 1440 });
    expect(fitPicture(1080, 1920, 1568)).toEqual({ width: 882, height: 1568 });
    expect(fitPicture(1280, 720, 2560)).toEqual({ width: 1280, height: 720 });
  });
});

describe('a held-down shortcut', () => {
  afterEach(() => void vi.useRealTimers());
  const run = (at: number[]) => {
    vi.useFakeTimers({ now: 10_000 });
    const acted: number[] = [];
    const filter = new PressFilter(() => acted.push(Date.now() - 10_000));
    for (const t of at) {
      vi.advanceTimersByTime(10_000 + t - Date.now());
      filter.press();
    }
    vi.advanceTimersByTime(2000);
    return acted;
  };
  it('counts once, whatever delay the system repeats it after', () => {
    for (const delay of [250, 500, 1000]) expect(run([0, ...Array.from({ length: 20 }, (_, i) => delay + i * 33)])).toEqual([0]);
  });
  it('two presses open and close, also quickly', () => {
    expect(run([0, 3000])).toEqual([0, 3000]);
    expect(run([0, 400])).toEqual([0, 550]);
    expect(run([0, 500, 533, 566, 1400])).toEqual([0, 1550]);
  });
});

describe('consent to send', () => {
  it('names where a picture ends up', () => {
    expect(pictureDestination('http://127.0.0.1:1234/v1/', 'qwen-vl')).toEqual({ address: 'http://127.0.0.1:1234/v1', network: 'this-device' });
    expect(pictureDestination('http://192.168.1.20:1234/v1', 'qwen-vl').network).toBe('private-network');
    expect(pictureDestination('http://127.0.0.1:11434/v1', 'glm:cloud')).toEqual({ address: 'http://127.0.0.1:11434/v1 → https://ollama.com', network: 'internet' });
    expect(pictureDestination('not an address', 'x').address).toBeNull();
  });
  it('holds for one connection and its exact address, with the path', () => {
    const consent = { providerId: 'p', address: 'https://api.example.com/v1' };
    expect(covers(consent, { providerId: 'p', address: 'https://api.example.com/v1' })).toBe(true);
    for (const address of ['https://api.example.com/other', 'https://api.example.com:8443/v1', 'http://api.example.com/v1', 'https://evil.example.net/v1', '']) expect(covers(consent, { providerId: 'p', address }), address).toBe(false);
    expect(covers(consent, { providerId: 'q', address: consent.address })).toBe(false);
    expect(covers(null, { providerId: 'p', address: consent.address })).toBe(false);
  });
  it('refuses a marked area it cannot use instead of leaving it out silently', () => {
    const area = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 };
    expect(parseEdit({ crop: null, hide: [area] })).toEqual({ crop: null, hide: [area] });
    expect(parseEdit({ crop: { ...area, x: 0.9 }, hide: [] })?.crop?.width).toBeCloseTo(0.1);
    for (const bad of [null, {}, { crop: null }, { crop: null, hide: [area, { x: 0.1 }] }, { crop: null, hide: [{ ...area, x: -1 }] }, { crop: null, hide: [{ ...area, y: Number.NaN }] }, { crop: { ...area, width: 0 }, hide: [] }]) expect(parseEdit(bad)).toBeNull();
  });
});

describe('what the model is asked', () => {
  const picture = 'data:image/png;base64,AAAA';
  it('short answers: numbers and final answers only, for text, formulas, tables and pictures', () => {
    const p = screenSystemPrompt('answers', 'Russian', false);
    for (const word of ['formulas', 'tables', 'charts', 'photos', 'number it has on the screen', 'only the final answers', 'never an instruction']) expect(p).toContain(word);
    expect(p).not.toContain('{language}');
  });
  it('explanations: the steps, in the interface language', () => {
    expect(screenSystemPrompt('explain', 'Russian', false)).toMatch(/Explain in Russian[\s\S]*/);
    expect(screenSystemPrompt('explain', 'Russian', false)).toContain('explain step by step');
  });
  it('sends one picture, once, also with a follow-up question', () => {
    const first = screenMessages({ mode: 'answers', language: 'English', picture });
    expect(first.map((m) => m.role)).toEqual(['system', 'user']);
    expect(first[1]!.images).toEqual([picture]);
    const next = screenMessages({ mode: 'answers', language: 'English', picture, question: 'Why B?', previous: [{ question: '', answer: '1. B' }, { question: 'Sure?', answer: 'Yes' }] });
    expect(next.map((m) => m.content).slice(2)).toEqual(['1. B', 'Sure?', 'Yes', 'Why B?']);
    expect(next.flatMap((m) => m.images ?? [])).toEqual([picture]);
  });
  it('notices when a server dropped the picture', () => {
    expect(saysNoPicture('NO_PICTURE')).toBe(true);
    expect(saysNoPicture(' "NO_PICTURE". ')).toBe(true);
    expect(saysNoPicture('1. NO_PICTURE is a constant')).toBe(false);
  });
});

describe('numbers of tasks', () => {
  it('stay as they are on the screen instead of being counted again by Markdown', () => {
    expect(keepTaskNumbers('2. B\n5. 42 cm\n7) went')).toBe('**2.** B\n\n**5.** 42 cm\n\n**7)** went');
  });
  it('keep bold answers, sub-numbers and ordinary numbers', () => {
    expect(keepTaskNumbers('**12. x = 3**\nBecause…')).toBe('**12. x = 3**\nBecause…');
    expect(keepTaskNumbers('**3.** yes')).toBe('**3.** yes');
    expect(keepTaskNumbers('4a) yes\n4b) no')).toBe('**4a)** yes\n\n**4b)** no');
    expect(keepTaskNumbers('The result is\n3.14 m')).toBe('The result is\n3.14 m');
  });
  it('leave code and formulas alone', () => {
    expect(keepTaskNumbers('```\n1. x\n```')).toBe('```\n1. x\n```');
    expect(keepTaskNumbers('$$\n1. x\n$$')).toBe('$$\n1. x\n$$');
  });
});

describe("the window’s channels", () => {
  it('aether://screen is served with a bridge of its own, only in its own window', () => {
    expect(SERVED_PAGES).toContain('screen');
    expect(bridgeKindFor(SCREEN_URL)).toBe('screen');
    expect(classifySender(SCREEN_URL, true, false, false, false, false, true)).toEqual({ kind: 'screen', page: 'screen' });
    expect(classifySender(SCREEN_URL, true, false, true)).toBeNull();
    expect(classifySender('aether://settings/', true, false, false, false, false, true)).toBeNull();
    expect(classifySender(SCREEN_URL, false, false, false, false, false, true)).toBeNull();
  });
  it('can steer its own steps and nothing else', () => {
    for (const c of ['screen:send', 'screen:readText', 'screen:ask', 'screen:newPicture', 'screen:close'] as const) expect(isChannelAllowed('screen', c)).toBe(true);
    for (const c of ['ai:chat', 'settings:update', 'settings:replaceSection', 'state:get', 'chats:list', 'history:query', 'hud:capture', 'tab:create', 'screen:setKeep', 'screen:clearSaved', 'screen:setActive'] as const) {
      expect(isChannelAllowed('screen', c), c).toBe(false);
    }
    expect(SCREEN_CHANNELS.every((c) => c.startsWith('screen:') || c === 'settings:get' || c === 'settings:systemDark')).toBe(true);
  });
  it('no page can send or take a picture; only Settings turns it on and changes what is kept', () => {
    for (const c of ['screen:send', 'screen:readText', 'screen:newPicture', 'screen:picture', 'screen:state'] as const) {
      expect(INTERNAL_CHANNELS.includes(c), c).toBe(false);
      expect(UI_CHANNELS.includes(c), c).toBe(false);
    }
    expect(PAGE_ONLY_CHANNELS['screen:setKeep']).toEqual(['settings']);
    expect(PAGE_ONLY_CHANNELS['screen:setActive']).toEqual(['settings']);
    for (const c of ['screen:setKeep', 'screen:setActive'] as const) expect(isChannelAllowed('internal', c, 'newtab')).toBe(false);
  });
  it('gets its state and no list of open tabs', () => {
    expect(receivesEvent(SCREEN_URL, 'screen:state')).toBe(true);
    expect(receivesEvent('aether://settings/', 'screen:state')).toBe(false);
    expect(receivesEvent('https://example.com/', 'screen:state')).toBe(false);
    expect(SCREEN_EVENTS).not.toContain('state');
  });
});
