/**
 * Settings → AI HUD: how the floating assistant over the page looks and behaves (Aether 2.2).
 * The shortcut itself is in Mouse & keyboard, with every other command.
 */
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { HUD_ANCHORS, HUD_FONTS, HUD_MAX, HUD_MIN, HUD_PRESETS, hudTemplateSchema, type HudSettings, type HudTemplate } from '@shared/hud';
import { effectiveKeybindings } from '@shared/settings';
import { formatAccelerator } from '@shared/commands';
import { msg } from '@shared/i18n';
import { platform } from '@common/api';
import { useCore } from '@common/store';
import { ColorInput, Field, Section, Select, Slider, Toggle } from '@common/ui';
import { useT } from '@common/i18n';
import { errorText } from '../Shell';

const PRESET_LABELS: Record<HudSettings['preset'], string> = { 'liquid-glass': msg('Liquid Glass'), minimal: msg('Minimal'), custom: msg('My own values') };
const ANCHOR_LABELS: Record<HudSettings['anchor'], string> = { 'top-right': msg('Top right'), 'top-left': msg('Top left'), 'bottom-right': msg('Bottom right'), 'bottom-left': msg('Bottom left') };
const FONT_LABELS: Record<HudSettings['font'], string> = { system: msg('Interface font'), sans: msg('Sans serif'), serif: msg('Serif'), mono: msg('Monospace') };

function ColorChoice({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label: string }) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2">
      <Toggle checked={value !== null} onChange={(on) => onChange(on ? '#7c9cff' : null)} label={t('Own colour: {item}', { item: label })} />
      {value !== null ? <ColorInput value={value} onChange={onChange} label={label} /> : <span className="text-xs text-muted">{t('From the theme')}</span>}
    </div>
  );
}

export function HudSettingsSection() {
  const settings = useCore((s) => s.settings);
  const replace = useCore((s) => s.replaceSection);
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; prompt: string; source: HudTemplate['source'] }>({ name: '', prompt: '', source: 'selection' });
  if (!settings) return null;
  const hud = settings.hud;
  const set = (patch: Partial<HudSettings>) => void replace('hud', { ...(useCore.getState().settings ?? settings).hud, ...patch }).catch((e: unknown) => setError(errorText(e)));
  const key = effectiveKeybindings(settings, platform)['ai.hud'];
  const custom = hud.preset === 'custom';

  const addTemplate = () => {
    const parsed = hudTemplateSchema.safeParse({ id: `tpl-${Date.now().toString(36)}`, name: draft.name.trim(), prompt: draft.prompt.trim(), source: draft.source });
    if (!parsed.success) return setError(t('A template needs a name (up to 40 characters) and a request (up to 2000).'));
    if (hud.templates.length >= 20) return setError(t('You can keep up to 20 templates.'));
    set({ templates: [...hud.templates, parsed.data] });
    setDraft({ name: '', prompt: '', source: 'selection' });
  };

  return (
    <>
      <Section
        title={t('AI HUD')}
        description={t('A small assistant over the page. It does not shrink the page or switch the tab, and the page keeps the keyboard until you click the HUD.')}
      >
        {error ? (
          <div className="text-xs text-[var(--ae-danger)] py-2" role="alert">
            {error}
          </div>
        ) : null}
        <Field label={t('Shortcut')} hint={t('Change it in Mouse & keyboard (command “AI HUD over the page”).')}>
          <span className="text-sm tabular-nums">{key ? formatAccelerator(key, platform) : t('None')}</span>
        </Field>
        <Field label={t('Put the keyboard in the HUD when opened with the shortcut')} hint={t('Off: the HUD only appears, and you click it to type.')}>
          <Toggle checked={hud.focusOnShortcut} onChange={(v) => set({ focusOnShortcut: v })} />
        </Field>
        <Field label={t('Stay on screen when the tab changes')} hint={t('The same as the pin in the HUD.')}>
          <Toggle checked={hud.pinned} onChange={(v) => set({ pinned: v })} />
        </Field>
        <Field label={t('Short answers')} hint={t('Asks the model for brief answers in the HUD. The side panel and AI Chat are not affected.')}>
          <Toggle checked={hud.shortAnswers} onChange={(v) => set({ shortAnswers: v })} />
        </Field>
        <Field label={t('Longest HUD answer')} hint={t('A token limit for HUD answers only. A low limit can cut off a reasoning model before it answers.')}>
          <Select
            value={String(hud.maxTokens ?? '')}
            options={[
              { value: '', label: t('As the connection is set') },
              ...[256, 512, 1024, 2048].map((n) => ({ value: String(n), label: t('{n} tokens', { n }) })),
            ]}
            onChange={(v) => set({ maxTokens: v ? Number(v) : null })}
          />
        </Field>
      </Section>
      <Section title={t('Look')} description={t('Liquid Glass blurs a small picture of the page under the HUD, refreshed about twice a second. Minimal is plain and opaque.')}>
        <Field label={t('Style')}>
          <Select value={hud.preset} options={HUD_PRESETS.map((p) => ({ value: p, label: t(PRESET_LABELS[p]) }))} onChange={(preset) => set({ preset })} />
        </Field>
        <Field label={t('Opacity')} hint={custom ? undefined : t('Set by the style; choose “My own values” to change it.')}>
          <Slider value={hud.opacity} min={0.35} max={1} step={0.01} onChange={(opacity) => set({ opacity, preset: 'custom' })} format={(v) => `${Math.round(v * 100)}%`} label={t('Opacity')} />
        </Field>
        <Field label={t('Blur behind the HUD')}>
          <Slider value={hud.blur} min={0} max={40} onChange={(blur) => set({ blur, preset: 'custom' })} format={(v) => `${v} px`} label={t('Blur behind the HUD')} />
        </Field>
        <Field label={t('Corner radius')}>
          <Slider value={hud.radius} min={0} max={28} onChange={(radius) => set({ radius, preset: 'custom' })} format={(v) => `${v} px`} label={t('Corner radius')} />
        </Field>
        <Field label={t('Font')}>
          <Select value={hud.font} options={HUD_FONTS.map((f) => ({ value: f, label: t(FONT_LABELS[f]) }))} onChange={(font) => set({ font })} />
        </Field>
        <Field label={t('Text size')}>
          <Slider value={hud.fontSize} min={11} max={22} onChange={(fontSize) => set({ fontSize })} format={(v) => `${v} px`} label={t('Text size')} />
        </Field>
        <Field label={t('Background colour')}>
          <ColorChoice value={hud.background} onChange={(background) => set({ background })} label={t('Background colour')} />
        </Field>
        <Field label={t('Text colour')}>
          <ColorChoice value={hud.text} onChange={(text) => set({ text })} label={t('Text colour')} />
        </Field>
        <Field label={t('Accent colour')}>
          <ColorChoice value={hud.accent} onChange={(accent) => set({ accent })} label={t('Accent colour')} />
        </Field>
      </Section>
      <Section title={t('Place and size')} description={t('You can also drag the HUD by its top bar and resize it by its corner.')}>
        <Field label={t('Corner')}>
          <Select value={hud.anchor} options={HUD_ANCHORS.map((a) => ({ value: a, label: t(ANCHOR_LABELS[a]) }))} onChange={(anchor) => set({ anchor, offsetX: 16, offsetY: 16 })} />
        </Field>
        <Field label={t('Width')}>
          <Slider value={hud.width} min={HUD_MIN.width} max={Math.min(1000, HUD_MAX.width)} step={10} onChange={(width) => set({ width })} format={(v) => `${v} px`} label={t('Width')} />
        </Field>
        <Field label={t('Height')}>
          <Slider value={hud.height} min={HUD_MIN.height} max={Math.min(1000, HUD_MAX.height)} step={10} onChange={(height) => set({ height })} format={(v) => `${v} px`} label={t('Height')} />
        </Field>
        <Field label={t('Distance from the corner')}>
          <button className="ae-btn subtle" onClick={() => set({ offsetX: 16, offsetY: 16 })}>
            {t('Back to the corner')}
          </button>
        </Field>
      </Section>
      <Section title={t('Request templates')} description={t('Your own buttons in the HUD. A template with selected text or the page attaches it and asks first before sending it off this computer.')}>
        {hud.templates.map((tpl) => (
          <div key={tpl.id} className="flex items-start gap-3 py-2 border-b border-ae-border last:border-0" data-testid="hud-template">
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">{tpl.name}</div>
              <div className="text-xs text-muted whitespace-pre-wrap break-words">{tpl.prompt}</div>
            </div>
            <span className="text-xs text-muted shrink-0">{tpl.source === 'selection' ? t('Selected text') : tpl.source === 'page' ? t('Whole page') : t('Nothing attached')}</span>
            <button className="ae-icon-btn" aria-label={t('Remove {name}', { name: tpl.name })} onClick={() => set({ templates: hud.templates.filter((x) => x.id !== tpl.id) })}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <div className="grid gap-2 pt-3">
          <input className="ae-input" placeholder={t('Button name')} maxLength={40} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label={t('Button name')} />
          <textarea className="ae-input !h-auto min-h-[64px]" placeholder={t('What to ask, for example: Find the mistakes in this text.')} maxLength={2000} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} aria-label={t('Request')} />
          <div className="flex items-center gap-2">
            <Select
              value={draft.source}
              options={[
                { value: 'selection', label: t('Selected text') },
                { value: 'page', label: t('Whole page') },
                { value: 'none', label: t('Nothing attached') },
              ]}
              onChange={(source) => setDraft({ ...draft, source })}
              label={t('What the template attaches')}
            />
            <button className="ae-btn primary" onClick={addTemplate}>
              <Plus size={14} /> {t('Add template')}
            </button>
          </div>
        </div>
      </Section>
    </>
  );
}
