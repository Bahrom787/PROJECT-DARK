/**
 * Aether Contour Engine: outlines, glow and shadows of the browser's own panels and controls.
 *
 * A preset gives the style for every element; "Custom" uses the user's own style for all of
 * them; per-element changes apply on top of either. The result is a set of CSS custom
 * properties per element (box-shadow, radius, padding, an optional gradient ring), written by
 * the renderer's theme code. Outlines are drawn with box-shadow and, for gradients, a masked
 * ring, so they never change the size of an element or the layout of a page. Sites are not
 * touched: only Aether's interface is outlined.
 */
import { z } from 'zod';
import { msg } from './i18n';

export const CONTOUR_ELEMENTS = ['window', 'sidebar', 'address', 'activeTab', 'tab', 'button', 'aiPanel', 'newTab', 'widget', 'menu'] as const;
export type ContourElement = (typeof CONTOUR_ELEMENTS)[number];

export const CONTOUR_ELEMENT_LABELS: Record<ContourElement, string> = {
  window: msg('Browser window'),
  sidebar: msg('Sidebar'),
  address: msg('Address bar'),
  activeTab: msg('Active tab'),
  tab: msg('Inactive tabs'),
  button: msg('Buttons'),
  aiPanel: msg('AI panel'),
  newTab: msg('Start page'),
  widget: msg('Widgets'),
  menu: msg('Menus'),
};

export const CONTOUR_PRESETS = ['default', 'none', 'soft', 'neon', 'gradient', 'glass', 'minimal', 'floating', 'custom'] as const;
export type ContourPreset = (typeof CONTOUR_PRESETS)[number];

export const CONTOUR_PRESET_LABELS: Record<ContourPreset, string> = {
  default: msg('Theme default'),
  none: msg('No Border'),
  soft: msg('Soft Border'),
  neon: msg('Neon'),
  gradient: msg('Gradient'),
  glass: msg('Glass Outline'),
  minimal: msg('Minimal Outline'),
  floating: msg('Floating'),
  custom: msg('Custom'),
};

const colour = z.string().min(3).max(64).regex(/^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/);

export const contourStyleSchema = z.object({
  /** Outline thickness in pixels. */
  width: z.number().min(0).max(8),
  /** null: the theme's border colour (the accent for the active tab). */
  color: colour.nullable(),
  opacity: z.number().min(0).max(1),
  /** Corner radius in pixels; null keeps the theme's. */
  radius: z.number().min(0).max(32).nullable(),
  /** null: the theme's accent colour. */
  glowColor: colour.nullable(),
  /** 0 = no glow. */
  glow: z.number().min(0).max(1),
  /** Blur of the drop shadow in pixels; 0 = no shadow. */
  shadow: z.number().min(0).max(48),
  shadowOpacity: z.number().min(0).max(1),
  /** Inner spacing in pixels added to the element's own; null keeps it. */
  padding: z.number().min(0).max(16).nullable(),
  /** Outer spacing in pixels; null keeps it. */
  margin: z.number().min(0).max(16).nullable(),
  gradient: z.object({
    enabled: z.boolean(),
    from: colour.nullable(),
    to: colour.nullable(),
    angle: z.number().min(0).max(360),
  }),
});
export type ContourStyle = z.infer<typeof contourStyleSchema>;

export const BASE_STYLE: ContourStyle = {
  width: 1,
  color: null,
  opacity: 1,
  radius: null,
  glowColor: null,
  glow: 0,
  shadow: 0,
  shadowOpacity: 0.3,
  padding: null,
  margin: null,
  gradient: { enabled: false, from: null, to: null, angle: 135 },
};

export const contoursSchema = z
  .object({
    preset: z.enum(CONTOUR_PRESETS).default('default'),
    /** The user's own style for every element, used by "Custom". */
    all: contourStyleSchema.default(BASE_STYLE),
    /** Changes for single elements, on top of the preset or the custom style. */
    elements: z.partialRecord(z.enum(CONTOUR_ELEMENTS), contourStyleSchema.partial()).default({}),
  })
  .default({ preset: 'default', all: BASE_STYLE, elements: {} });
export type Contours = z.infer<typeof contoursSchema>;

type Partial2 = Partial<Omit<ContourStyle, 'gradient'>> & { gradient?: Partial<ContourStyle['gradient']> };

const PRESETS: Record<Exclude<ContourPreset, 'default' | 'custom'>, { all: Partial2; elements?: Partial<Record<ContourElement, Partial2>> }> = {
  none: { all: { width: 0, opacity: 0 } },
  soft: { all: { width: 1, opacity: 0.6, shadow: 10, shadowOpacity: 0.18 }, elements: { activeTab: { opacity: 0.9 } } },
  neon: {
    all: { width: 1, opacity: 0.85, glow: 0.45, shadow: 0 },
    elements: { activeTab: { width: 2, glow: 0.8 }, address: { glow: 0.6 }, button: { width: 0, glow: 0 }, tab: { opacity: 0.35, glow: 0 } },
  },
  gradient: { all: { width: 1.5, gradient: { enabled: true, angle: 135 } }, elements: { tab: { width: 1, opacity: 0.5 }, button: { width: 0 } } },
  glass: { all: { width: 1, color: 'rgba(255, 255, 255, 0.35)', opacity: 1, shadow: 18, shadowOpacity: 0.22 }, elements: { button: { width: 0 } } },
  minimal: { all: { width: 1, opacity: 0.35 }, elements: { button: { width: 0 }, tab: { width: 0 }, activeTab: { width: 1, opacity: 0.7 } } },
  floating: { all: { width: 0, shadow: 28, shadowOpacity: 0.38 }, elements: { button: { shadow: 0 }, tab: { shadow: 0 }, activeTab: { shadow: 10 }, window: { margin: 6 } } },
};

function merge(style: ContourStyle, patch: Partial2 | undefined): ContourStyle {
  if (!patch) return style;
  return { ...style, ...patch, gradient: { ...style.gradient, ...(patch.gradient ?? {}) } } as ContourStyle;
}

/** The style of each element, or null for an element left as the theme draws it. */
export function resolveContourStyles(contours: Contours): Record<ContourElement, ContourStyle | null> {
  const out = {} as Record<ContourElement, ContourStyle | null>;
  for (const el of CONTOUR_ELEMENTS) {
    const own = contours.elements[el];
    if (contours.preset === 'default') {
      out[el] = own ? merge(BASE_STYLE, own) : null;
      continue;
    }
    const base = contours.preset === 'custom' ? contours.all : merge(merge(BASE_STYLE, PRESETS[contours.preset].all), PRESETS[contours.preset].elements?.[el]);
    out[el] = merge(base, own);
  }
  return out;
}

export interface ContourColours {
  border: string;
  accent: string;
  gradientEnd: string;
}

/** Mixes a colour with an alpha value; accepts #rgb, #rrggbb(aa) and rgb()/rgba(). */
export function colourWithAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (color.startsWith('#')) {
    let hex = color.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const own = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return `rgba(${r}, ${g}, ${b}, ${Math.round(a * own * 1000) / 1000})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m?.[1]) {
    const parts = m[1].split(',').map((p) => p.trim());
    const own = parts[3] !== undefined ? Number.parseFloat(parts[3]) : 1;
    return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${Math.round(a * (Number.isFinite(own) ? own : 1) * 1000) / 1000})`;
  }
  return color;
}

/** CSS custom properties for one element. */
export function contourVars(el: ContourElement, style: ContourStyle, colours: ContourColours): Record<string, string> {
  const line = colourWithAlpha(style.color ?? (el === 'activeTab' ? colours.accent : colours.border), style.opacity);
  const glowColour = colourWithAlpha(style.glowColor ?? colours.accent, Math.min(1, style.glow * 0.9 + 0.1));
  const shadows: string[] = [];
  // A gradient ring is drawn by a masked pseudo-element instead of the inset line.
  if (style.width > 0 && style.opacity > 0 && !style.gradient.enabled) shadows.push(`inset 0 0 0 ${style.width}px ${line}`);
  if (style.glow > 0) shadows.push(`0 0 ${Math.round(4 + style.glow * 20)}px ${Math.round(style.glow * 3)}px ${glowColour}`);
  if (style.shadow > 0 && style.shadowOpacity > 0) shadows.push(`0 ${Math.round(style.shadow / 3)}px ${style.shadow}px rgba(0, 0, 0, ${style.shadowOpacity})`);
  const p = `--ae-c-${el}`;
  const vars: Record<string, string> = {
    [`${p}-shadow`]: shadows.length ? shadows.join(', ') : 'none',
    [`${p}-ring-w`]: style.gradient.enabled && style.width > 0 ? `${style.width}px` : '0px',
    [`${p}-ring`]: style.gradient.enabled
      ? `linear-gradient(${style.gradient.angle}deg, ${colourWithAlpha(style.gradient.from ?? colours.accent, style.opacity)}, ${colourWithAlpha(style.gradient.to ?? colours.gradientEnd, style.opacity)})`
      : 'none',
  };
  if (style.radius !== null) vars[`${p}-radius`] = `${style.radius}px`;
  if (style.padding !== null) vars[`${p}-pad`] = `${style.padding}px`;
  if (style.margin !== null) vars[`${p}-margin`] = `${style.margin}px`;
  return vars;
}

/** Names of every custom property contourVars may write, so stale ones can be removed. */
export function allContourVarNames(): string[] {
  return CONTOUR_ELEMENTS.flatMap((el) => ['shadow', 'ring-w', 'ring', 'radius', 'pad', 'margin'].map((k) => `--ae-c-${el}-${k}`));
}

/** Where each element is in Aether's markup. Buttons are found by their classes. */
const SELECTORS: Record<ContourElement, string> = {
  window: '[data-contour="window"]',
  sidebar: '[data-contour="sidebar"]',
  // While typing, the address bar keeps its focus ring.
  address: '[data-contour="address"]:not(:focus-within)',
  tab: '[data-contour="tab"]',
  activeTab: '[data-contour="activeTab"]',
  button: '.ae-btn, .ae-icon-btn',
  aiPanel: '[data-contour="aiPanel"]',
  newTab: '[data-contour="newTab"]',
  widget: '[data-contour="widget"]',
  menu: '[data-contour="menu"]',
};

/** Root attribute that switches one element's rules on (set by the renderer). */
export function contourFlag(el: ContourElement, part: '' | 'r' | 'p' | 'm' | 'g'): string {
  return `data-c-${el.toLowerCase()}${part ? `-${part}` : ''}`;
}

/**
 * The style sheet of the Contour Engine. Each rule waits for its flag on the root element, so an
 * element left at the theme's look keeps its own borders and shadows. Inactive tabs come before
 * the active tab, so the active tab's rules win.
 */
export function contourCss(): string {
  const order: ContourElement[] = ['window', 'sidebar', 'address', 'tab', 'activeTab', 'button', 'aiPanel', 'newTab', 'widget', 'menu'];
  return order
    .map((el) => {
      const sel = SELECTORS[el]
        .split(',')
        .map((s) => s.trim());
      const under = (flag: string, extra = '') => sel.map((s) => `html[${flag}] ${s}${extra}`).join(', ');
      return [
        `${under(contourFlag(el, ''))} { box-shadow: var(--ae-c-${el}-shadow) !important; border-color: transparent !important; }`,
        `${under(contourFlag(el, 'r'))} { border-radius: var(--ae-c-${el}-radius) !important; }`,
        `${under(contourFlag(el, 'p'))} { padding: var(--ae-c-${el}-pad) !important; }`,
        `${under(contourFlag(el, 'm'))} { margin: var(--ae-c-${el}-margin) !important; }`,
        `${under(contourFlag(el, 'g'))} { position: relative; }`,
        `${under(contourFlag(el, 'g'), '::before')} { content: ''; pointer-events: none; position: absolute; inset: 0; border-radius: inherit; padding: var(--ae-c-${el}-ring-w); background: var(--ae-c-${el}-ring); mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; z-index: 1; }`,
      ].join('\n');
    })
    .join('\n');
}

/** The style a preset gives every element before per-element changes (the starting point of "Custom"). */
export function presetBaseStyle(preset: ContourPreset, custom: ContourStyle): ContourStyle {
  if (preset === 'custom') return custom;
  if (preset === 'default') return BASE_STYLE;
  return merge(BASE_STYLE, PRESETS[preset].all);
}
