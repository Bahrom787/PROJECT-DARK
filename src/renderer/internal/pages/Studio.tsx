/**
 * Aether Studio: live appearance editor. Every change is written to settings right away and
 * pushed to all windows, so the real browser around this page is the preview. A small
 * schematic on the right shows the layout at a glance.
 */
import { motion } from 'motion/react';
import { Bot, Copy, Download, GripVertical, History, Image, LayoutPanelLeft, Palette, Redo2, RotateCcw, Save, Sparkles, SquareDashed, SwatchBook, Trash2, Undo2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TAB_LAYOUTS, TOOLBAR_ITEMS, type Appearance, type Settings, type ToolbarItem } from '@shared/settings';
import { BUILT_IN_THEMES, cloneTheme, findTheme, themeKind, themeLabel, type Theme, type ThemeColors, type ThemeKind, themeAppearance } from '@shared/themes';
import { msg } from '@shared/i18n';
import { call, isPhone, platform } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { resolveTheme } from '@common/theme';
import { DesktopOnly, Field, Section, Select, Slider, Toggle } from '@common/ui';
import { PageHeader, errorText } from '../Shell';
import { ContoursTab } from './Contours';
import { BROWSER_MODE_INFO } from '@shared/browser-modes';
import { BACKGROUND_COLOR_RE, DEFAULT_SOLID, REQUIRED_TOOLBAR_ITEMS, StudioHistory, switchBackground } from '@shared/studio';
import { defaultSettings } from '@shared/settings';
import { HudSettingsSection } from './HudSettings';

const TABS = [
  { id: 'themes', title: msg('Themes'), icon: SwatchBook },
  { id: 'style', title: msg('Colour & glass'), icon: Palette },
  { id: 'layout', title: msg('Layout'), icon: LayoutPanelLeft },
  { id: 'contours', title: msg('Contours'), icon: SquareDashed },
  { id: 'background', title: msg('Background'), icon: Image },
  { id: 'hud', title: msg('AI HUD'), icon: Bot },
  { id: 'library', title: msg('Saved & sharing'), icon: Save },
] as const;
type TabId = (typeof TABS)[number]['id'];

const TOOLBAR_LABELS: Record<ToolbarItem, string> = {
  back: msg('Back'),
  forward: msg('Forward'),
  reload: msg('Reload'),
  home: msg('Home'),
  address: msg('Address bar'),
  bookmark: msg('Bookmark star'),
  reader: msg('Reader mode'),
  media: msg('Media Center (shows while a tab plays)'),
  downloads: msg('Downloads'),
  split: msg('Split View'),
  ai: msg('AI assistant'),
  hud: msg('AI HUD over the page'),
  devmode: 'Dev Studio',
  extensions: msg('Extensions'),
  mode: msg('Interface mode'),
  browsermode: msg('Browser mode (Gaming, Study…)'),
  widgets: msg('Widget panel'),
  palette: msg('Command palette'),
  menu: msg('Menu'),
};

const TAB_LAYOUT_LABELS: Record<(typeof TAB_LAYOUTS)[number], string> = {
  top: msg('Tabs on top'),
  bottom: msg('Tabs at the bottom'),
  left: msg('Vertical, left'),
  right: msg('Vertical, right'),
  floating: msg('Floating bar'),
  icons: msg('Icons only'),
};

const COLOR_TOKENS: { key: Exclude<keyof ThemeColors, 'gradient'>; label: string }[] = [
  { key: 'base', label: msg('Window background') },
  { key: 'surface', label: msg('Panel glass') },
  { key: 'surfaceRaised', label: msg('Raised surface') },
  { key: 'border', label: msg('Borders') },
  { key: 'text', label: msg('Text') },
  { key: 'textMuted', label: msg('Secondary text') },
  { key: 'accent', label: msg('Accent') },
  { key: 'accentText', label: msg('Text on accent') },
  { key: 'danger', label: msg('Danger') },
  { key: 'success', label: msg('Success') },
  { key: 'warning', label: msg('Warning') },
];

/** Background kinds as shown on their buttons. */
const BACKGROUND_LABELS = { shader: msg('Liquid'), gradient: msg('Gradient'), solid: msg('Solid'), image: msg('Image'), video: msg('Video') } as const;

const COLOR_RE = BACKGROUND_COLOR_RE;

/** Colour field that accepts hex and rgba(), with a picker for the hex part. */
type NumericAppearanceKey = { [K in keyof Appearance]: Appearance[K] extends number ? K : never }[keyof Appearance];
const DEFAULT_APPEARANCE = defaultSettings().appearance;

/** A small "reset" under a control, shown only when the value differs from the default (2.3). */
function ResetFor({ field }: { field: NumericAppearanceKey }) {
  const value = useCore((s) => (s.settings as Settings).appearance[field]);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  const fallback = DEFAULT_APPEARANCE[field];
  if (value === fallback) return null;
  return (
    <button className="text-[11px] text-muted hover:text-ae-text underline underline-offset-2" onClick={() => void update({ appearance: { [field]: fallback } })} data-reset={field}>
      {t('Reset to {value}', { value: String(fallback) })}
    </button>
  );
}

/** Names for the history list, by the appearance field that changed. */
const FIELD_LABELS: Partial<Record<keyof Appearance, string>> = {
  themeId: msg('Theme'),
  colorMode: msg('Colour mode'),
  accent: msg('Accent colour'),
  transparency: msg('Transparency'),
  blur: msg('Blur'),
  radius: msg('Corner radius'),
  pageCornerRadius: msg('Page corner radius'),
  buttonStyle: msg('Button style'),
  font: msg('Font'),
  uiScale: msg('Interface scale'),
  iconSize: msg('Icon size'),
  animationSpeed: msg('Animation speed'),
  reduceMotion: msg('Reduce motion'),
  background: msg('Window background'),
  tabLayout: msg('Tabs'),
  tabHeight: msg('Tab height'),
  addressBarPosition: msg('Address bar position'),
  sidebarWidth: msg('Sidebar width'),
  toolbarHeight: msg('Toolbar height'),
  toolbarItems: msg('Toolbar'),
  contours: msg('Contours'),
  customThemes: msg('Your themes'),
  windowControls: msg('Window buttons'),
};

/**
 * Undo, redo and the list of changes made while Studio is open (2.3). Ctrl+Z and Ctrl+Shift+Z
 * (Cmd on macOS) work outside text fields; inside one they stay the field's own.
 */
function HistoryBar() {
  const appearance = useCore((s) => (s.settings as Settings).appearance);
  const replace = useCore((s) => s.replaceSection);
  const { t, locale } = useT();
  const history = useRef(new StudioHistory<Appearance>());
  const [, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (history.current.record(appearance, Date.now())) setTick((n) => n + 1);
  }, [appearance]);
  const go = (value: Appearance | null) => {
    if (!value) return;
    setTick((n) => n + 1);
    void replace('appearance', value);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]') as Element | null)) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        go(history.current.undo());
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        go(history.current.redo());
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = history.current.list();
  const label = (changed: string[]) => (changed.length ? changed.map((k) => (FIELD_LABELS[k as keyof Appearance] ? t(FIELD_LABELS[k as keyof Appearance]!) : t('Other settings'))).join(', ') : t('When Studio opened'));
  return (
    <div className="flex items-center gap-2 mb-4 relative" data-testid="studio-history">
      <button className="ae-btn subtle" disabled={!history.current.canUndo} onClick={() => go(history.current.undo())} aria-label={t('Undo')} title={t('Undo')}>
        <Undo2 /> {t('Undo')}
      </button>
      <button className="ae-btn subtle" disabled={!history.current.canRedo} onClick={() => go(history.current.redo())} aria-label={t('Redo')} title={t('Redo')}>
        <Redo2 /> {t('Redo')}
      </button>
      <button className="ae-btn subtle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <History /> {t('Changes ({n})', { n: Math.max(0, entries.length - 1) })}
      </button>
      {open ? (
        <ol className="absolute top-10 left-0 z-20 w-96 max-h-80 overflow-y-auto glass rim ae-card p-2 flex flex-col gap-1 text-xs" aria-label={t('Changes made in Studio')}>
          {entries.map((e, i) => (
            <li key={i}>
              <button className={`w-full text-left px-2 py-1 rounded ${e.current ? 'bg-[var(--ae-accent-soft)]' : 'hover:bg-ae-raised'}`} onClick={() => go(history.current.goTo(i))} aria-current={e.current}>
                <span className="tabular-nums text-muted mr-2">{new Date(e.at).toLocaleTimeString(locale)}</span>
                {label(e.changed)}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <span className="text-xs text-muted ml-1">{t('The history lasts while Studio is open.')}</span>
    </div>
  );
}

/** Appearance as it is now, including changes still on their way to the main process. */
const freshAppearance = (): Appearance => (useCore.getState().settings as Settings).appearance;

function TokenInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  const { t } = useT();
  useEffect(() => setText(value), [value]);
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#888888';
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 h-6 rounded-md border border-ae-border relative overflow-hidden" style={{ background: value }}>
        <input type="color" aria-label={label} className="absolute inset-0 opacity-0 cursor-pointer" value={hex} onChange={(e) => onChange(e.target.value)} />
      </span>
      <input
        className={`ae-input !h-8 !w-44 font-mono !text-xs ${COLOR_RE.test(text) ? '' : '!border-[var(--ae-danger)]'}`}
        value={text}
        aria-label={t('{label} value', { label })}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => (COLOR_RE.test(text.trim()) ? onChange(text.trim()) : setText(value))}
      />
    </div>
  );
}

function ThemeCard({ theme, active, systemDark, onPick }: { theme: Theme; active: boolean; systemDark: boolean; onPick: () => void }) {
  const colors = theme.scheme === 'light' || (theme.scheme === 'system' && !systemDark) ? theme.light : theme.dark;
  const { t } = useT();
  return (
    <button
      onClick={onPick}
      className={`text-left rounded-[var(--ae-radius-sm)] overflow-hidden border-2 transition-colors ${active ? 'border-[var(--ae-accent)]' : 'border-transparent hover:border-ae-border'}`}
      aria-pressed={active}
    >
      <div className="h-20 relative" style={{ background: `linear-gradient(135deg, ${colors.gradient[0]}, ${colors.gradient[1]}, ${colors.gradient[2]})` }}>
        <div className="absolute left-3 top-3 right-8 h-4 rounded" style={{ background: colors.surface, border: `1px solid ${colors.border}` }} />
        <div className="absolute left-3 top-9 w-10 h-8 rounded" style={{ background: colors.surface, border: `1px solid ${colors.border}` }} />
        <div className="absolute right-3 bottom-3 w-6 h-6 rounded-full" style={{ background: colors.accent }} />
      </div>
      <div className="px-3 py-2 bg-ae-raised">
        <div className="text-[13px] font-medium">{themeLabel(theme, t)}</div>
        <div className="text-[11px] text-muted">{theme.builtIn ? t('Built in') : t('Your theme')} · {theme.scheme === 'system' ? t('Light & dark') : theme.scheme === 'dark' ? t('dark') : t('light')}</div>
      </div>
    </button>
  );
}

function ThemeEditor({ theme, onChange, onDelete }: { theme: Theme; onChange: (t: Theme) => void; onDelete: () => void }) {
  const [side, setSide] = useState<'dark' | 'light'>(theme.scheme === 'light' ? 'light' : 'dark');
  const colors = theme[side];
  const setColor = (patch: Partial<ThemeColors>) => onChange({ ...theme, [side]: { ...colors, ...patch } });
  const { t } = useT();
  return (
    <Section
      title={t('Edit “{name}”', { name: theme.name })}
      actions={
        <button className="ae-btn danger" onClick={onDelete}>
          <Trash2 /> {t('Delete')}
        </button>
      }
    >
      <Field label={t('Name')}>
        <input className="ae-input !w-56" defaultValue={theme.name} maxLength={64} onBlur={(e) => e.target.value.trim() && onChange({ ...theme, name: e.target.value.trim() })} />
      </Field>
      <Field label={t('Colour scheme')}>
        <Select
          value={theme.scheme}
          options={[
            { value: 'system', label: t('Follow the system') },
            { value: 'dark', label: t('Always dark') },
            { value: 'light', label: t('Always light') },
          ]}
          onChange={(scheme) => onChange({ ...theme, scheme })}
        />
      </Field>
      <div className="flex gap-2 py-3">
        {(['dark', 'light'] as const).map((s) => (
          <button key={s} className={`ae-btn ${side === s ? 'primary' : 'subtle'}`} onClick={() => setSide(s)}>
            {s === 'dark' ? t('Dark palette') : t('Light palette')}
          </button>
        ))}
      </div>
      {COLOR_TOKENS.map((token) => (
        <Field key={token.key} label={t(token.label)}>
          <TokenInput label={t(token.label)} value={colors[token.key]} onChange={(v) => setColor({ [token.key]: v })} />
        </Field>
      ))}
      <Field label={t('Background gradient')} wide>
        <div className="flex flex-wrap gap-3">
          {colors.gradient.map((c, i) => (
            <TokenInput
              key={i}
              label={t('Gradient colour {n}', { n: i + 1 })}
              value={c}
              onChange={(v) => {
                const g = [...colors.gradient] as [string, string, string];
                g[i] = v;
                setColor({ gradient: g });
              }}
            />
          ))}
        </div>
      </Field>
      <Field label={t('Glass saturation')}>
        <div className="w-56">
          <Slider value={theme.glass.saturation} min={0.5} max={3} step={0.05} onChange={(v) => onChange({ ...theme, glass: { ...theme.glass, saturation: v } })} format={(v) => v.toFixed(2)} />
        </div>
      </Field>
    </Section>
  );
}

function Themes() {
  const settings = useCore((s) => s.settings) as Settings;
  const systemDark = useCore((s) => s.systemDark);
  const update = useCore((s) => s.updateSettings);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<ThemeKind | 'all' | 'mine'>('all');
  const [query, setQuery] = useState('');
  const { t } = useT();
  const a = settings.appearance;
  const custom = a.customThemes as Theme[];
  const current = findTheme(a.themeId, custom);
  const shown = [...BUILT_IN_THEMES, ...custom].filter(
    (theme) => (kind === 'all' || (kind === 'mine' ? !theme.builtIn : themeKind(theme) === kind)) && themeLabel(theme, t).toLowerCase().includes(query.trim().toLowerCase()),
  );
  // Built from the settings as they are at the moment of the click (with changes still on their
  // way), never from what was rendered, so a quick change just before is not undone.
  const setAppearance = (next: (now: Appearance) => Partial<Appearance>) =>
    update({ appearance: next(freshAppearance()) }).catch((e: unknown) => setError(errorText(e)));
  const duplicate = () => {
    const id = `custom-${Math.random().toString(36).slice(2, 8)}`;
    const copy = cloneTheme(current, id, t('{name} copy', { name: themeLabel(current, t) }));
    void setAppearance((now) => ({ customThemes: [...(now.customThemes as Theme[]), copy], themeId: id }));
  };
  return (
    <>
      {error ? <div className="mb-3 text-sm text-[var(--ae-danger)]">{error}</div> : null}
      <Section
        title={t('Theme')}
        description={t('Pick a theme: it applies at once, so you see it on the whole browser. Duplicate one to make it your own.')}
        actions={
          <button className="ae-btn subtle" onClick={duplicate}>
            <Copy /> {t('Duplicate current')}
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(
            [
              ['all', msg('All')],
              ['dark', msg('Dark')],
              ['light', msg('Light')],
              ['both', msg('Light & dark')],
              ['mine', msg('Yours')],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={`ae-btn ${kind === id ? 'primary' : 'subtle'}`} aria-pressed={kind === id} onClick={() => setKind(id)}>
              {t(label)}
            </button>
          ))}
          <input className="ae-input !w-48 ml-auto" type="search" placeholder={t('Find a theme')} aria-label={t('Find a theme')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {shown.length === 0 ? <p className="text-sm text-muted pt-3">{t('No theme matches. Duplicate one to make your own.')}</p> : null}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3 pt-2" data-testid="theme-gallery">
          {shown.map((theme) => (
            <ThemeCard key={theme.id} theme={theme} active={a.themeId === theme.id} systemDark={systemDark} onPick={() => void update({ appearance: themeAppearance(theme) })} />
          ))}
        </div>
      </Section>
      <Section title={t('Light and dark')}>
        <Field label={t('Colour mode')} hint={t('Applies to themes that have both a light and a dark palette.')}>
          <Select
            value={a.colorMode}
            options={[
              { value: 'system', label: t('Match the system') },
              { value: 'dark', label: t('Dark') },
              { value: 'light', label: t('Light') },
            ]}
            onChange={(colorMode) => void update({ appearance: { colorMode } })}
          />
        </Field>
      </Section>
      {!current.builtIn ? (
        <ThemeEditor
          key={current.id}
          theme={current}
          onChange={(next) => void setAppearance((now) => ({ customThemes: (now.customThemes as Theme[]).map((x) => (x.id === next.id ? next : x)) }))}
          onDelete={() => void setAppearance((now) => ({ customThemes: (now.customThemes as Theme[]).filter((x) => x.id !== current.id), themeId: 'liquid-glass' }))}
        />
      ) : null}
    </>
  );
}

function Style() {
  const settings = useCore((s) => s.settings) as Settings;
  const systemDark = useCore((s) => s.systemDark);
  const update = useCore((s) => s.updateSettings);
  const a = settings.appearance;
  const set = (patch: Partial<Appearance>) => void update({ appearance: patch });
  const { t } = useT();
  const themeAccent = resolveTheme({ ...settings, appearance: { ...a, accent: null } }, systemDark).colors.accent;
  return (
    <>
      <Section title={t('Colour')}>
        <Field label={t('Accent colour')} hint={t('Leave on the theme’s accent, or pick your own.')}>
          <Toggle checked={a.accent !== null} onChange={(on) => set({ accent: on ? themeAccent : null })} label={t('Custom accent')} />
          {a.accent !== null ? <TokenInput label={t('Accent')} value={a.accent} onChange={(accent) => set({ accent })} /> : null}
        </Field>
        <div className="flex gap-2 py-3">
          {['#7c9cff', '#a78bfa', '#f472b6', '#fb7185', '#fb923c', '#fbbf24', '#4ade80', '#2dd4bf', '#38bdf8', '#e2e8f0'].map((c) => (
            <button key={c} aria-label={t('Accent {colour}', { colour: c })} className="w-7 h-7 rounded-full border-2" style={{ background: c, borderColor: a.accent === c ? 'var(--ae-text)' : 'transparent' }} onClick={() => set({ accent: c })} />
          ))}
        </div>
      </Section>
      <Section title={t('Glass')}>
        <Field label={t('Transparency')} hint={t('How much of the background shows through panels.')}>
          <div className="w-60">
            <Slider value={a.transparency} min={0} max={1} step={0.01} onChange={(transparency) => set({ transparency })} format={(v) => `${Math.round(v * 100)}%`} />
            <ResetFor field="transparency" />
          </div>
        </Field>
        <Field label={t('Blur')}>
          <div className="w-60">
            <Slider value={a.blur} min={0} max={80} onChange={(blur) => set({ blur })} format={(v) => `${v}px`} />
            <ResetFor field="blur" />
          </div>
        </Field>
        <Field label={t('Corner radius')}>
          <div className="w-60">
            <Slider value={a.radius} min={0} max={32} onChange={(radius) => set({ radius })} format={(v) => `${v}px`} />
            <ResetFor field="radius" />
          </div>
        </Field>
        <Field label={t('Page corner radius')}>
          <div className="w-60">
            <Slider value={a.pageCornerRadius} min={0} max={24} onChange={(pageCornerRadius) => set({ pageCornerRadius })} format={(v) => `${v}px`} />
            <ResetFor field="pageCornerRadius" />
          </div>
        </Field>
        <Field label={t('Button style')}>
          <Select
            value={a.buttonStyle}
            options={[
              { value: 'glass', label: t('Glass') },
              { value: 'solid', label: t('Solid') },
              { value: 'outline', label: t('Outline') },
              { value: 'minimal', label: t('Minimal') },
            ]}
            onChange={(buttonStyle) => set({ buttonStyle })}
          />
        </Field>
        <DesktopOnly>
          <Field label={t('System material')} hint={t('Mica and Acrylic need Windows 11; vibrancy is macOS only. Applies after restart.')}>
            <Select
              value={a.nativeMaterial}
              options={[
                { value: 'auto', label: t('Automatic') },
                ...(platform === 'win32'
                  ? [
                      { value: 'mica' as const, label: 'Mica' },
                      { value: 'acrylic' as const, label: 'Acrylic' },
                    ]
                  : []),
                ...(platform === 'darwin' ? [{ value: 'vibrancy' as const, label: 'Vibrancy' }] : []),
                { value: 'none', label: t('None') },
              ]}
              onChange={(nativeMaterial) => set({ nativeMaterial })}
            />
          </Field>
        </DesktopOnly>
      </Section>
      <Section title={t('Type and size')}>
        <Field label={t('Font')}>
          <Select
            value={a.font}
            options={[
              { value: 'inter', label: 'Inter' },
              { value: 'system', label: t('System') },
              { value: 'serif', label: t('Serif') },
              { value: 'mono', label: t('Monospace') },
            ]}
            onChange={(font) => set({ font })}
          />
        </Field>
        <Field label={t('Interface scale')}>
          <div className="w-60">
            <Slider value={a.uiScale} min={0.8} max={1.4} step={0.05} onChange={(uiScale) => set({ uiScale })} format={(v) => `${Math.round(v * 100)}%`} />
            <ResetFor field="uiScale" />
          </div>
        </Field>
        <Field label={t('Icon size')}>
          <div className="w-60">
            <Slider value={a.iconSize} min={12} max={24} onChange={(iconSize) => set({ iconSize })} format={(v) => `${v}px`} />
            <ResetFor field="iconSize" />
          </div>
        </Field>
      </Section>
      <Section title={t('Motion')}>
        <Field label={t('Animation speed')} hint={t('0 turns animations off.')}>
          <div className="w-60">
            <Slider value={a.animationSpeed} min={0} max={2} step={0.1} onChange={(animationSpeed) => set({ animationSpeed })} format={(v) => (v === 0 ? t('Off') : `${v.toFixed(1)}×`)} />
            <ResetFor field="animationSpeed" />
          </div>
        </Field>
        <Field label={t('Reduce motion')}>
          <Toggle checked={a.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
        </Field>
      </Section>
    </>
  );
}

function ToolbarEditor({ items, onChange }: { items: ToolbarItem[]; onChange: (items: ToolbarItem[]) => void }) {
  const [dragging, setDragging] = useState<ToolbarItem | null>(null);
  const { t } = useT();
  const hidden = TOOLBAR_ITEMS.filter((i) => !items.includes(i));
  const move = (item: ToolbarItem, before: ToolbarItem | null) => {
    const rest = items.filter((i) => i !== item);
    const index = before ? rest.indexOf(before) : rest.length;
    rest.splice(index < 0 ? rest.length : index, 0, item);
    onChange(rest);
  };
  return (
    <div className="flex flex-col gap-3 py-2">
      <div
        className="flex flex-wrap gap-2 p-2 rounded-[var(--ae-radius-sm)] bg-ae-raised min-h-12"
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => dragging && move(dragging, null)}
        aria-label={t('Toolbar buttons, in order')}
      >
        {items.map((item) => (
          <div
            key={item}
            draggable
            onDragStart={() => setDragging(item)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.stopPropagation();
              if (dragging && dragging !== item) move(dragging, item);
            }}
            className={`flex items-center gap-1 px-2 h-8 rounded-md border border-ae-border bg-[var(--ae-surface-solid)] text-xs cursor-grab ${dragging === item ? 'opacity-40' : ''}`}
          >
            <GripVertical size={12} className="text-muted" />
            {t(TOOLBAR_LABELS[item])}
            {!(REQUIRED_TOOLBAR_ITEMS as readonly string[]).includes(item) ? (
              <button className="ml-1 text-muted hover:text-ae-text" aria-label={t('Hide {item}', { item: t(TOOLBAR_LABELS[item]) })} onClick={() => onChange(items.filter((i) => i !== item))}>
                ×
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {hidden.length ? (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-muted">{t('Add:')}</span>
          {hidden.map((item) => (
            <button key={item} className="ae-btn subtle !h-7 text-xs" onClick={() => onChange([...items.slice(0, -1), item, ...items.slice(-1)])}>
              + {t(TOOLBAR_LABELS[item])}
            </button>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-muted">{t('Drag to reorder. The address bar and the menu always stay.')}</p>
    </div>
  );
}

function LayoutTab() {
  const settings = useCore((s) => s.settings) as Settings;
  const update = useCore((s) => s.updateSettings);
  const a = settings.appearance;
  const set = (patch: Partial<Appearance>) => void update({ appearance: patch });
  const { t } = useT();
  return (
    <>
      <DesktopOnly>
        <Section title={t('Tabs')}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 py-2">
            {TAB_LAYOUTS.map((l) => (
              <button
                key={l}
                className={`p-3 rounded-[var(--ae-radius-sm)] border text-left ${a.tabLayout === l ? 'border-[var(--ae-accent)] bg-[var(--ae-accent-soft)]' : 'border-ae-border hover:bg-ae-raised'}`}
                onClick={() => set({ tabLayout: l })}
              >
                <MiniLayout tabLayout={l} address={a.addressBarPosition} />
                <div className="text-xs mt-2">{t(TAB_LAYOUT_LABELS[l])}</div>
              </button>
            ))}
          </div>
          <Field label={t('Tab height')}>
            <div className="w-60">
              <Slider value={a.tabHeight} min={26} max={44} onChange={(tabHeight) => set({ tabHeight })} format={(v) => `${v}px`} />
              <ResetFor field="tabHeight" />
            </div>
          </Field>
        </Section>
      </DesktopOnly>
      <Section title={t('Panels')}>
        <Field label={t('Address bar position')}>
          <Select
            value={a.addressBarPosition}
            options={[
              { value: 'top', label: t('Top') },
              { value: 'bottom', label: t('Bottom') },
              ...(isPhone ? [] : [{ value: 'sidebar' as const, label: t('In the sidebar') }]),
            ]}
            onChange={(addressBarPosition) => set({ addressBarPosition })}
          />
        </Field>
        <DesktopOnly>
          <Field label={t('Sidebar width')}>
            <div className="w-60">
              <Slider value={a.sidebarWidth} min={180} max={420} onChange={(sidebarWidth) => set({ sidebarWidth })} format={(v) => `${v}px`} />
              <ResetFor field="sidebarWidth" />
            </div>
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Toolbar height')}>
            <div className="w-60">
              <Slider value={a.toolbarHeight} min={32} max={56} onChange={(toolbarHeight) => set({ toolbarHeight })} format={(v) => `${v}px`} />
              <ResetFor field="toolbarHeight" />
            </div>
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Window buttons')} hint={platform === 'darwin' ? t('Native keeps the macOS traffic lights.') : t('Native keeps the system buttons, including Snap Layouts on Windows 11.')}>
            <Select
              value={a.windowControls}
              options={[
                { value: 'native', label: t('Native') },
                { value: 'left', label: t('Aether, on the left') },
                { value: 'right', label: t('Aether, on the right') },
              ]}
              onChange={(windowControls) => set({ windowControls })}
            />
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Show sidebar')}>
            <Toggle checked={settings.layout.sidebarVisible} onChange={(v) => void update({ layout: { sidebarVisible: v } })} />
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Sidebar on the right')}>
            <Toggle checked={settings.layout.sidebarSide === 'right'} onChange={(v) => void update({ layout: { sidebarSide: v ? 'right' : 'left' } })} />
          </Field>
        </DesktopOnly>
      </Section>
      <Section title={t('Toolbar')}>
        <ToolbarEditor items={a.toolbarItems} onChange={(toolbarItems) => void update({ appearance: { toolbarItems } })} />
      </Section>
    </>
  );
}

function Background() {
  const settings = useCore((s) => s.settings) as Settings;
  const update = useCore((s) => s.updateSettings);
  const [error, setError] = useState<string | null>(null);
  const { t } = useT();
  const a = settings.appearance;
  const bg = a.background;
  // Only the changed fields go out: the main process merges them, so quick changes in a row
  // (a type and then the dim slider) never send back an older value of the other fields.
  const setBg = (patch: Partial<Appearance['background']>) => void update({ appearance: { background: patch } }).catch((e: unknown) => setError(errorText(e)));
  return (
    <Section title={t('Window background')} description={t('Shown behind the glass panels and on the new tab page.')}>
      {error ? <div className="text-sm text-[var(--ae-danger)] mb-2">{error}</div> : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 py-2">
        {(['shader', 'gradient', 'solid', 'image', 'video'] as const).map((type) => (
          <button
            key={type}
            className={`ae-btn ${bg.type === type ? 'primary' : 'subtle'}`}
            onClick={async () => {
              setError(null);
              if (type === 'image' || type === 'video') {
                try {
                  const next = switchBackground(bg, type, await call('media:pickWallpaper'));
                  if (next) setBg(next);
                } catch (e) {
                  setError(errorText(e));
                }
                return;
              }
              const next = switchBackground(bg, type);
              if (next) setBg(next);
            }}
          >
            {t(BACKGROUND_LABELS[type])}
          </button>
        ))}
      </div>
      {bg.type === 'solid' ? (
        <Field label={t('Colour')}>
          <TokenInput label={t('Background colour')} value={BACKGROUND_COLOR_RE.test(bg.value) ? bg.value : DEFAULT_SOLID} onChange={(value) => setBg({ value })} />
        </Field>
      ) : null}
      <Field label={t('Dim')} hint={t('Darkens the background so text stays readable.')}>
        <div className="w-60">
          <Slider value={bg.dim} min={0} max={0.9} step={0.05} onChange={(dim) => setBg({ dim })} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
      </Field>
      <Field label={t('Pause animated backgrounds when the window is not in focus')}>
        <Toggle checked={settings.performance.pauseBackgroundAnimations} onChange={(v) => void update({ performance: { pauseBackgroundAnimations: v } })} />
      </Field>
      <Field label={t('Visual effects')} hint={t('Auto follows the performance mode and battery. Low keeps a still background; Off also removes blur and glass.')}>
        <Select
          value={settings.performance.effectsQuality}
          label={t('Visual effects quality')}
          options={[
            { value: 'auto', label: t('Auto') },
            { value: 'high', label: t('High') },
            { value: 'medium', label: t('Medium') },
            { value: 'low', label: t('Low') },
            { value: 'off', label: t('Effects off') },
          ]}
          onChange={(effectsQuality) => void update({ performance: { effectsQuality, ...(effectsQuality === 'auto' ? { heavyEffects: true } : {}) } })}
        />
      </Field>
    </Section>
  );
}

function Library() {
  const settings = useCore((s) => s.settings) as Settings;
  const replace = useCore((s) => s.replaceSection);
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { t } = useT();
  const a = settings.appearance;
  const saveCurrent = () => {
    const { customThemes: _omit, ...rest } = a;
    void replace('savedThemes', [...settings.savedThemes, { id: `look-${Date.now().toString(36)}`, name: name.trim() || t('My look'), appearance: rest }]);
    setName('');
  };
  const exportJson = async () => {
    const json = await call('settings:exportAppearance');
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'aether-appearance.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <>
      <Section title={t('Saved looks')} description={t('A look stores every Studio setting so you can switch between them in one click.')}>
        <div className="flex gap-2 py-2">
          <input className="ae-input !w-64" placeholder={t('Name this look')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button className="ae-btn primary" onClick={saveCurrent}>
            <Save /> {t('Save current look')}
          </button>
        </div>
        {settings.savedThemes.length === 0 ? <div className="text-sm text-muted py-2">{t('Nothing saved yet.')}</div> : null}
        {settings.savedThemes.map((look) => (
          <Field key={look.id} label={look.name}>
            <button
              className="ae-btn subtle"
              onClick={() =>
                void replace('appearance', { ...freshAppearance(), ...(look.appearance as Partial<Appearance>), customThemes: freshAppearance().customThemes }).catch((e: unknown) => setMessage(errorText(e)))
              }
            >
              {t('Apply')}
            </button>
            <button className="ae-icon-btn" aria-label={t('Delete {name}', { name: look.name })} onClick={() => void replace('savedThemes', settings.savedThemes.filter((x) => x.id !== look.id))}>
              <Trash2 />
            </button>
          </Field>
        ))}
      </Section>
      <Section title={t('Share')} description={message ?? t('Export your look as a JSON file, or import one. Files are checked before anything is applied.')}>
        <div className="flex gap-2 py-2">
          <button className="ae-btn subtle" onClick={() => void exportJson()}>
            <Download /> {t('Export JSON')}
          </button>
          <button
            className="ae-btn subtle"
            onClick={async () => {
              await navigator.clipboard.writeText(await call('settings:exportAppearance'));
              setMessage(t('Copied to the clipboard'));
            }}
          >
            <Copy /> {t('Copy JSON')}
          </button>
          <button className="ae-btn subtle" onClick={() => fileRef.current?.click()}>
            <Upload /> {t('Import JSON')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 512 * 1024) {
                setMessage(t('That file is too large to be an appearance file.'));
                return;
              }
              try {
                await call('settings:importAppearance', await file.text());
                setMessage(t('Imported {file}', { file: file.name }));
              } catch (err) {
                setMessage(t('Could not import: {error}', { error: errorText(err) }));
              }
            }}
          />
        </div>
      </Section>
      <Section title={t('Reset')}>
        <Field label={t('Reset appearance to the defaults')} hint={t('Your own themes and saved looks are kept.')}>
          <button
            className="ae-btn danger"
            onClick={async () => {
              const custom = freshAppearance().customThemes;
              const next = await call('settings:reset', 'appearance');
              await replace('appearance', { ...next.appearance, customThemes: custom });
              setMessage(t('Appearance reset'));
            }}
          >
            <RotateCcw /> {t('Reset')}
          </button>
        </Field>
      </Section>
    </>
  );
}

/** Tiny schematic of the window for a given tab layout and address bar position. */
function MiniLayout({ tabLayout, address, sidebar = true, side = 'left' }: { tabLayout: Appearance['tabLayout']; address: Appearance['addressBarPosition']; sidebar?: boolean; side?: 'left' | 'right' }) {
  const vertical = tabLayout === 'left' || tabLayout === 'right' || tabLayout === 'icons';
  const sideIsRight = tabLayout === 'right' || (tabLayout !== 'left' && side === 'right');
  const showSidebar = vertical || (sidebar && address === 'sidebar');
  const bar = (key: string, extra = '') => <div key={key} className={`h-2 rounded-sm bg-[var(--ae-accent)] opacity-60 ${extra}`} />;
  const tabs = <div className="flex gap-1 px-1">{[0, 1, 2].map((i) => <div key={i} className={`h-2 flex-1 rounded-sm ${i === 0 ? 'bg-[var(--ae-accent)]' : 'bg-ae-border'}`} />)}</div>;
  return (
    <div className="h-16 rounded-md border border-ae-border bg-[var(--ae-surface-solid)] p-1 flex flex-col gap-1 overflow-hidden">
      {!vertical && tabLayout !== 'bottom' ? <div className={tabLayout === 'floating' ? 'mx-3' : ''}>{tabs}</div> : null}
      {address === 'top' ? bar('a', 'mx-1') : null}
      <div className={`flex-1 flex gap-1 ${sideIsRight ? 'flex-row-reverse' : ''}`}>
        {showSidebar ? (
          <div className={`${tabLayout === 'icons' ? 'w-2' : 'w-6'} rounded-sm bg-ae-raised flex flex-col gap-0.5 p-0.5`}>
            {address === 'sidebar' ? bar('s') : null}
            {vertical ? [0, 1, 2].map((i) => <div key={i} className={`h-1.5 rounded-sm ${i === 0 ? 'bg-[var(--ae-accent)]' : 'bg-ae-border'}`} />) : null}
          </div>
        ) : null}
        <div className="flex-1 rounded-sm bg-ae-raised" />
      </div>
      {address === 'bottom' ? bar('b', 'mx-1') : null}
      {tabLayout === 'bottom' ? tabs : null}
    </div>
  );
}

function Preview() {
  const settings = useCore((s) => s.settings) as Settings;
  const { t } = useT();
  const a = settings.appearance;
  return (
    <div className="xl:sticky xl:top-10 flex flex-col gap-3 max-w-sm">
      <div className="text-xs uppercase tracking-wide text-muted">{t('Layout preview')}</div>
      <div className="scale-[1.6] origin-top-left w-[62.5%]">
        <MiniLayout tabLayout={a.tabLayout} address={a.addressBarPosition} sidebar={settings.layout.sidebarVisible} side={settings.layout.sidebarSide} />
      </div>
      <div className="mt-16 glass rim ae-card p-4 flex flex-col gap-3">
        <div className="text-sm font-medium">{t('Live sample')}</div>
        <div className="flex gap-2">
          <button className="ae-btn primary">{t('Primary')}</button>
          <button className="ae-btn subtle">{t('Subtle')}</button>
        </div>
        <input className="ae-input" placeholder={t('Search or type a web address')} readOnly />
        <div className="text-xs text-muted">{t('Everything around this page updates as you change settings.')}</div>
      </div>
    </div>
  );
}

export default function Studio() {
  const settings = useCore((s) => s.settings);
  const [tab, setTab] = useState<TabId>('themes');
  const { t } = useT();
  if (!settings) return null;
  const views: Record<TabId, ReactNode> = {
    themes: <Themes />,
    style: <Style />,
    layout: <LayoutTab />,
    contours: <ContoursTab />,
    background: <Background />,
    hud: <HudSettingsSection />,
    library: <Library />,
  };
  return (
    <div className="max-w-7xl mx-auto px-8 py-10">
      <PageHeader title="Aether Studio" subtitle={t('Shape the browser around you. Changes apply instantly.')} icon={<Sparkles />} />
      {settings.browserModes.active !== 'standard' ? (
        <div className="mb-4 text-sm px-3 py-2 rounded-[var(--ae-radius-sm)] bg-[var(--ae-accent-soft)]" data-testid="studio-mode">
          {t('You are changing the look of the {mode} mode. The other modes keep their own.', { mode: t(BROWSER_MODE_INFO[settings.browserModes.active].title) })}
        </div>
      ) : null}
      <HistoryBar />
      <div className="flex gap-2 mb-6 flex-wrap">
        {TABS.map((item) => (
          <button key={item.id} className={`ae-btn ${tab === item.id ? 'primary' : 'subtle'}`} onClick={() => setTab(item.id)}>
            <item.icon /> {t(item.title)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-8">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="min-w-0">
          {views[tab]}
        </motion.div>
        {isPhone ? null : <Preview />}
      </div>
    </div>
  );
}
