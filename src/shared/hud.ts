/**
 * Ambient AI HUD: a small assistant window that floats over the page (Aether 2.2).
 *
 * The HUD is a native view of its own above the page (main/managers/ai-hud.ts), so the page
 * keeps its size, its tab and, until the user clicks into the HUD, the keyboard. This file holds
 * what both sides need: the settings, where the HUD goes on screen, the quick actions and the
 * short-answer instruction.
 */
import { z } from 'zod';
import { msg } from './i18n';
import type { Rect } from './types';

export const HUD_ANCHORS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const;
export type HudAnchor = (typeof HUD_ANCHORS)[number];

export const HUD_PRESETS = ['liquid-glass', 'minimal', 'custom'] as const;
export type HudPreset = (typeof HUD_PRESETS)[number];

export const HUD_FONTS = ['system', 'sans', 'serif', 'mono'] as const;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const HUD_MIN = { width: 260, height: 150 } as const;
export const HUD_MAX = { width: 1600, height: 1400 } as const;

/** Aether 2.3: three sizes, and "custom" once resized by hand. */
export const HUD_SIZES = ['compact', 'standard', 'expanded', 'custom'] as const;
export type HudSize = (typeof HUD_SIZES)[number];
export const HUD_SIZE_PRESETS: Record<Exclude<HudSize, 'custom'>, { width: number; height: number }> = {
  compact: { width: 300, height: 220 },
  standard: { width: 380, height: 440 },
  expanded: { width: 600, height: 680 },
};

const hudModelSchema = z.object({ providerId: z.string().min(1).max(64), model: z.string().min(1).max(256) });

/** The model picked in the HUD, if it belongs to the connection the request goes to. */
export function hudModelFor(picked: { providerId: string; model: string } | null, targetProviderId: string | null): string | null {
  return picked && targetProviderId && picked.providerId === targetProviderId ? picked.model : null;
}

export const hudTemplateSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  prompt: z.string().min(1).max(2000),
  /** What the template attaches: the selected text, the page, or nothing. */
  source: z.enum(['selection', 'page', 'none']).default('selection'),
});
export type HudTemplate = z.infer<typeof hudTemplateSchema>;

export const hudSchema = z.object({
  /** The hotkey (ai.hud) opens the HUD with the keyboard in its input; off: it only appears. */
  focusOnShortcut: z.boolean().default(true),
  /** Pinned: stays on screen when the tab changes. Unpinned: hides on a tab change. */
  pinned: z.boolean().default(false),
  /** Ask the model for brief answers in the HUD. */
  shortAnswers: z.boolean().default(true),
  /** Optional token limit for HUD answers; null leaves it to the connection. */
  maxTokens: z.number().int().min(64).max(32_000).nullable().default(null),
  /** Sent only when the model lists this value in its reasoning efforts (see listedEfforts). */
  reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).nullable().default(null),
  preset: z.enum(HUD_PRESETS).default('liquid-glass'),
  anchor: z.enum(HUD_ANCHORS).default('top-right'),
  /** Distance from the anchored corner of the page area, in pixels. */
  offsetX: z.number().int().min(0).max(8000).default(16),
  offsetY: z.number().int().min(0).max(8000).default(16),
  width: z.number().int().min(HUD_MIN.width).max(HUD_MAX.width).default(380),
  height: z.number().int().min(HUD_MIN.height).max(HUD_MAX.height).default(440),
  opacity: z.number().min(0.35).max(1).default(0.9),
  /** Blur of the page behind the HUD, in pixels (0 turns it off). */
  blur: z.number().int().min(0).max(40).default(16),
  radius: z.number().int().min(0).max(28).default(16),
  fontSize: z.number().int().min(11).max(22).default(13),
  font: z.enum(HUD_FONTS).default('system'),
  /** null follows the browser theme. */
  background: color.nullable().default(null),
  text: color.nullable().default(null),
  accent: color.nullable().default(null),
  templates: z.array(hudTemplateSchema).max(20).default([]),
  /** Aether 2.3: the size buttons in the header; "custom" once the user resized by the corner. */
  size: z.enum(HUD_SIZES).default('standard'),
  /** A model picked in the HUD, used while the request goes to that connection. */
  model: hudModelSchema.nullable().default(null),
});
export type HudSettings = z.infer<typeof hudSchema>;

/**
 * What the HUD page may change about itself (pin, effort, its place and size). Written out
 * without defaults: a patch must hold only what it changes, or it would reset the rest.
 */
export const hudSelfPatchSchema = z
  .object({
    pinned: z.boolean(),
    shortAnswers: z.boolean(),
    reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).nullable(),
    offsetX: z.number().int().min(0).max(8000),
    offsetY: z.number().int().min(0).max(8000),
    width: z.number().int().min(HUD_MIN.width).max(HUD_MAX.width),
    height: z.number().int().min(HUD_MIN.height).max(HUD_MAX.height),
    size: z.enum(HUD_SIZES),
    model: hudModelSchema.nullable(),
  })
  .partial()
  .strict();

/** The look of each preset; "custom" uses the user's own values. */
export function hudLook(s: HudSettings): Pick<HudSettings, 'opacity' | 'blur' | 'radius'> & { border: boolean } {
  if (s.preset === 'liquid-glass') return { opacity: Math.min(s.opacity, 0.82), blur: Math.max(s.blur, 14), radius: Math.max(s.radius, 16), border: true };
  if (s.preset === 'minimal') return { opacity: Math.max(s.opacity, 0.96), blur: 0, radius: Math.min(s.radius, 10), border: false };
  return { opacity: s.opacity, blur: s.blur, radius: s.radius, border: true };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Where the HUD goes, in window coordinates, inside the page area. In full-screen mode it
 * covers the page area. The size shrinks to fit a small window; the place is kept inside it.
 */
export function hudBounds(area: Rect, s: Pick<HudSettings, 'anchor' | 'offsetX' | 'offsetY' | 'width' | 'height'>, fullscreen: boolean): Rect {
  if (fullscreen) return { x: area.x, y: area.y, width: Math.max(0, area.width), height: Math.max(0, area.height) };
  const width = Math.round(clamp(s.width, Math.min(HUD_MIN.width, area.width), Math.max(0, area.width)));
  const height = Math.round(clamp(s.height, Math.min(HUD_MIN.height, area.height), Math.max(0, area.height)));
  const right = s.anchor.endsWith('right');
  const bottom = s.anchor.startsWith('bottom');
  const maxX = Math.max(0, area.width - width);
  const maxY = Math.max(0, area.height - height);
  const dx = clamp(s.offsetX, 0, maxX);
  const dy = clamp(s.offsetY, 0, maxY);
  return {
    x: Math.round(area.x + (right ? area.width - width - dx : dx)),
    y: Math.round(area.y + (bottom ? area.height - height - dy : dy)),
    width,
    height,
  };
}

/** New offsets after the HUD was dragged by (dx, dy) pixels from where it was. */
export function draggedOffsets(start: Pick<HudSettings, 'anchor' | 'offsetX' | 'offsetY'>, dx: number, dy: number, area: Rect, size: { width: number; height: number }): { offsetX: number; offsetY: number } {
  const right = start.anchor.endsWith('right');
  const bottom = start.anchor.startsWith('bottom');
  const maxX = Math.max(0, area.width - size.width);
  const maxY = Math.max(0, area.height - size.height);
  return {
    offsetX: Math.round(clamp(start.offsetX + (right ? -dx : dx), 0, maxX)),
    offsetY: Math.round(clamp(start.offsetY + (bottom ? -dy : dy), 0, maxY)),
  };
}

/**
 * New size after the resize handle was dragged by (dx, dy). The handle sits on the corner
 * away from the anchor, so dragging it outward always grows the HUD.
 */
export function resizedSize(start: Pick<HudSettings, 'anchor' | 'width' | 'height'>, dx: number, dy: number, area: Rect): { width: number; height: number } {
  const right = start.anchor.endsWith('right');
  const bottom = start.anchor.startsWith('bottom');
  return {
    width: Math.round(clamp(start.width + (right ? -dx : dx), HUD_MIN.width, Math.min(HUD_MAX.width, Math.max(HUD_MIN.width, area.width)))),
    height: Math.round(clamp(start.height + (bottom ? -dy : dy), HUD_MIN.height, Math.min(HUD_MAX.height, Math.max(HUD_MIN.height, area.height)))),
  };
}

/** Added to the system prompt in the HUD when short answers are on. Stays in English. */
export const HUD_SHORT_PROMPT =
  'You are shown in a small floating window over the page the user is reading. Answer briefly: at most about 120 words, short paragraphs or up to 5 bullet points, the key answer first. Give more only when the user asks for detail.';

export type HudActionId = 'explain' | 'translate' | 'summarize-page' | 'code' | 'study' | 'ask-page';

export interface HudAction {
  id: HudActionId;
  label: string;
  /** Goes to the model (English). {language} is replaced with the target language. */
  prompt: string;
  /** Where the text comes from. 'selection-or-page' uses the selection, else the whole page. */
  source: 'selection' | 'page' | 'selection-or-page';
  mode: string | null;
}

export const HUD_ACTIONS: readonly HudAction[] = [
  { id: 'explain', label: msg('Explain'), prompt: 'Explain the selected text in simple words.', source: 'selection', mode: null },
  { id: 'translate', label: msg('Translate'), prompt: 'Translate the selected text into {language}. Reply with the translation only.', source: 'selection', mode: null },
  { id: 'summarize-page', label: msg('Summarize page'), prompt: 'Summarize this page in a few short bullet points.', source: 'page', mode: 'summarize' },
  { id: 'code', label: msg('Analyze code'), prompt: 'Explain what this code does, step by step, and point out possible bugs.', source: 'selection', mode: 'coding' },
  {
    id: 'study',
    label: msg('Explain the material'),
    prompt: 'Explain this study material as a patient teacher: the main idea, the key terms in simple words, and one short example. Do not solve graded test or exam questions for the student; explain the method instead.',
    source: 'selection-or-page',
    mode: 'study',
  },
  { id: 'ask-page', label: msg('Ask about the page'), prompt: '', source: 'page', mode: null },
];

export function findHudAction(id: string): HudAction | undefined {
  return HUD_ACTIONS.find((a) => a.id === id);
}

/** The language name for a translation prompt: the interface language, or English from it. */
export function translationTarget(locale: string): string {
  if (locale === 'ru') return 'Russian';
  if (locale === 'uz') return 'Uzbek';
  return 'English';
}

/** Region of the page the user picked for a picture, in page-area coordinates. */
export function normalizeRegion(a: { x: number; y: number }, b: { x: number; y: number }, area: { width: number; height: number }): Rect | null {
  const x1 = clamp(Math.min(a.x, b.x), 0, area.width);
  const y1 = clamp(Math.min(a.y, b.y), 0, area.height);
  const x2 = clamp(Math.max(a.x, b.x), 0, area.width);
  const y2 = clamp(Math.max(a.y, b.y), 0, area.height);
  const rect = { x: Math.round(x1), y: Math.round(y1), width: Math.round(x2 - x1), height: Math.round(y2 - y1) };
  return rect.width >= 8 && rect.height >= 8 ? rect : null;
}

/** Pause between two Liquid Glass captures of the page under the HUD. */
export const HUD_BACKDROP_INTERVAL_MS = 450;

/**
 * Captures the page under the HUD one at a time (Aether 2.3). Before, a timer asked for a new
 * capture every 450 ms whether or not the last one had come back: on a slow page captures piled
 * up, and an older picture could arrive after a newer one and replace it. Here the next capture
 * is asked for only after the last one arrived, and nothing is shown after stop().
 */
export function backdropLoop(
  capture: () => Promise<string | null>,
  show: (url: string | null) => void,
  intervalMs: number,
  timers: { set: (fn: () => void, ms: number) => unknown; clear: (handle: unknown) => void } = {
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  },
): { stop: () => void; inFlight: () => boolean } {
  let stopped = false;
  let busy = false;
  let timer: unknown = null;
  const tick = () => {
    timer = null;
    if (stopped || busy) return;
    busy = true;
    capture()
      .then(
        (url) => {
          if (!stopped) show(url);
        },
        () => undefined,
      )
      .finally(() => {
        busy = false;
        if (!stopped) timer = timers.set(tick, intervalMs);
      });
  };
  tick();
  return {
    stop: () => {
      stopped = true;
      if (timer !== null) timers.clear(timer);
      timer = null;
    },
    inFlight: () => busy,
  };
}

/** Phases of moving or resizing the HUD by its handles; cancel drops a move that was cut off. */
export const HUD_DRAG_PHASES = ['start', 'move', 'end', 'cancel'] as const;
export type HudDragPhase = (typeof HUD_DRAG_PHASES)[number];

type HudPlace = Pick<HudSettings, 'anchor' | 'offsetX' | 'offsetY' | 'width' | 'height'>;

/**
 * One move or resize of the HUD by its handles, as the main process sees it (Aether 2.3).
 * While the pointer moves, the place is only "live"; it is saved once, when the pointer is let go
 * on the HUD. A drag that is cut off (the pointer is lost, the HUD hides or goes full screen, a
 * second drag starts) is dropped: the HUD goes back to its saved place, and the temporary place
 * is neither kept on screen nor saved. Before, the temporary place stayed on screen after such a
 * cut, and the next save could write it.
 */
export class HudDragSession {
  private drag: { kind: 'move' | 'resize'; x: number; y: number; area: Rect; start: HudPlace } | null = null;
  private current: Partial<HudSettings> | null = null;

  /** The place and size while dragging, before they are saved. */
  get live(): Partial<HudSettings> | null {
    return this.current;
  }

  get active(): boolean {
    return this.drag !== null;
  }

  /**
   * Handles one pointer event. Returns what to save when the drag ended normally, or null.
   * `area` and `settings` are read only at the start.
   */
  step(kind: 'move' | 'resize', phase: HudDragPhase, x: number, y: number, area: Rect | null, settings: HudPlace, fullscreen: boolean): Partial<HudSettings> | null {
    if (phase === 'start') {
      this.cancel();
      if (!area || !(area.width > 0 && area.height > 0) || fullscreen) return null;
      const bounds = hudBounds(area, settings, false);
      this.drag = { kind, x, y, area, start: { anchor: settings.anchor, offsetX: settings.offsetX, offsetY: settings.offsetY, width: bounds.width, height: bounds.height } };
      return null;
    }
    const drag = this.drag;
    if (!drag || drag.kind !== kind) return null;
    if (phase === 'cancel') {
      this.cancel();
      return null;
    }
    const dx = x - drag.x;
    const dy = y - drag.y;
    this.current = kind === 'move' ? draggedOffsets(drag.start, dx, dy, drag.area, { width: drag.start.width, height: drag.start.height }) : resizedSize(drag.start, dx, dy, drag.area);
    if (phase !== 'end') return null;
    const patch = this.current;
    this.drag = null;
    this.current = null;
    return patch;
  }

  /** Drops a drag in progress and its temporary place. */
  cancel(): void {
    this.drag = null;
    this.current = null;
  }
}

/** The next size of the size button: compact → standard → expanded → compact. */
export function nextHudSize(size: HudSize): Exclude<HudSize, 'custom'> {
  return size === 'compact' ? 'standard' : size === 'standard' ? 'expanded' : 'compact';
}
