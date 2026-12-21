/**
 * Browser modes: Standard, Gaming, Productivity, Study, Coding and Battery Saver.
 *
 * Each mode keeps its own copy of the look (settings.appearance, without the library of the
 * user's own themes) and of the performance settings (settings.performance). Switching saves
 * the values in use into the mode being left and loads the mode being entered, so everything
 * else in Aether keeps reading settings.appearance and settings.performance as before, and a
 * change made in Aether Studio while a mode is on belongs to that mode.
 *
 * A mode the user has never opened starts from the Standard mode's values plus the changes
 * listed in MODE_DEFAULTS. Modes change only how Aether looks and uses resources: they never
 * touch the open sites, and nothing here stops a program or a process of the system.
 */
import { msg } from './i18n';
import { applySettingsPatch, BROWSER_MODE_IDS, deepMerge, settingsSchema, type Settings, type SettingsPatch } from './settings';

export const BROWSER_MODES = BROWSER_MODE_IDS;
export type BrowserMode = (typeof BROWSER_MODES)[number];

export const BROWSER_MODE_INFO: Record<BrowserMode, { title: string; description: string; icon: string }> = {
  standard: { title: msg('Standard'), description: msg('Your usual settings'), icon: 'sparkles' },
  gaming: {
    title: msg('Gaming'),
    description: msg('Uses less memory and processor time while a game or a heavy program runs'),
    icon: 'gamepad',
  },
  productivity: { title: msg('Productivity'), description: msg('Quiet look, tabs sleep after 30 minutes'), icon: 'briefcase' },
  study: { title: msg('Study'), description: msg('Fewer animations, calm colours for reading'), icon: 'graduation' },
  coding: { title: msg('Coding'), description: msg('Dark editor colours, plain outlines'), icon: 'code' },
  battery: { title: msg('Battery Saver'), description: msg('Lite Mode and Energy Saver for a longer battery life'), icon: 'battery' },
};

export type ModeSnapshot = { appearance?: Record<string, unknown>; performance?: Record<string, unknown> };

/** Changes a mode makes to the Standard mode's values the first time it is opened. */
export const MODE_DEFAULTS: Record<BrowserMode, SettingsPatch> = {
  standard: {},
  gaming: {
    appearance: {
      themeId: 'arena',
      colorMode: 'dark',
      accent: null,
      reduceMotion: true,
      blur: 8,
      transparency: 0.2,
      contours: { preset: 'neon' },
    },
    performance: {
      effectsQuality: 'low',
      pauseBackgroundAnimations: true,
      memoryMode: 'aggressive',
      widgetUpdates: 'paused',
    },
  },
  productivity: {
    appearance: { contours: { preset: 'soft' } },
    performance: { memoryMode: 'balanced', effectsQuality: 'auto' },
  },
  study: {
    appearance: { reduceMotion: true, contours: { preset: 'minimal' } },
    performance: { effectsQuality: 'medium', memoryMode: 'balanced', widgetUpdates: 'slow' },
  },
  coding: {
    appearance: { themeId: 'tokyo-night', colorMode: 'dark', accent: null, contours: { preset: 'minimal' } },
    performance: { effectsQuality: 'medium', memoryMode: 'balanced' },
  },
  battery: {
    appearance: { reduceMotion: true },
    performance: { lite: true, energySaver: 'always', effectsQuality: 'low', memoryMode: 'aggressive', widgetUpdates: 'slow' },
  },
};

/** The part of the settings a mode keeps for itself. */
export function modeSnapshot(settings: Settings): ModeSnapshot {
  const { customThemes: _library, ...appearance } = settings.appearance;
  return { appearance: structuredClone(appearance) as Record<string, unknown>, performance: structuredClone(settings.performance) as Record<string, unknown> };
}

/** The values a mode starts with when it has nothing saved. */
export function modeStartingPoint(settings: Settings, mode: BrowserMode): ModeSnapshot {
  const active = settings.browserModes.active;
  const standard: ModeSnapshot = active === 'standard' ? modeSnapshot(settings) : (settings.browserModes.saved['standard'] ?? modeSnapshot(settings));
  return deepMerge(structuredClone(standard), MODE_DEFAULTS[mode]) as ModeSnapshot;
}

/**
 * Settings after switching to `target`: the current values are saved into the mode being left,
 * and the target's saved values (or its starting point) are loaded. Values that no longer pass
 * the schema are dropped one section at a time, so a damaged copy cannot block the switch.
 */
export function switchBrowserMode(settings: Settings, target: BrowserMode): Settings {
  const current = settings.browserModes.active;
  if (current === target) return settings;
  const saved = { ...settings.browserModes.saved, [current]: modeSnapshot(settings) };
  const incoming = saved[target] ?? modeStartingPoint(settings, target);
  const base: Settings = { ...settings, browserModes: { ...settings.browserModes, active: target, previous: current, saved } };
  return loadSnapshot(base, incoming);
}

function loadSnapshot(settings: Settings, snapshot: ModeSnapshot): Settings {
  let next = settings;
  for (const key of ['appearance', 'performance'] as const) {
    const part = snapshot[key];
    if (!part) continue;
    // customThemes is the user's library and stays as it is in every mode.
    const value = key === 'appearance' ? { ...part, customThemes: settings.appearance.customThemes } : part;
    const parsed = settingsSchema.shape[key].safeParse(deepMerge(structuredClone(settings[key]), value));
    if (parsed.success) next = { ...next, [key]: parsed.data };
  }
  return next;
}

/** Back to the mode used before Gaming, or into Gaming (Ctrl+Shift+G). */
export function toggleGaming(settings: Settings): Settings {
  const { active, previous } = settings.browserModes;
  if (active === 'gaming') return switchBrowserMode(settings, previous === 'gaming' ? 'standard' : previous);
  return switchBrowserMode(settings, 'gaming');
}

/** Forgets what a mode saved and loads its starting point again if it is the active one. */
export function resetBrowserMode(settings: Settings, mode: BrowserMode): Settings {
  const { [mode]: _dropped, ...saved } = settings.browserModes.saved;
  const base: Settings = { ...settings, browserModes: { ...settings.browserModes, saved } };
  if (settings.browserModes.active !== mode || mode === 'standard') return base;
  return loadSnapshot(base, modeStartingPoint(base, mode));
}

/** Validates a full settings object after a switch (used by tests and the controller). */
export function checkedSettings(settings: Settings): Settings {
  return applySettingsPatch(settings, {});
}
