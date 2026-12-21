/**
 * Performance modes and the quality of visual effects, resolved the same way in every
 * renderer (the browser UI, internal pages and the extensions panel).
 *
 * Effects quality, from most to least work:
 *   high    animated shader background (30 fps, half resolution), liquid glass refraction,
 *           blur as set in Aether Studio;
 *   medium  shader at 15 fps and lower resolution, no liquid refraction;
 *   low     still gradient instead of the shader, video backgrounds paused, blur capped;
 *   off     still gradient, no blur and no glass: plain, nearly opaque panels.
 * "auto" picks one from the performance mode, battery power, whether WebGL has graphics
 * acceleration, and the system's reduced-transparency and reduced-motion settings.
 * Without acceleration the shader is drawn by the processor (SwiftShader): measured at about
 * 70% of one core at High in docs/PERFORMANCE.md, so "auto" keeps a still background there.
 */
import { msg } from './i18n';
import type { Settings } from './settings';

export const EFFECTS_QUALITIES = ['auto', 'high', 'medium', 'low', 'off'] as const;
export type EffectsQuality = (typeof EFFECTS_QUALITIES)[number];
export type ResolvedEffects = Exclude<EffectsQuality, 'auto'>;

export interface EffectsEnvironment {
  onBattery: boolean;
  /** The system asks for less transparency (macOS, Windows). */
  reducedTransparency: boolean;
  /** The system or Aether Studio asks for less motion. */
  reducedMotion: boolean;
  /** WebGL runs without graphics acceleration, so animation costs processor time. */
  softwareGraphics?: boolean;
}

export interface EffectsDecision {
  quality: ResolvedEffects;
  /** Why "auto" chose this quality, in a few words; empty when the user chose it. */
  reason: string;
}

/** Whether Energy Saver is on right now ("always", or "battery" while on battery power). */
export function energySaverActive(performance: Pick<Settings['performance'], 'energySaver'>, onBattery: boolean): boolean {
  const saver = performance.energySaver ?? 'off';
  return saver === 'always' || (saver === 'battery' && onBattery);
}

/** The longest a background tab stays awake while Energy Saver is on. */
export const ENERGY_SAVER_SLEEP_MINUTES = 10;

export function resolveEffects(performance: Settings['performance'], env: EffectsEnvironment): EffectsDecision {
  const chosen = performance.effectsQuality ?? 'auto';
  // Lite Mode: still backgrounds, simple glass, no WebGL effects, whatever else is chosen.
  if (performance.lite && chosen !== 'off') return { quality: 'low', reason: msg('Lite Mode') };
  // Energy Saver wins over a chosen quality, except "off", which uses even less.
  if (energySaverActive(performance, env.onBattery) && chosen !== 'off') {
    return { quality: 'low', reason: performance.energySaver === 'battery' ? msg('Battery Saver') : msg('Energy Saver') };
  }
  if (chosen !== 'auto') return { quality: chosen, reason: '' };
  // The older on/off switch for heavy effects still counts when the user turned it off.
  if (performance.heavyEffects === false) return { quality: 'low', reason: msg('heavy effects are turned off') };
  if (env.reducedTransparency) return { quality: 'low', reason: msg('the system asks for less transparency') };
  if (env.softwareGraphics) return { quality: 'low', reason: msg('no graphics acceleration for animation') };
  if (performance.mode === 'eco') return { quality: 'low', reason: msg('Eco mode') };
  if (performance.mode === 'performance') return { quality: 'high', reason: msg('Performance mode') };
  if (env.onBattery) return { quality: 'medium', reason: msg('running on battery') };
  return { quality: 'high', reason: msg('Balanced mode on mains power') };
}

/** Frame rate and resolution of the shader background, or null for a still gradient. */
export function shaderBudget(quality: ResolvedEffects): { fps: number; scale: number } | null {
  if (quality === 'high') return { fps: 30, scale: 0.5 };
  if (quality === 'medium') return { fps: 15, scale: 0.35 };
  return null;
}

/** The blur radius actually used for glass panels. */
export function effectiveBlur(quality: ResolvedEffects, blur: number): number {
  if (quality === 'off') return 0;
  if (quality === 'low') return Math.min(blur, 12);
  return blur;
}

/** Whether moving backgrounds (shader, video, animated logo) may run. */
export function animatedBackgrounds(quality: ResolvedEffects, reducedMotion: boolean): boolean {
  return !reducedMotion && (quality === 'high' || quality === 'medium');
}

/** Eco mode and Energy Saver skip the pictures of tabs taken for the command palette's previews. */
export function capturesTabPreviews(performance: Settings['performance'], onBattery = false): boolean {
  return performance.mode !== 'eco' && !energySaverActive(performance, onBattery);
}
