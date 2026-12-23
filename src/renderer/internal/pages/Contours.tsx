/**
 * Aether Studio → Contours: the Contour Engine's presets and the style of each element.
 * Every change is a settings update, so it shows at once in the browser window, the new tab page
 * and this preview.
 */
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  CONTOUR_ELEMENTS,
  CONTOUR_ELEMENT_LABELS,
  CONTOUR_PRESETS,
  CONTOUR_PRESET_LABELS,
  presetBaseStyle,
  resolveContourStyles,
  type ContourElement,
  type ContourStyle,
  type Contours,
} from '@shared/contours';
import type { Settings } from '@shared/settings';
import { BROWSER_MODE_INFO } from '@shared/browser-modes';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { ColorInput, Field, Section, Slider, Toggle } from '@common/ui';

type Scope = 'all' | ContourElement;

function Optional({ label, value, fallbackLabel, onChange, children }: { label: string; value: unknown; fallbackLabel: string; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-3 flex-wrap">
        <Toggle checked={value !== null} onChange={onChange} label={fallbackLabel} />
        {value !== null ? children : <span className="text-xs text-muted">{fallbackLabel}</span>}
      </div>
    </Field>
  );
}

export function ContoursTab() {
  const settings = useCore((s) => s.settings) as Settings;
  const { t } = useT();
  const [scope, setScope] = useState<Scope>('all');
  const contours = settings.appearance.contours;
  // Only the contours change; the rest of the appearance is left as it is at that moment.
  const save = (next: Contours) => void useCore.getState().replaceSection('appearance', { ...(useCore.getState().settings as Settings).appearance, contours: next });
  const resolved = resolveContourStyles(contours);
  const base = presetBaseStyle(contours.preset, contours.all);
  const style: ContourStyle = scope === 'all' ? base : (resolved[scope] ?? { ...base, ...(contours.elements[scope] ?? {}) } as ContourStyle);
  const own = scope === 'all' ? null : contours.elements[scope];

  const change = (patch: Partial<ContourStyle>) => {
    if (scope === 'all') {
      // Changing the style for every element turns the preset into "Custom", starting from it.
      save({ ...contours, preset: 'custom', all: { ...base, ...patch, gradient: { ...base.gradient, ...(patch.gradient ?? {}) } } });
    } else {
      const current = contours.elements[scope] ?? {};
      const gradient = patch.gradient ? { ...style.gradient, ...patch.gradient } : undefined;
      save({ ...contours, elements: { ...contours.elements, [scope]: { ...current, ...patch, ...(gradient ? { gradient } : {}) } } });
    }
  };
  const resetElement = (el: ContourElement) => {
    const { [el]: _gone, ...rest } = contours.elements;
    save({ ...contours, elements: rest });
  };
  const mode = settings.browserModes.active;

  return (
    <>
      <Section
        title={t('Contours')}
        description={t('Outlines, glow and shadows of Aether’s own panels and buttons. Sites are not changed. Changes belong to the {mode} mode.', { mode: t(BROWSER_MODE_INFO[mode].title) })}
      >
        <div className="grid grid-cols-3 md:grid-cols-5 gap-2" data-testid="contour-presets">
          {CONTOUR_PRESETS.map((preset) => (
            <button
              key={preset}
              data-preset={preset}
              aria-pressed={contours.preset === preset}
              className={`ae-btn !h-9 ${contours.preset === preset ? 'primary' : 'subtle'}`}
              onClick={() => save({ ...contours, preset, ...(preset === 'custom' && contours.preset !== 'custom' ? { all: base } : {}) })}
            >
              {t(CONTOUR_PRESET_LABELS[preset])}
            </button>
          ))}
        </div>
      </Section>
      <Section title={t('Element')} description={t('Choose “Every element” to change the whole look, or one element to change only it. A dot marks elements with their own settings.')}>
        <div className="flex flex-wrap gap-1.5" data-testid="contour-elements">
          {(['all', ...CONTOUR_ELEMENTS] as Scope[]).map((el) => (
            <button key={el} data-element={el} aria-pressed={scope === el} className={`ae-btn !h-8 ${scope === el ? 'primary' : 'subtle'}`} onClick={() => setScope(el)}>
              {el === 'all' ? t('Every element') : t(CONTOUR_ELEMENT_LABELS[el])}
              {el !== 'all' && contours.elements[el] ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--ae-accent)]" /> : null}
            </button>
          ))}
        </div>
        {own ? (
          <button className="ae-btn mt-3" onClick={() => resetElement(scope as ContourElement)}>
            <RotateCcw size={14} /> {t('Same as the rest')}
          </button>
        ) : null}
      </Section>
      <Section title={t('Outline')}>
        <Field label={t('Thickness')}>
          <div className="w-60">
            <Slider label={t('Thickness')} value={style.width} min={0} max={8} step={0.5} onChange={(width) => change({ width })} format={(v) => `${v}px`} />
          </div>
        </Field>
        <Optional label={t('Colour')} value={style.color} fallbackLabel={t('Theme colour')} onChange={(on) => change({ color: on ? '#7c9cff' : null })}>
          <ColorInput label={t('Outline colour')} value={style.color ?? ''} onChange={(color) => change({ color })} />
        </Optional>
        <Field label={t('Opacity')}>
          <div className="w-60">
            <Slider label={t('Opacity')} value={style.opacity} min={0} max={1} step={0.05} onChange={(opacity) => change({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </Field>
        <Optional label={t('Corner radius')} value={style.radius} fallbackLabel={t('Theme radius')} onChange={(on) => change({ radius: on ? 12 : null })}>
          <div className="w-60">
            <Slider label={t('Corner radius')} value={style.radius ?? 12} min={0} max={32} onChange={(radius) => change({ radius })} format={(v) => `${v}px`} />
          </div>
        </Optional>
        <Field label={t('Gradient outline')}>
          <Toggle checked={style.gradient.enabled} onChange={(enabled) => change({ gradient: { ...style.gradient, enabled } })} label={t('Gradient outline')} />
        </Field>
        {style.gradient.enabled ? (
          <>
            <Field label={t('Gradient colours')} hint={t('Off: the accent and the theme’s second background colour.')}>
              <div className="flex items-center gap-3">
                <Toggle checked={style.gradient.from !== null} onChange={(on) => change({ gradient: { ...style.gradient, from: on ? '#39ff88' : null, to: on ? '#a78bfa' : null } })} label={t('Own gradient colours')} />
                {style.gradient.from !== null ? (
                  <>
                    <ColorInput label={t('Gradient start')} value={style.gradient.from ?? ''} onChange={(from) => change({ gradient: { ...style.gradient, from } })} />
                    <ColorInput label={t('Gradient end')} value={style.gradient.to ?? ''} onChange={(to) => change({ gradient: { ...style.gradient, to } })} />
                  </>
                ) : null}
              </div>
            </Field>
            <Field label={t('Gradient angle')}>
              <div className="w-60">
                <Slider label={t('Gradient angle')} value={style.gradient.angle} min={0} max={360} step={5} onChange={(angle) => change({ gradient: { ...style.gradient, angle } })} format={(v) => `${v}°`} />
              </div>
            </Field>
          </>
        ) : null}
      </Section>
      <Section title={t('Glow and shadow')}>
        <Field label={t('Glow')}>
          <div className="w-60">
            <Slider label={t('Glow intensity')} value={style.glow} min={0} max={1} step={0.05} onChange={(glow) => change({ glow })} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </Field>
        <Optional label={t('Glow colour')} value={style.glowColor} fallbackLabel={t('Accent colour')} onChange={(on) => change({ glowColor: on ? '#39ff88' : null })}>
          <ColorInput label={t('Glow colour')} value={style.glowColor ?? ''} onChange={(glowColor) => change({ glowColor })} />
        </Optional>
        <Field label={t('Shadow size')}>
          <div className="w-60">
            <Slider label={t('Shadow size')} value={style.shadow} min={0} max={48} onChange={(shadow) => change({ shadow })} format={(v) => `${v}px`} />
          </div>
        </Field>
        <Field label={t('Shadow opacity')}>
          <div className="w-60">
            <Slider label={t('Shadow opacity')} value={style.shadowOpacity} min={0} max={1} step={0.05} onChange={(shadowOpacity) => change({ shadowOpacity })} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </Field>
      </Section>
      <Section title={t('Spacing')} description={t('Off keeps the element’s own spacing.')}>
        <Optional label={t('Inner spacing')} value={style.padding} fallbackLabel={t('As designed')} onChange={(on) => change({ padding: on ? 6 : null })}>
          <div className="w-60">
            <Slider label={t('Inner spacing')} value={style.padding ?? 6} min={0} max={16} onChange={(padding) => change({ padding })} format={(v) => `${v}px`} />
          </div>
        </Optional>
        <Optional label={t('Outer spacing')} value={style.margin} fallbackLabel={t('As designed')} onChange={(on) => change({ margin: on ? 4 : null })}>
          <div className="w-60">
            <Slider label={t('Outer spacing')} value={style.margin ?? 4} min={0} max={16} onChange={(margin) => change({ margin })} format={(v) => `${v}px`} />
          </div>
        </Optional>
      </Section>
    </>
  );
}
