/**
 * Turns the active theme and the user's appearance settings into CSS custom properties.
 */
import { findTheme, resolveScheme, type Theme, type ThemeColors } from '@shared/themes';
import type { Settings } from '@shared/settings';
import { effectiveBlur, type ResolvedEffects } from '@shared/performance';
import { allContourVarNames, CONTOUR_ELEMENTS, contourCss, contourFlag, contourVars, resolveContourStyles } from '@shared/contours';

const FONTS: Record<Settings['appearance']['font'], string> = {
  inter: "'Inter Variable', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  mono: "'JetBrains Mono', 'Cascadia Code', 'SF Mono', Consolas, monospace",
};

export interface ResolvedTheme {
  theme: Theme;
  scheme: 'dark' | 'light';
  colors: ThemeColors;
}

export function resolveTheme(settings: Settings, systemDark: boolean, themeOverride?: string | null): ResolvedTheme {
  const theme = findTheme(themeOverride ?? settings.appearance.themeId, settings.appearance.customThemes as Theme[]);
  const scheme = resolveScheme(theme, settings.appearance.colorMode, systemDark);
  const colors = { ...(scheme === 'dark' ? theme.dark : theme.light) };
  if (settings.appearance.accent) colors.accent = settings.appearance.accent;
  return { theme, scheme, colors };
}

/** Mixes a colour with an alpha value, accepting #rgb, #rrggbb and rgba() inputs. */
export function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (color.startsWith('#')) {
    let hex = color.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m?.[1]) {
    const [r, g, b] = m[1].split(',').map((p) => p.trim());
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return color;
}

/**
 * Applies the theme. `effects` is the quality from useEffects(); without it the older
 * heavy-effects switch decides between high and low.
 */
export function applyAppearance(settings: Settings, systemDark: boolean, themeOverride?: string | null, effects?: ResolvedEffects): ResolvedTheme {
  const resolved = resolveTheme(settings, systemDark, themeOverride);
  const { colors, scheme, theme } = resolved;
  const quality: ResolvedEffects = effects ?? (settings.performance.heavyEffects ? 'high' : 'low');
  const a = settings.appearance;
  const root = document.documentElement;
  const vars: Record<string, string> = {
    '--ae-base': colors.base,
    '--ae-g1': colors.gradient[0],
    '--ae-g2': colors.gradient[1],
    '--ae-g3': colors.gradient[2],
    // transparency 0 = solid panels, 1 = almost clear glass.
    // With effects off there is no blur behind panels, so they are kept nearly opaque to stay readable.
    '--ae-surface': withAlpha(colors.surface, quality === 'off' ? 0.94 : Math.max(0.18, Math.min(0.98, 1 - a.transparency * 0.8))),
    '--ae-surface-solid': withAlpha(colors.surface, 0.97),
    '--ae-raised': colors.surfaceRaised,
    '--ae-border': colors.border,
    '--ae-text': colors.text,
    '--ae-muted': colors.textMuted,
    '--ae-accent': colors.accent,
    '--ae-accent-soft': withAlpha(colors.accent, 0.18),
    '--ae-accent-text': colors.accentText,
    '--ae-danger': colors.danger,
    '--ae-success': colors.success,
    '--ae-warning': colors.warning,
    '--ae-blur': `${effectiveBlur(quality, a.blur)}px`,
    '--ae-saturate': String(theme.glass.saturation),
    '--ae-radius': `${a.radius}px`,
    '--ae-radius-sm': `${Math.max(4, a.radius * 0.6)}px`,
    '--ae-icon': `${a.iconSize}px`,
    '--ae-font': FONTS[a.font],
    '--ae-scale': String(a.uiScale),
    '--ae-speed': String(a.reduceMotion || settings.performance.lite ? 0 : a.animationSpeed),
    '--ae-toolbar-h': `${a.toolbarHeight}px`,
    '--ae-tab-h': `${a.tabHeight}px`,
    '--ae-sidebar-w': `${a.sidebarWidth}px`,
    '--ae-page-radius': `${a.pageCornerRadius}px`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  applyContours(settings, colors);
  root.dataset['scheme'] = scheme;
  root.dataset['effects'] = quality;
  root.dataset['buttons'] = a.buttonStyle;
  // Lite Mode stops the interface's animations too.
  root.dataset['motion'] = a.reduceMotion || settings.performance.lite || a.animationSpeed === 0 ? 'reduced' : 'full';
  root.style.colorScheme = scheme;
  root.style.fontSize = `${14 * a.uiScale}px`;
  return resolved;
}

/** Writes the Contour Engine's custom properties and the flags that switch its rules on. */
function applyContours(settings: Settings, colors: ThemeColors): void {
  const root = document.documentElement;
  if (!document.getElementById('ae-contours')) {
    const style = document.createElement('style');
    style.id = 'ae-contours';
    style.textContent = contourCss();
    document.head.appendChild(style);
  }
  for (const name of allContourVarNames()) root.style.removeProperty(name);
  const styles = resolveContourStyles(settings.appearance.contours ?? { preset: 'default', all: undefined as never, elements: {} });
  const colours = { border: colors.border, accent: colors.accent, gradientEnd: colors.gradient[1] };
  for (const el of CONTOUR_ELEMENTS) {
    const style = styles[el];
    const vars = style ? contourVars(el, style, colours) : {};
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    const flags: [Parameters<typeof contourFlag>[1], boolean][] = [
      ['', !!style],
      ['r', !!style && style.radius !== null],
      ['p', !!style && style.padding !== null],
      ['m', !!style && style.margin !== null],
      ['g', !!style && style.gradient.enabled && style.width > 0],
    ];
    for (const [part, on] of flags) root.toggleAttribute(contourFlag(el, part), on);
  }
  root.dataset['contours'] = settings.appearance.contours?.preset ?? 'default';
}

/** Motion duration helper honouring the user's animation speed (0 = no animation). */
export function motionDuration(settings: Settings | null, base = 0.22): number {
  if (!settings) return base;
  const speed = settings.appearance.reduceMotion ? 0 : settings.appearance.animationSpeed;
  return speed <= 0 ? 0 : base / speed;
}
