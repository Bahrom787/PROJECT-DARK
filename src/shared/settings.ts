/**
 * User settings: one validated document stored in the local database.
 * The schema doubles as the import validator for Aether Studio JSON files.
 */
import { z } from 'zod';
import { COMMAND_IDS, defaultKeybindings, type CommandId } from './commands';
import { DEFAULT_PRESETS } from './fullscreen';
import { contoursSchema } from './contours';
import { clockSchema } from './clock';
import { widgetPanelSchema } from './widget-panel';
import { quickAccessSchema } from './quick-access';
import { hudSchema } from './hud';
import { screenAiSchema } from './screen-ai';
import { withRequiredToolbarItems } from './studio';

const hexOrRgba = z.string().min(3).max(64).regex(/^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/);

const themeColorsSchema = z.object({
  base: hexOrRgba,
  gradient: z.tuple([hexOrRgba, hexOrRgba, hexOrRgba]),
  surface: hexOrRgba,
  surfaceRaised: hexOrRgba,
  border: hexOrRgba,
  text: hexOrRgba,
  textMuted: hexOrRgba,
  accent: hexOrRgba,
  accentText: hexOrRgba,
  danger: hexOrRgba,
  success: hexOrRgba,
  warning: hexOrRgba,
});

export const themeSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(64),
  scheme: z.enum(['dark', 'light', 'system']),
  dark: themeColorsSchema,
  light: themeColorsSchema,
  glass: z.object({
    opacity: z.number().min(0).max(1),
    blur: z.number().min(0).max(80),
    saturation: z.number().min(0.5).max(3),
  }),
  radius: z.number().min(0).max(32),
  builtIn: z.boolean().default(false),
});

export const TAB_LAYOUTS = ['top', 'bottom', 'left', 'right', 'floating', 'icons'] as const;
export const TOOLBAR_ITEMS = [
  'back',
  'forward',
  'reload',
  'home',
  'address',
  'bookmark',
  'reader',
  'media',
  'downloads',
  'split',
  'ai',
  'hud',
  'devmode',
  'extensions',
  'mode',
  'browsermode',
  'widgets',
  'palette',
  'menu',
] as const;
export type ToolbarItem = (typeof TOOLBAR_ITEMS)[number];

export const WIDGET_TYPES = [
  'greeting',
  'weather',
  'clock',
  'search',
  'quicklinks',
  'favorites',
  'recent',
  'notes',
  'todo',
  'calendar',
  'pomodoro',
  'system',
  'continue',
  'workspaces',
  'ai',
  'projects',
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

const widgetSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(WIDGET_TYPES),
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0).max(100),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(8),
});
export type WidgetLayout = z.infer<typeof widgetSchema>;

const presetSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(64),
  showTabs: z.boolean(),
  showAddressBar: z.boolean(),
  showSidebar: z.boolean(),
  showBookmarksBar: z.boolean(),
  autoHide: z.boolean(),
  floating: z.boolean(),
  panelOpacity: z.number().min(0.3).max(1),
  revealDelay: z.number().int().min(0).max(3000),
  sensitivity: z.number().int().min(1).max(64),
  animation: z.enum(['slide', 'fade', 'scale', 'none']),
  revealEdges: z.array(z.enum(['top', 'bottom', 'left', 'right'])).min(1),
  enterWindowFullscreen: z.boolean(),
  hotkey: z.string().max(64).nullable(),
});

/** Kept here and in browser-modes.ts (which imports this file). */
export const BROWSER_MODE_IDS = ['standard', 'gaming', 'productivity', 'study', 'coding', 'battery'] as const;

const uiModeSchema = z.enum(['standard', 'compact', 'immersive', 'pure', 'custom']);

export const appearanceSchema = z.object({
  themeId: z.string().default('liquid-glass'),
  colorMode: z.enum(['system', 'dark', 'light']).default('system'),
  accent: hexOrRgba.nullable().default(null),
  transparency: z.number().min(0).max(1).default(0.55),
  blur: z.number().min(0).max(80).default(32),
  radius: z.number().min(0).max(32).default(14),
  iconSize: z.number().min(12).max(24).default(16),
  font: z.enum(['inter', 'system', 'serif', 'mono']).default('inter'),
  uiScale: z.number().min(0.8).max(1.4).default(1),
  animationSpeed: z.number().min(0).max(2).default(1),
  reduceMotion: z.boolean().default(false),
  background: z
    .object({
      type: z.enum(['shader', 'gradient', 'solid', 'image', 'video']),
      /** Colour for solid, file id for image/video. */
      value: z.string().max(256).default(''),
      dim: z.number().min(0).max(0.9).default(0.25),
    })
    .default({ type: 'shader', value: '', dim: 0.25 }),
  buttonStyle: z.enum(['glass', 'solid', 'outline', 'minimal']).default('glass'),
  sidebarWidth: z.number().int().min(180).max(420).default(252),
  /** Width of the assistant, downloads and developer panel on the right. */
  sidePanelWidth: z.number().int().min(300).max(960).default(360),
  toolbarHeight: z.number().int().min(32).max(56).default(44),
  tabHeight: z.number().int().min(26).max(44).default(34),
  addressBarPosition: z.enum(['top', 'bottom', 'sidebar']).default('top'),
  tabLayout: z.enum(TAB_LAYOUTS).default('left'),
  windowControls: z.enum(['native', 'left', 'right']).default('native'),
  nativeMaterial: z.enum(['auto', 'mica', 'acrylic', 'vibrancy', 'none']).default('auto'),
  // The address bar and the menu always stay (2.3): no change can leave the browser without them.
  toolbarItems: z
    .array(z.enum(TOOLBAR_ITEMS))
    .default(['back', 'forward', 'reload', 'address', 'bookmark', 'reader', 'media', 'split', 'ai', 'hud', 'widgets', 'browsermode', 'mode', 'menu'])
    .transform((items) => withRequiredToolbarItems(items)),
  pageCornerRadius: z.number().int().min(0).max(24).default(10),
  customThemes: z.array(themeSchema).max(50).default([]),
  /** Aether Contour Engine: outlines, glow and shadows of the interface (src/shared/contours.ts). */
  contours: contoursSchema,
});

const keybindingShape = Object.fromEntries(COMMAND_IDS.map((id) => [id, z.string().max(64).nullable().optional()])) as Record<
  CommandId,
  z.ZodOptional<z.ZodNullable<z.ZodString>>
>;

const dashboardSchema = z
  .object({
    greetingName: z.string().max(60).default(''),
    widgets: z.array(widgetSchema).max(40).default([
      { id: 'greeting', type: 'greeting', x: 0, y: 0, w: 8, h: 2 },
      { id: 'clock', type: 'clock', x: 8, y: 0, w: 4, h: 2 },
      { id: 'search', type: 'search', x: 0, y: 2, w: 12, h: 1 },
      { id: 'quicklinks', type: 'quicklinks', x: 0, y: 3, w: 8, h: 2 },
      { id: 'pomodoro', type: 'pomodoro', x: 8, y: 3, w: 4, h: 2 },
      { id: 'recent', type: 'recent', x: 0, y: 5, w: 4, h: 3 },
      { id: 'todo', type: 'todo', x: 4, y: 5, w: 4, h: 3 },
      { id: 'notes', type: 'notes', x: 8, y: 5, w: 4, h: 3 },
    ]),
    quickLinks: z
      .array(z.object({ id: z.string(), title: z.string().max(80), url: z.string().max(2048) }))
      .max(40)
      .default([
        { id: 'gh', title: 'GitHub', url: 'https://github.com' },
        { id: 'mdn', title: 'MDN', url: 'https://developer.mozilla.org' },
        { id: 'yt', title: 'YouTube', url: 'https://www.youtube.com' },
        { id: 'wiki', title: 'Wikipedia', url: 'https://wikipedia.org' },
      ]),
    notes: z.string().max(20000).default(''),
    todos: z
      .array(z.object({ id: z.string(), text: z.string().max(500), done: z.boolean() }))
      .max(200)
      .default([]),
    showWallpaper: z.boolean().default(true),
    /** Minimal new tab: only the search box, no widgets (the layout is kept for later). */
    minimal: z.boolean().default(false),
    pomodoro: z
      .object({ focusMinutes: z.number().int().min(1).max(120).default(25), breakMinutes: z.number().int().min(1).max(60).default(5) })
      .default({ focusMinutes: 25, breakMinutes: 5 }),
    /** The weather widget's place (typed by the user, never the computer's location) and units. */
    weather: z
      .object({
        place: z
          .object({ name: z.string().min(1).max(80), detail: z.string().max(170), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
          .nullable()
          .default(null),
        units: z.enum(['celsius', 'fahrenheit']).default('celsius'),
      })
      .default({ place: null, units: 'celsius' }),
    /** The new tab page's clock face and its settings (src/shared/clock.ts). */
    clock: clockSchema,
  });

/**
 * Sampling parameters sent with each chat request. null means "let the server decide".
 * contextLength is not sent: an OpenAI-style API cannot change the context a model was loaded
 * with, so Aether uses it to keep the conversation it sends within that size.
 */
export const aiParamsSchema = z.object({
  temperature: z.number().min(0).max(2).nullable().default(null),
  maxTokens: z.number().int().min(1).max(1_000_000).nullable().default(null),
  topP: z.number().min(0).max(1).nullable().default(null),
  contextLength: z.number().int().min(512).max(2_000_000).nullable().default(null),
  systemPrompt: z.string().max(20_000).default(''),
  stop: z.array(z.string().min(1).max(100)).max(4).default([]),
  seed: z.number().int().min(0).max(2_147_483_647).nullable().default(null),
  repeatPenalty: z.number().min(0).max(3).nullable().default(null),
  /** Sampling from the K most likely tokens. Sent only to local servers that accept it. */
  topK: z.number().int().min(1).max(1000).nullable().default(null),
  /** How long a reasoning model thinks. Sent only where the server or model supports it. */
  reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).nullable().default(null),
  /** false asks OpenAI-style servers for the whole answer at once; null or true streams it. */
  stream: z.boolean().nullable().default(null),
});

/**
 * The values a request sets for itself, checked against the same limits as a connection's.
 * Only the fields that were sent are kept: zod fills a missing field of a partial schema with
 * its default, which would replace the connection's own values (its system prompt, token
 * limit, reasoning effort) with empty ones. Returns null when a value is not valid.
 */
export function parseParamsPatch(raw: unknown): Partial<AiParams> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const parsed = aiParamsSchema.partial().strict().safeParse(raw);
  if (!parsed.success) return null;
  const sent = new Set(Object.keys(raw));
  return Object.fromEntries(Object.entries(parsed.data).filter(([key]) => sent.has(key))) as Partial<AiParams>;
}

/** What a mode changes for its requests (see ai.modeSettings). */
export const aiModeSettingsSchema = z.object({
  /** Connection used for this mode; null means the chat's current connection. */
  providerId: z.string().max(64).nullable().default(null),
  /** Model on that connection; empty means the connection's model. */
  model: z.string().max(200).default(''),
  /** Values set here replace the connection's for this mode; null keeps the connection's. */
  params: aiParamsSchema.partial().default({}),
});
export type AiModeSettings = z.infer<typeof aiModeSettingsSchema>;

/** Large local models can take minutes to load, so the first-token limit is generous. */
export const aiTimeoutsSchema = z.object({
  connectSec: z.number().int().min(1).max(120).default(10),
  firstTokenSec: z.number().int().min(5).max(1800).default(300),
  idleSec: z.number().int().min(5).max(1800).default(120),
});

export const settingsSchema = z.object({
  version: z.literal(1).default(1),
  /** Interface language: 'auto' follows the system's preferred languages (see src/shared/i18n). */
  language: z.enum(['auto', 'en', 'ru', 'uz']).default('auto'),
  appearance: appearanceSchema.default(appearanceSchema.parse({})),
  fullscreen: z
    .object({
      mode: uiModeSchema.default('standard'),
      activePresetId: z.string().default('reading'),
      presets: z.array(presetSchema).max(30).default(DEFAULT_PRESETS),
      revealDelay: z.number().int().min(0).max(3000).default(200),
      sensitivity: z.number().int().min(1).max(64).default(6),
      animation: z.enum(['slide', 'fade', 'scale', 'none']).default('slide'),
      panelOpacity: z.number().min(0.3).max(1).default(0.9),
      /** Remembered interface mode per site host. */
      perSite: z.record(z.string().max(253), z.union([uiModeSchema, z.string().max(80)])).default({}),
      rememberPerSite: z.boolean().default(true),
      /** Restore the standard interface after leaving window fullscreen. */
      restoreOnExit: z.boolean().default(true),
      showExitHint: z.boolean().default(true),
    })
    .default({
      mode: 'standard',
      activePresetId: 'reading',
      presets: DEFAULT_PRESETS,
      revealDelay: 200,
      sensitivity: 6,
      animation: 'slide',
      panelOpacity: 0.9,
      perSite: {},
      rememberPerSite: true,
      restoreOnExit: true,
      showExitHint: true,
    }),
  layout: z
    .object({
      sidebarVisible: z.boolean().default(true),
      bookmarksBarVisible: z.boolean().default(false),
      sidebarSide: z.enum(['left', 'right']).default('left'),
    })
    .default({ sidebarVisible: true, bookmarksBarVisible: false, sidebarSide: 'left' }),
  keybindings: z.object(keybindingShape).default({}),
  search: z
    .object({
      engine: z.string().default('google'),
      customTemplate: z.string().max(512).nullable().default(null),
      suggestions: z.boolean().default(true),
    })
    .default({ engine: 'google', customTemplate: null, suggestions: true }),
  startup: z
    .object({
      restoreSession: z.boolean().default(true),
      homepage: z.string().max(2048).default('aether://newtab/'),
    })
    .default({ restoreSession: true, homepage: 'aether://newtab/' }),
  performance: z
    .object({
      mode: z.enum(['performance', 'balanced', 'eco']).default('balanced'),
      sleepAfterMinutes: z.number().int().min(0).max(720).nullable().default(null),
      hardwareAcceleration: z.boolean().default(true),
      /** Kept from before effectsQuality: turning it off still means low effects under "auto". */
      heavyEffects: z.boolean().default(true),
      /** Quality of visual effects; see src/shared/performance.ts. */
      effectsQuality: z.enum(['auto', 'high', 'medium', 'low', 'off']).default('auto'),
      pauseBackgroundAnimations: z.boolean().default(true),
      /**
       * Energy Saver: low effects, no tab pictures for the palette and tabs asleep after at most
       * 10 minutes. 'battery' turns it on only while the computer runs on battery (Battery Saver).
       */
      energySaver: z.enum(['off', 'battery', 'always']).default('off'),
      /**
       * Memory Manager preset (src/shared/memory.ts). 'auto' keeps the older behaviour: tabs sleep
       * after the Memory Saver time or the performance mode's, with no limit of awake tabs.
       */
      memoryMode: z.enum(['auto', 'disabled', 'balanced', 'aggressive', 'custom']).default('auto'),
      /** Custom: the most background tabs kept awake (0 = no limit). */
      maxLiveTabs: z.number().int().min(0).max(50).default(0),
      /** Sites whose tabs never go to sleep by themselves (host names; subdomains included). */
      sleepExceptions: z.array(z.string().min(1).max(253)).max(200).default([]),
      /** When the computer is short of memory: put the oldest background tabs to sleep, or do nothing. */
      lowMemory: z.enum(['sleep', 'nothing']).default('sleep'),
      /** How often widgets that read live figures refresh. */
      widgetUpdates: z.enum(['live', 'slow', 'paused']).default('live'),
      /** Lite Mode for slower computers (src/shared/memory.ts, src/shared/performance.ts). */
      lite: z.boolean().default(false),
    })
    .default({
      mode: 'balanced',
      sleepAfterMinutes: null,
      hardwareAcceleration: true,
      heavyEffects: true,
      effectsQuality: 'auto',
      pauseBackgroundAnimations: true,
      energySaver: 'off',
      memoryMode: 'auto',
      maxLiveTabs: 0,
      sleepExceptions: [],
      lowMemory: 'sleep',
      widgetUpdates: 'live',
      lite: false,
    }),
  /** Browser modes (src/shared/browser-modes.ts): which is on and what each one keeps. */
  browserModes: z
    .object({
      active: z.enum(BROWSER_MODE_IDS).default('standard'),
      /** The mode used before the current one, for Ctrl+Shift+G. */
      previous: z.enum(BROWSER_MODE_IDS).default('standard'),
      saved: z
        .partialRecord(z.enum(BROWSER_MODE_IDS), z.object({ appearance: z.record(z.string(), z.unknown()).optional(), performance: z.record(z.string(), z.unknown()).optional() }))
        .default({}),
      /** Show Aether's memory and processor use in the toolbar while Gaming is on. */
      gameHud: z.boolean().default(true),
      /** Offer to stop a local AI answer that is being written when Gaming starts. */
      offerStopAi: z.boolean().default(true),
    })
    .default({ active: 'standard', previous: 'standard', saved: {}, gameHud: true, offerStopAi: true }),
  privacy: z
    .object({
      sendGlobalPrivacyControl: z.boolean().default(true),
      clearOnExit: z.boolean().default(false),
      httpsWarning: z.boolean().default(true),
    })
    .default({ sendGlobalPrivacyControl: true, clearOnExit: false, httpsWarning: true }),
  downloads: z
    .object({
      askWhereToSave: z.boolean().default(false),
      directory: z.string().max(4096).nullable().default(null),
      /** A system notification when a download finishes while Aether is not in front. */
      notify: z.boolean().default(true),
    })
    .default({ askWhereToSave: false, directory: null, notify: true }),
  ai: z
    .object({
      providers: z
        .array(
          z.object({
            id: z.string().min(1).max(64),
            kind: z.enum(['openai', 'openrouter', 'anthropic', 'gemini', 'deepseek', 'ollama', 'lmstudio', 'magnitude', 'openai-compatible']),
            name: z.string().min(1).max(64),
            baseUrl: z.string().max(512),
            model: z.string().max(200).default(''),
            params: aiParamsSchema.default(() => aiParamsSchema.parse({})),
            timeouts: aiTimeoutsSchema.default(() => aiTimeoutsSchema.parse({})),
          }),
        )
        .max(20)
        .default([]),
      activeProviderId: z.string().nullable().default(null),
      confirmBeforeSendingPage: z.boolean().default(true),
      maxPageCharacters: z.number().int().min(1000).max(200000).default(24000),
      /** Modes the user wrote: a name, a system prompt and an optional temperature. */
      customModes: z
        .array(
          z.object({
            id: z.string().min(1).max(64),
            name: z.string().min(1).max(60),
            systemPrompt: z.string().max(8000),
            temperature: z.number().min(0).max(2).nullable().default(null),
          }),
        )
        .max(30)
        .default([]),
      /** Mode used for new chats. */
      defaultMode: z.string().max(64).default('general'),
      /** Aether 2.3: send a message to the mode that fits it when no mode was picked (see shared/ai-routing.ts). */
      smartRouting: z.boolean().default(false),
      /**
       * Per mode: which connection and model to use, and sampling values that replace the
       * connection's for that mode. Unset fields fall back to the chat's connection.
       */
      modeSettings: z.record(z.string().max(64), aiModeSettingsSchema).default({}),
      /** Remove card numbers, API keys and passwords from page text and attached files before sending. */
      redactSensitive: z.boolean().default(true),
    })
    .default({
      providers: [],
      activeProviderId: null,
      confirmBeforeSendingPage: true,
      maxPageCharacters: 24000,
      customModes: [],
      defaultMode: 'general',
      smartRouting: false,
      modeSettings: {},
      redactSensitive: true,
    }),
  developer: z
    .object({
      enabled: z.boolean().default(false),
      projects: z
        .array(z.object({ id: z.string(), name: z.string().max(80), url: z.string().max(2048) }))
        .max(100)
        .default([]),
    })
    .default({ enabled: false, projects: [] }),
  dashboard: dashboardSchema.default(() => dashboardSchema.parse({})),
  /** The widget panel opened from the toolbar (src/shared/widget-panel.ts). */
  widgetPanel: widgetPanelSchema,
  /** Mouse actions on tabs (Settings → Mouse & keyboard). */
  tabActions: z
    .object({
      doubleClick: z.enum(['none', 'close', 'duplicate', 'pin', 'mute', 'sleep']).default('none'),
      middleClick: z.enum(['close', 'none', 'duplicate', 'sleep']).default('close'),
      /** A double click on the empty part of the tab bar. */
      emptyDoubleClick: z.enum(['newTab', 'reopen', 'none']).default('newTab'),
    })
    .default({ doubleClick: 'none', middleClick: 'close', emptyDoubleClick: 'newTab' }),
  /** Aether Shield: blocking of advertising and tracking requests (src/main/shield). */
  shield: z
    .object({
      enabled: z.boolean().default(true),
      ads: z.boolean().default(true),
      trackers: z.boolean().default(true),
      /** Per site (host name): 'off' allows everything there, 'trackers' blocks only trackers. */
      sites: z.record(z.string().min(1).max(253), z.enum(['off', 'trackers'])).default({}),
      /** The user's own rules (src/shared/shield-rules.ts parseCustomRules). */
      customRules: z.string().max(20_000).default(''),
    })
    .default({ enabled: true, ads: true, trackers: true, sites: {}, customRules: '' }),
  /** Sites pinned in the sidebar (src/shared/quick-access.ts). */
  quickAccess: quickAccessSchema,
  /** The floating AI HUD over the page (src/shared/hud.ts). */
  hud: hudSchema.default(() => hudSchema.parse({})),
  /** The AI Screen Assistant (src/shared/screen-ai.ts). What it may send where is not kept here. */
  screenAi: screenAiSchema.default(() => screenAiSchema.parse({})),
  reader: z
    .object({
      theme: z.enum(['auto', 'light', 'dark', 'sepia']).default('auto'),
      font: z.enum(['serif', 'sans', 'mono']).default('serif'),
      fontSize: z.number().min(13).max(32).default(19),
      lineHeight: z.number().min(1.2).max(2.4).default(1.65),
      width: z.number().min(420).max(1200).default(700),
    })
    .default({ theme: 'auto', font: 'serif', fontSize: 19, lineHeight: 1.65, width: 700 }),
  extensions: z
    .object({
      paths: z.array(z.string().max(4096)).max(50).default([]),
      /** Folders that are in the list but turned off. */
      disabled: z.array(z.string().max(4096)).max(50).default([]),
      /** Folders whose extension has a button in the toolbar. */
      pinned: z.array(z.string().max(4096)).max(50).default([]),
    })
    .default({ paths: [], disabled: [], pinned: [] }),
  savedThemes: z
    .array(z.object({ id: z.string(), name: z.string().max(80), appearance: z.record(z.string(), z.unknown()) }))
    .max(30)
    .default([]),
});

export type Settings = z.infer<typeof settingsSchema>;
export type Appearance = Settings['appearance'];
export type AiProviderConfig = Settings['ai']['providers'][number];
export type AiProviderKind = AiProviderConfig['kind'];
export type AiParams = z.infer<typeof aiParamsSchema>;
export type AiTimeouts = z.infer<typeof aiTimeoutsSchema>;
export type AiCustomMode = Settings['ai']['customModes'][number];

export function defaultSettings(): Settings {
  return settingsSchema.parse({});
}

/** Effective keybindings: defaults for the platform overlaid with the user's changes. */
export function effectiveKeybindings(settings: Settings, platform: string): Record<CommandId, string | null> {
  const defaults = defaultKeybindings(platform);
  const result = { ...defaults };
  for (const [id, accel] of Object.entries(settings.keybindings)) {
    if (accel !== undefined) result[id as CommandId] = accel as string | null;
  }
  return result;
}

type DeepPartial<T> = T extends unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;
export type SettingsPatch = DeepPartial<Settings>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function deepMerge<T>(target: T, patch: unknown): T {
  if (!isPlainObject(target) || !isPlainObject(patch)) return (patch === undefined ? target : patch) as T;
  const out: Record<string, unknown> = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const current = out[key];
    out[key] = isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value;
  }
  return out as T;
}

/** Applies a patch and validates the result. Throws a ZodError for invalid input. */
export function applySettingsPatch(current: Settings, patch: SettingsPatch): Settings {
  return settingsSchema.parse(deepMerge(current, patch));
}

/** Parses stored or imported settings, falling back to defaults for anything invalid. */
export function parseSettingsLenient(raw: unknown): Settings {
  const full = settingsSchema.safeParse(raw);
  if (full.success) return full.data;
  // Keep every section that is valid on its own, reset the rest.
  const result = defaultSettings() as Record<string, unknown>;
  if (isPlainObject(raw)) {
    for (const [key, schema] of Object.entries(settingsSchema.shape)) {
      const parsed = (schema as z.ZodType).safeParse(raw[key]);
      if (parsed.success) result[key] = parsed.data;
    }
  }
  return result as Settings;
}

/** Appearance export format used by Aether Studio. */
export const appearanceExportSchema = z.object({
  format: z.literal('aether-appearance'),
  version: z.literal(1),
  appearance: appearanceSchema,
  fullscreen: settingsSchema.shape.fullscreen.unwrap().partial().optional(),
});
export type AppearanceExport = z.infer<typeof appearanceExportSchema>;
