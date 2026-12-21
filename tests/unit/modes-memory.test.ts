import { describe, expect, it } from 'vitest';
import { MODE_DEFAULTS, resetBrowserMode, switchBrowserMode, toggleGaming } from '../../src/shared/browser-modes';
import { defaultKeybindings } from '../../src/shared/commands';
import { LITE_LIMITS, matchesException, memoryPolicy, planSleep, type SleepCandidate } from '../../src/shared/memory';
import { resolveEffects } from '../../src/shared/performance';
import { applySettingsPatch, defaultSettings, parseSettingsLenient, settingsSchema } from '../../src/shared/settings';
import { contourVars, resolveContourStyles } from '../../src/shared/contours';

const env = { onBattery: false, reducedTransparency: false, reducedMotion: false };

describe('browser modes', () => {
  it('starts in Standard and keeps older settings valid', () => {
    const s = defaultSettings();
    expect(s.browserModes.active).toBe('standard');
    expect(s.performance.lite).toBe(false);
    expect(s.performance.memoryMode).toBe('auto');
    expect(s.appearance.contours.preset).toBe('default');
    // A settings document from 2.0 (no new fields) still parses, with the new defaults.
    const old = { ...defaultSettings() } as Record<string, unknown>;
    delete old['browserModes'];
    const perf = { ...(old['performance'] as object) } as Record<string, unknown>;
    delete perf['lite'];
    delete perf['memoryMode'];
    old['performance'] = perf;
    expect(parseSettingsLenient(old).browserModes.active).toBe('standard');
    expect(parseSettingsLenient(old).performance.lite).toBe(false);
  });

  it('entering Gaming saves Standard and applies the Gaming starting values', () => {
    const standard = applySettingsPatch(defaultSettings(), { appearance: { themeId: 'aurora', blur: 30 } });
    const gaming = switchBrowserMode(standard, 'gaming');
    expect(gaming.browserModes.active).toBe('gaming');
    expect(gaming.browserModes.previous).toBe('standard');
    expect(gaming.appearance.themeId).toBe('arena');
    expect(gaming.appearance.reduceMotion).toBe(true);
    expect(gaming.performance.effectsQuality).toBe('low');
    expect(gaming.performance.memoryMode).toBe('aggressive');
    expect(gaming.appearance.contours.preset).toBe('neon');
    expect(gaming.browserModes.saved.standard?.appearance?.['themeId']).toBe('aurora');
    expect(() => settingsSchema.parse(gaming)).not.toThrow();
  });

  it('each mode keeps its own changes', () => {
    let s = switchBrowserMode(defaultSettings(), 'gaming');
    s = applySettingsPatch(s, { appearance: { accent: '#ff0000' } });
    s = switchBrowserMode(s, 'standard');
    expect(s.appearance.accent).toBeNull();
    expect(s.appearance.themeId).toBe('liquid-glass');
    s = switchBrowserMode(s, 'gaming');
    expect(s.appearance.accent).toBe('#ff0000');
  });

  it('Ctrl+Shift+G goes back to the mode used before Gaming', () => {
    let s = switchBrowserMode(defaultSettings(), 'study');
    s = toggleGaming(s);
    expect(s.browserModes.active).toBe('gaming');
    s = toggleGaming(s);
    expect(s.browserModes.active).toBe('study');
  });

  it('the library of own themes is shared by all modes', () => {
    const theme = { ...defaultSettings().appearance, customThemes: [] };
    let s = applySettingsPatch(defaultSettings(), { appearance: theme });
    s = switchBrowserMode(s, 'coding');
    const custom = { id: 'mine', name: 'Mine', scheme: 'dark' as const, dark: {} as never, light: {} as never, glass: { opacity: 0.5, blur: 10, saturation: 1 }, radius: 8, builtIn: false };
    s = { ...s, appearance: { ...s.appearance, customThemes: [custom as never] } };
    s = switchBrowserMode(s, 'standard');
    expect(s.appearance.customThemes).toHaveLength(1);
  });

  it('a damaged saved copy does not block the switch', () => {
    let s = switchBrowserMode(defaultSettings(), 'gaming');
    s = switchBrowserMode(s, 'standard');
    s = { ...s, browserModes: { ...s.browserModes, saved: { ...s.browserModes.saved, gaming: { appearance: { blur: 'very' }, performance: { effectsQuality: 'low' } } } } };
    const back = switchBrowserMode(s, 'gaming');
    expect(back.browserModes.active).toBe('gaming');
    expect(back.performance.effectsQuality).toBe('low');
    expect(back.appearance.blur).toBe(s.appearance.blur);
  });

  it('reset forgets a mode and reloads its starting values', () => {
    let s = switchBrowserMode(defaultSettings(), 'battery');
    s = applySettingsPatch(s, { performance: { lite: false } });
    s = resetBrowserMode(s, 'battery');
    expect(s.performance.lite).toBe(true);
    expect(s.browserModes.saved.battery).toBeUndefined();
  });

  it('every starting value passes the schema', () => {
    for (const mode of Object.keys(MODE_DEFAULTS) as (keyof typeof MODE_DEFAULTS)[]) {
      const s = switchBrowserMode(defaultSettings(), mode);
      expect(() => settingsSchema.parse(s), mode).not.toThrow();
      expect(s.browserModes.active).toBe(mode);
    }
  });
});

describe('shortcuts', () => {
  it('Gaming is Ctrl+Shift+G everywhere and Find previous moved out of its way', () => {
    for (const platform of ['win32', 'linux', 'darwin']) {
      const keys = defaultKeybindings(platform);
      expect(keys['mode.gaming']).toBe('Ctrl+Shift+G');
      const taken = Object.entries(keys).filter(([, v]) => v === 'Ctrl+Shift+G' || v === 'CmdOrCtrl+Shift+G');
      expect(taken.map(([k]) => k)).toEqual(['mode.gaming']);
    }
    expect(defaultKeybindings('win32')['find.previous']).toBe('Shift+F3');
    expect(defaultKeybindings('darwin')['find.previous']).toBe('Cmd+Shift+G');
  });
});

const perf = (patch: Partial<ReturnType<typeof defaultSettings>['performance']> = {}) => ({ ...defaultSettings().performance, ...patch });

describe('Memory Manager policy', () => {
  it('auto keeps the older rule; presets set a limit', () => {
    expect(memoryPolicy(perf())).toMatchObject({ sleepMinutes: 30, maxLive: 0 });
    expect(memoryPolicy(perf({ memoryMode: 'balanced' }))).toMatchObject({ sleepMinutes: 30, maxLive: 8 });
    expect(memoryPolicy(perf({ memoryMode: 'aggressive' }))).toMatchObject({ sleepMinutes: 5, maxLive: 3 });
    expect(memoryPolicy(perf({ memoryMode: 'disabled' }))).toMatchObject({ sleepMinutes: 0, maxLive: 0, lowMemory: 'nothing' });
    expect(memoryPolicy(perf({ memoryMode: 'custom', maxLiveTabs: 6, sleepAfterMinutes: 45 }))).toMatchObject({ sleepMinutes: 45, maxLive: 6 });
  });

  it('Lite Mode caps time and awake tabs; Energy Saver shortens presets', () => {
    expect(memoryPolicy(perf({ lite: true }))).toMatchObject(LITE_LIMITS);
    expect(memoryPolicy(perf({ lite: true, memoryMode: 'aggressive' }))).toMatchObject({ sleepMinutes: 5, maxLive: 3 });
    expect(memoryPolicy(perf({ memoryMode: 'balanced', energySaver: 'always' })).sleepMinutes).toBe(10);
    expect(memoryPolicy(perf({ memoryMode: 'disabled', lite: true }))).toMatchObject({ sleepMinutes: 0, maxLive: 0 });
  });

  it('Lite Mode lowers effects to Low but not below what the user chose', () => {
    expect(resolveEffects(perf({ lite: true }), env)).toEqual({ quality: 'low', reason: 'Lite Mode' });
    expect(resolveEffects(perf({ lite: true, effectsQuality: 'high' }), env).quality).toBe('low');
    expect(resolveEffects(perf({ lite: true, effectsQuality: 'off' }), env).quality).toBe('off');
  });
});

const MIN = 60_000;
function tab(id: string, minutesAgo: number, extra: Partial<SleepCandidate> = {}): SleepCandidate {
  return { id, lastActiveAt: NOW - minutesAgo * MIN, visible: false, audible: false, downloading: false, devtools: false, sleeping: false, pinned: false, url: `https://${id}.example/`, ...extra };
}
const NOW = 10_000_000_000;

describe('planSleep', () => {
  const policy = { sleepMinutes: 0, maxLive: 2, lowMemory: 'nothing' as const, exceptions: [] };

  it('over the limit, the tabs unused longest sleep first', () => {
    const tabs = [tab('a', 9), tab('b', 3), tab('c', 6), tab('d', 2), tab('on', 0, { visible: true })];
    expect(planSleep(tabs, policy, NOW).ids.sort()).toEqual(['a', 'c']);
  });

  it('never puts a tab to sleep for the limit before a minute in the background', () => {
    const tabs = [tab('a', 0.5), tab('b', 0.2), tab('c', 0.1)];
    expect(planSleep(tabs, policy, NOW).ids).toEqual([]);
  });

  it('protected tabs count as awake but never sleep', () => {
    const tabs = [tab('kept', 30, { keepAwake: true }), tab('ai', 30, { aiBusy: true }), tab('call', 30, { capturing: true }), tab('music', 30, { audible: true }), tab('x', 5), tab('y', 4)];
    const plan = planSleep(tabs, policy, NOW);
    expect(plan.ids.sort()).toEqual(['x', 'y']);
    expect(plan.reasons['x']).toBe('limit');
  });

  it('site exceptions include subdomains', () => {
    expect(matchesException('https://mail.google.com/x', ['google.com'])).toBe(true);
    expect(matchesException('https://notgoogle.com/', ['google.com'])).toBe(false);
    const tabs = [tab('a', 50, { url: 'https://docs.example.org/' }), tab('b', 50), tab('c', 50)];
    expect(planSleep(tabs, { ...policy, exceptions: ['example.org'] }, NOW).ids.sort()).toEqual(['b']);
  });

  it('the time rule and low memory', () => {
    const tabs = [tab('a', 40), tab('b', 10), tab('c', 3), tab('d', 2)];
    const timeOnly = planSleep(tabs, { sleepMinutes: 30, maxLive: 0, lowMemory: 'sleep', exceptions: [] }, NOW);
    expect(timeOnly.ids).toEqual(['a']);
    const low = planSleep(tabs, { sleepMinutes: 30, maxLive: 0, lowMemory: 'sleep', exceptions: [] }, NOW, true);
    expect(low.ids.sort()).toEqual(['a', 'b', 'c']);
    expect(low.reasons['b']).toBe('memory');
  });
});

describe('contours', () => {
  it('the default preset leaves every element as the theme draws it', () => {
    const styles = resolveContourStyles(defaultSettings().appearance.contours);
    expect(Object.values(styles).every((s) => s === null)).toBe(true);
  });

  it('presets and element changes give CSS for each element', () => {
    const contours = settingsSchema.shape.appearance.parse({ contours: { preset: 'neon', elements: { address: { width: 3, color: '#00ff00' } } } }).contours;
    const styles = resolveContourStyles(contours);
    expect(styles.activeTab?.glow).toBeGreaterThan(0);
    expect(styles.address?.width).toBe(3);
    const vars = contourVars('address', styles.address!, { border: '#ffffff', accent: '#7c9cff', gradientEnd: '#ff00ff' });
    expect(vars['--ae-c-address-shadow']).toContain('inset 0 0 0 3px rgba(0, 255, 0');
    const gradient = resolveContourStyles({ ...contours, preset: 'gradient' });
    const g = contourVars('window', gradient.window!, { border: '#fff', accent: '#7c9cff', gradientEnd: '#ff00ff' });
    expect(g['--ae-c-window-ring']).toMatch(/^linear-gradient\(135deg/);
    expect(g['--ae-c-window-ring-w']).toBe('1.5px');
  });
});
