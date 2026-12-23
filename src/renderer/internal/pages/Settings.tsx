/**
 * Settings page. Every control writes through the validated settings store in the main
 * process, so changes apply to all windows and pages at once.
 */
import { systemShortcutConflict } from '@shared/system-shortcuts';
import { ShieldSettings } from './ShieldSettings';
import { HudSettingsSection } from './HudSettings';
import { ProviderIcon } from '@common/chat/ProviderIcon';
import {
  Archive,
  Bot,
  Download,
  Gauge,
  Keyboard,
  Layers,
  Monitor,
  Palette,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AI_PROVIDER_KINDS, KEY_OPTIONAL, KEY_REQUIRED, modelLabel, newProviderConfig, type AiConnectionStatus, type AiDetectedServer } from '@shared/ai';
import { NetworkNote, StartServerSteps, StatusDot, statusText } from '@common/ai-status';
import { COMMANDS, acceleratorFromInput, formatAccelerator, sameAccelerator, type CommandId } from '@shared/commands';
import { UI_MODES, type FullscreenPreset } from '@shared/fullscreen';
import { effectiveKeybindings, type AiProviderConfig, type AiProviderKind } from '@shared/settings';
import { SPACE_TEMPLATES } from '@shared/spaces';
import { BUILT_IN_THEMES, themeLabel, themeAppearance } from '@shared/themes';
import type { PermissionDecision, PermissionRecord, TabSet, Workspace } from '@shared/types';
import { allModes } from '@shared/ai-modes';
import { SEARCH_ENGINES } from '@shared/url';
import { call, on, platform } from '@common/api';
import { WORKSPACE_ICONS, NamedIcon } from '@common/Icon';
import { useCore } from '@common/store';
import { ColorInput, Field, Section, Select, Slider, Toggle } from '@common/ui';
import { LOCALES, LOCALE_NAMES, msg, type LanguageSetting } from '@shared/i18n';
import { useLocale, useT } from '@common/i18n';
import { PageHeader, errorText } from '../Shell';
import { SyncSettings } from './SyncSettings';
import { AiModesSettings, ModeConnectionsSettings, ModelParameters } from './AiOptions';
import AiControlCenter from './AiControlCenter';
import { formatDate, formatDateTime, formatNumber } from '@shared/i18n/format';
import { BACKUP_PARTS, type BackupPartId, type BackupPreview, type BackupRestoreResult } from '@shared/backup';

const SECTIONS = [
  { id: 'general', title: msg('General'), icon: SettingsIcon },
  { id: 'modes', title: msg('Interface modes'), icon: Monitor },
  { id: 'workspaces', title: msg('Workspaces & profiles'), icon: Layers },
  { id: 'privacy', title: msg('Privacy & security'), icon: Shield },
  { id: 'shield', title: msg('Aether Shield'), icon: ShieldCheck },
  { id: 'downloads', title: msg('Downloads'), icon: Download },
  { id: 'ai', title: msg('AI assistant'), icon: Bot },
  { id: 'ai-center', title: msg('AI Control Center'), icon: Gauge },
  { id: 'hud', title: msg('AI HUD'), icon: Sparkles },
  { id: 'shortcuts', title: msg('Mouse & keyboard'), icon: Keyboard },
  { id: 'developer', title: msg('Developer'), icon: Wrench },
  { id: 'sync', title: msg('Sync'), icon: RefreshCw },
  { id: 'backup', title: msg('Backup, import & reset'), icon: Upload },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];

/** Edges of the screen, shown in lower case next to checkboxes. */
const EDGE_LABELS = { top: msg('top'), bottom: msg('bottom'), left: msg('left'), right: msg('right') } as const;

const COLORS = ['#7c9cff', '#a78bfa', '#f472b6', '#fb7185', '#fbbf24', '#4ade80', '#2dd4bf', '#38bdf8'];

function General() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  if (!settings) return null;
  return (
    <>
      <Section title={t('Language')}>
        <Field label={t('Interface language')} hint={t('Applies to all browser pages, menus and messages. Websites are not translated.')}>
          <Select<LanguageSetting>
            value={settings.language}
            label={t('Interface language')}
            options={[{ value: 'auto', label: t('Match the system') }, ...LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))]}
            onChange={(language) => void update({ language })}
          />
        </Field>
      </Section>
      <Section title={t('On startup')}>
        <Field label={t('Restore tabs from last time')}>
          <Toggle checked={settings.startup.restoreSession} onChange={(v) => void update({ startup: { restoreSession: v } })} />
        </Field>
        <Field label={t('Home page')} hint={t('Opened by the Home button and new windows.')}>
          <input className="ae-input !w-72" defaultValue={settings.startup.homepage} onBlur={(e) => void update({ startup: { homepage: e.target.value.trim() || 'aether://newtab/' } })} />
        </Field>
      </Section>
      <Section title={t('Search')}>
        <Field label={t('Search engine')} hint={t('Used by the address bar and the new tab page.')}>
          <Select
            value={settings.search.engine}
            options={[...SEARCH_ENGINES.map((e) => ({ value: e.id, label: e.name })), { value: 'custom', label: t('Custom…') }]}
            onChange={(engine) => void update({ search: { engine } })}
          />
        </Field>
        {settings.search.engine === 'custom' ? (
          <Field label={t('Custom search address')} hint={t('Use %s where the search words go, e.g. https://search.example/?q=%s')}>
            <input
              className="ae-input !w-80"
              defaultValue={settings.search.customTemplate ?? ''}
              onBlur={(e) => void update({ search: { customTemplate: e.target.value.includes('%s') ? e.target.value.trim() : null } })}
            />
          </Field>
        ) : null}
        <Field label={t('Show history and bookmark suggestions while typing')}>
          <Toggle checked={settings.search.suggestions} onChange={(v) => void update({ search: { suggestions: v } })} />
        </Field>
      </Section>
      <Section title={t('Appearance')} description={t('Themes, colours, transparency, layout and more live in Aether Studio.')}>
        <div className="flex flex-wrap gap-2 py-2">
          {BUILT_IN_THEMES.slice(0, 6).map((theme) => (
            <button
              key={theme.id}
              className={`ae-btn ${settings.appearance.themeId === theme.id ? 'primary' : 'subtle'}`}
              onClick={() => void update({ appearance: themeAppearance(theme) })}
            >
              <span className="w-3 h-3 rounded-full" style={{ background: theme.dark.accent }} /> {themeLabel(theme, t)}
            </button>
          ))}
          <a className="ae-btn subtle" href="aether://studio/">
            <Palette /> {t('Open Aether Studio')}
          </a>
        </div>
      </Section>
      <Section title={t('Layout')}>
        <Field label={t('Show sidebar')}>
          <Toggle checked={settings.layout.sidebarVisible} onChange={(v) => void update({ layout: { sidebarVisible: v } })} />
        </Field>
        <Field label={t('Show bookmarks bar')}>
          <Toggle checked={settings.layout.bookmarksBarVisible} onChange={(v) => void update({ layout: { bookmarksBarVisible: v } })} />
        </Field>
        <Field label={t('Sidebar side')}>
          <Select
            value={settings.layout.sidebarSide}
            options={[
              { value: 'left', label: t('Left') },
              { value: 'right', label: t('Right') },
            ]}
            onChange={(v) => void update({ layout: { sidebarSide: v } })}
          />
        </Field>
      </Section>
      <Section title={t('More')}>
        <div className="flex flex-wrap gap-2 py-2">
          <a className="ae-btn subtle" href="aether://performance/">
            <Gauge /> {t('Performance')}
          </a>
          <a className="ae-btn subtle" href="aether://extensions/">
            <Puzzle /> {t('Extensions')}
          </a>
          <a className="ae-btn subtle" href="aether://about/">
            {t('About Aether')}
          </a>
        </div>
      </Section>
    </>
  );
}

function PresetEditor({ preset, onChange, onDelete }: { preset: FullscreenPreset; onChange: (p: FullscreenPreset) => void; onDelete: () => void }) {
  const { t } = useT();
  const toggle = (key: 'showTabs' | 'showAddressBar' | 'showSidebar' | 'showBookmarksBar' | 'autoHide' | 'floating' | 'enterWindowFullscreen', label: string) => (
    <label className="flex items-center gap-2 text-[13px]">
      <input type="checkbox" checked={preset[key]} onChange={(e) => onChange({ ...preset, [key]: e.target.checked })} /> {label}
    </label>
  );
  return (
    <div className="rounded-[var(--ae-radius-sm)] bg-ae-raised p-4 mb-3">
      <div className="flex items-center gap-2 mb-3">
        <input className="ae-input !w-56 font-medium" value={preset.name} maxLength={64} onChange={(e) => onChange({ ...preset, name: e.target.value || t('Preset') })} />
        <button className="ae-btn subtle ml-auto" onClick={() => void call('ui:setMode', 'custom', preset.id)}>
          {t('Use now')}
        </button>
        <button className="ae-icon-btn" aria-label={t('Delete preset')} onClick={onDelete}>
          <Trash2 />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {toggle('showTabs', t('Show tabs'))}
        {toggle('showAddressBar', t('Show address bar'))}
        {toggle('showSidebar', t('Show sidebar'))}
        {toggle('showBookmarksBar', t('Show bookmarks bar'))}
        {toggle('autoHide', t('Hide panels until revealed'))}
        {toggle('floating', t('Floating panels'))}
        {toggle('enterWindowFullscreen', t('Also enter window fullscreen'))}
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
        <label className="flex flex-col gap-1">
          {t('Panel opacity')}
          <Slider value={preset.panelOpacity} min={0.3} max={1} step={0.05} onChange={(v) => onChange({ ...preset, panelOpacity: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </label>
        <label className="flex flex-col gap-1">
          {t('Reveal delay')}
          <Slider value={preset.revealDelay} min={0} max={1500} step={50} onChange={(v) => onChange({ ...preset, revealDelay: v })} format={(v) => t('{value} ms', { value: v })} />
        </label>
        <label className="flex flex-col gap-1">
          {t('Edge sensitivity')}
          <Slider value={preset.sensitivity} min={1} max={40} onChange={(v) => onChange({ ...preset, sensitivity: v })} format={(v) => `${v} px`} />
        </label>
        <label className="flex flex-col gap-1">
          {t('Animation')}
          <select className="ae-input" value={preset.animation} onChange={(e) => onChange({ ...preset, animation: e.target.value as FullscreenPreset['animation'] })}>
            <option value="slide">{t('Slide')}</option>
            <option value="fade">{t('Fade')}</option>
            <option value="scale">{t('Scale')}</option>
            <option value="none">{t('None')}</option>
          </select>
        </label>
        <div className="flex flex-col gap-1">
          {t('Reveal from edges')}
          <div className="flex gap-3">
            {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
              <label key={edge} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={preset.revealEdges.includes(edge)}
                  onChange={(e) => {
                    const edges = e.target.checked ? [...preset.revealEdges, edge] : preset.revealEdges.filter((x) => x !== edge);
                    if (edges.length) onChange({ ...preset, revealEdges: edges });
                  }}
                />
                {t(EDGE_LABELS[edge])}
              </label>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-1">
          {t('Hotkey')}
          <ShortcutRecorder value={preset.hotkey} onChange={(hotkey) => onChange({ ...preset, hotkey })} />
        </label>
      </div>
    </div>
  );
}

function Modes() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const replace = useCore((s) => s.replaceSection);
  const { t } = useT();
  if (!settings) return null;
  const fs = settings.fullscreen;
  const keys = effectiveKeybindings(settings, platform);
  const setPresets = (presets: FullscreenPreset[]) => void replace('fullscreen', { ...fs, presets });
  return (
    <>
      <Section
        title={t('Interface mode')}
        description={t('Window fullscreen, a page’s own fullscreen (like a video) and the interface mode are separate. You can always get back with Esc pressed twice or the exit shortcut.')}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 py-2">
          {UI_MODES.map((m) => (
            <button
              key={m.id}
              className={`text-left p-3 rounded-[var(--ae-radius-sm)] border ${fs.mode === m.id ? 'border-[var(--ae-accent)] bg-[var(--ae-accent-soft)]' : 'border-ae-border hover:bg-ae-raised'}`}
              onClick={() => void call('ui:setMode', m.id)}
            >
              <div className="text-sm font-medium flex items-center">
                {t(m.title)}
                <span className="ml-auto ae-kbd">{formatAccelerator(keys[`mode.${m.id}` as CommandId], platform)}</span>
              </div>
              <div className="text-xs text-muted mt-1">{t(m.description)}</div>
            </button>
          ))}
        </div>
        <Field label={t('Exit fullscreen and restore the interface')} hint={t('Always works, in every mode.')}>
          <span className="ae-kbd">{formatAccelerator(keys['fullscreen.exit'], platform)}</span>
        </Field>
        <Field label={t('Reveal hidden panels')}>
          <span className="ae-kbd">{formatAccelerator(keys['ui.reveal'], platform)}</span>
        </Field>
        <Field label={t('Toggle window fullscreen')}>
          <span className="ae-kbd">{formatAccelerator(keys['fullscreen.window'], platform)}</span>
        </Field>
      </Section>
      <Section title={t('Behaviour')}>
        <Field label={t('Reveal delay')} hint={t('How long the pointer rests at the screen edge before panels appear in Immersive mode.')}>
          <div className="w-56">
            <Slider value={fs.revealDelay} min={0} max={1500} step={50} onChange={(v) => void update({ fullscreen: { revealDelay: v } })} format={(v) => t('{value} ms', { value: v })} />
          </div>
        </Field>
        <Field label={t('Edge sensitivity')}>
          <div className="w-56">
            <Slider value={fs.sensitivity} min={1} max={40} onChange={(v) => void update({ fullscreen: { sensitivity: v } })} format={(v) => `${v} px`} />
          </div>
        </Field>
        <Field label={t('Panel opacity')}>
          <div className="w-56">
            <Slider value={fs.panelOpacity} min={0.3} max={1} step={0.05} onChange={(v) => void update({ fullscreen: { panelOpacity: v } })} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </Field>
        <Field label={t('Animation')}>
          <Select
            value={fs.animation}
            options={[
              { value: 'slide', label: t('Slide') },
              { value: 'fade', label: t('Fade') },
              { value: 'scale', label: t('Scale') },
              { value: 'none', label: t('None') },
            ]}
            onChange={(v) => void update({ fullscreen: { animation: v } })}
          />
        </Field>
        <Field label={t('Remember the mode for each site')}>
          <Toggle checked={fs.rememberPerSite} onChange={(v) => void update({ fullscreen: { rememberPerSite: v } })} />
        </Field>
        <Field label={t('Restore the standard interface after leaving window fullscreen')}>
          <Toggle checked={fs.restoreOnExit} onChange={(v) => void update({ fullscreen: { restoreOnExit: v } })} />
        </Field>
        <Field label={t('Show a reminder of how to exit')}>
          <Toggle checked={fs.showExitHint} onChange={(v) => void update({ fullscreen: { showExitHint: v } })} />
        </Field>
      </Section>
      <Section
        title={t('Custom presets')}
        actions={
          <button
            className="ae-btn subtle"
            onClick={() =>
              setPresets([
                ...fs.presets,
                { ...(fs.presets[0] as FullscreenPreset), id: `preset-${Math.random().toString(36).slice(2, 8)}`, name: t('New preset'), hotkey: null },
              ])
            }
          >
            {t('Add preset')}
          </button>
        }
      >
        {fs.presets.map((p) => (
          <PresetEditor
            key={p.id}
            preset={p}
            onChange={(next) => setPresets(fs.presets.map((x) => (x.id === p.id ? next : x)))}
            onDelete={() => fs.presets.length > 1 && setPresets(fs.presets.filter((x) => x.id !== p.id))}
          />
        ))}
      </Section>
      {Object.keys(fs.perSite).length ? (
        <Section title={t('Remembered sites')}>
          {Object.entries(fs.perSite).map(([host, mode]) => (
            <Field key={host} label={host}>
              <span className="text-xs text-muted">{mode}</span>
              <button
                className="ae-icon-btn"
                aria-label={t('Forget {host}', { host })}
                onClick={() => {
                  const perSite = { ...fs.perSite };
                  delete perSite[host];
                  void replace('fullscreen', { ...fs, perSite });
                }}
              >
                <Trash2 />
              </button>
            </Field>
          ))}
        </Section>
      ) : null}
    </>
  );
}

function Workspaces() {
  const snapshot = useCore((s) => s.snapshot);
  const settings = useCore((s) => s.settings);
  const [newProfile, setNewProfile] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [setsVersion, setSetsVersion] = useState(0);
  const { t, tp } = useT();
  if (!snapshot || !settings) return null;
  const themes = [...BUILT_IN_THEMES, ...settings.appearance.customThemes];
  const run = (p: Promise<unknown>) => p.catch((e) => setError(errorText(e)));
  return (
    <>
      {error ? <div className="mb-3 text-sm text-[var(--ae-danger)]">{error}</div> : null}
      <Section
        title={t('Workspaces')}
        description={t('Each workspace keeps its own tabs, groups, colour, icon and, if you like, theme.')}
        actions={
          <div className="flex gap-2">
            <select
              className="ae-input !w-44"
              aria-label={t('Add from template')}
              value=""
              onChange={(e) => {
                const template = SPACE_TEMPLATES.find((x) => x.id === e.target.value);
                if (template) void run(call('workspace:create', { name: t(template.name), icon: template.icon, color: template.color, aiMode: template.aiMode }));
              }}
            >
              <option value="">{t('Add from template…')}</option>
              {SPACE_TEMPLATES.map((template) => (
                <option key={template.id} value={template.id}>
                  {t(template.name)}
                </option>
              ))}
            </select>
            <button className="ae-btn subtle" onClick={() => void run(call('workspace:create', { name: t('Workspace {n}', { n: snapshot.workspaces.length + 1 }), icon: 'layers', color: COLORS[snapshot.workspaces.length % COLORS.length] }))}>
              {t('Add workspace')}
            </button>
          </div>
        }
      >
        {[...snapshot.workspaces]
          .sort((a, b) => a.order - b.order)
          .map((w) => (
            <div key={w.id} className="flex flex-wrap items-center gap-3 py-3 border-b border-ae-border last:border-0">
              <span style={{ color: w.color }}>
                <NamedIcon name={w.icon} size={18} />
              </span>
              <input className="ae-input !w-44" defaultValue={w.name} maxLength={40} onBlur={(e) => e.target.value.trim() && void run(call('workspace:update', w.id, { name: e.target.value.trim() }))} />
              <select className="ae-input !w-32" value={w.icon} onChange={(e) => void run(call('workspace:update', w.id, { icon: e.target.value }))} aria-label={t('Icon')}>
                {Object.keys(WORKSPACE_ICONS).map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
              <ColorInput value={w.color} onChange={(color) => void run(call('workspace:update', w.id, { color }))} label={t('Workspace colour')} />
              <select className="ae-input !w-40" value={w.themeId ?? ''} onChange={(e) => void run(call('workspace:update', w.id, { themeId: e.target.value || null }))} aria-label={t('Theme')}>
                <option value="">{t('Global theme')}</option>
                {themes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {themeLabel(theme, t)}
                  </option>
                ))}
              </select>
              <select className="ae-input !w-36" value={w.profileId} onChange={(e) => void run(call('workspace:update', w.id, { profileId: e.target.value }))} aria-label={t('Profile')}>
                {snapshot.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted">{tp(snapshot.tabs.filter((tab) => tab.workspaceId === w.id).length, '{n} tab', '{n} tabs')}</span>
              <WorkspaceChoices workspace={w} run={run} />
              <button className="ae-icon-btn ml-auto" title={t('Save these tabs as a set')} aria-label={t('Save tabs of {name}', { name: w.name })} onClick={() => void run(call('spaces:saveTabs', w.id).then(() => setSetsVersion((v) => v + 1)))}>
                <Save />
              </button>
              <button
                className="ae-icon-btn"
                title={t('Archive: keep the tabs as a set and close the workspace')}
                aria-label={t('Archive {name}', { name: w.name })}
                disabled={snapshot.workspaces.length <= 1}
                onClick={() => void run(call('spaces:archive', w.id).then(() => setSetsVersion((v) => v + 1)))}
              >
                <Archive />
              </button>
              <button className="ae-icon-btn" aria-label={t('Delete {name}', { name: w.name })} disabled={snapshot.workspaces.length <= 1} onClick={() => void run(call('workspace:remove', w.id))}>
                <Trash2 />
              </button>
            </div>
          ))}
        <p className="text-xs text-muted mt-3">{t('Changing a workspace’s profile applies to tabs opened afterwards. Tabs that are already open keep their session.')}</p>
      </Section>
      <SavedSets version={setsVersion} onError={setError} />
      <Section title={t('Profiles')} description={t('Profiles keep cookies, logins, cache and site storage completely separate.')}>
        {snapshot.profiles.map((p) => (
          <div key={p.id} className="flex items-center gap-3 py-3 border-b border-ae-border last:border-0">
            <span className="w-3 h-3 rounded-full" style={{ background: p.color }} />
            <input className="ae-input !w-52" defaultValue={p.name} onBlur={(e) => e.target.value.trim() && void run(call('profile:rename', p.id, e.target.value.trim()))} />
            <button className="ae-btn subtle ml-auto" onClick={() => void run(call('profile:clearData', p.id, ['cookies', 'cache', 'storage']))}>
              {t('Clear data')}
            </button>
            <button className="ae-icon-btn" aria-label={t('Delete {name}', { name: p.name })} disabled={snapshot.profiles.length <= 1} onClick={() => void run(call('profile:remove', p.id))}>
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="flex gap-2 pt-3">
          <input className="ae-input !w-52" placeholder={t('New profile name')} value={newProfile} onChange={(e) => setNewProfile(e.target.value)} />
          <button
            className="ae-btn subtle"
            disabled={!newProfile.trim()}
            onClick={() => {
              void run(call('profile:create', newProfile.trim(), COLORS[snapshot.profiles.length % COLORS.length] as string));
              setNewProfile('');
            }}
          >
            {t('Add profile')}
          </button>
        </div>
      </Section>
    </>
  );
}

/** Saved and archived tab sets: search, open again, rename, delete, export and import. */
function SavedSets({ version, onError }: { version: number; onError: (e: string) => void }) {
  const snapshot = useCore((s) => s.snapshot);
  const [query, setQuery] = useState('');
  const [sets, setSets] = useState<TabSet[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const { t, tp } = useT();
  const locale = useLocale();
  useEffect(() => {
    void call('spaces:list', query).then(setSets);
  }, [query, version, reloads]);
  const reload = () => setReloads((n) => n + 1);
  const run = (p: Promise<unknown>) => p.then(reload).catch((e) => onError(errorText(e)));
  const profileName = (id: string) => snapshot?.profiles.find((p) => p.id === id)?.name ?? t('Default (profile was deleted)');
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const n = await call('spaces:import', await file.text());
      setStatus(tp(n, 'Imported {n} space as a saved set.', 'Imported {n} spaces as saved sets.'));
      reload();
    } catch (e) {
      onError(errorText(e));
    }
  };
  return (
    <Section
      title={t('Saved and archived tabs')}
      description={t('A saved set keeps the addresses, titles and pins of a workspace’s tabs. Cookies and logins stay in the profile, and a set opens again in the profile it came from.')}
      actions={
        <div className="flex gap-2">
          <button className="ae-btn subtle" onClick={() => void call('spaces:exportToFile').then((ok) => ok && setStatus(t('Spaces exported.'))).catch((e) => onError(errorText(e)))}>
            <Download size={14} /> {t('Export')}
          </button>
          <label className="ae-btn subtle cursor-pointer">
            <Upload size={14} /> {t('Import')}
            <input type="file" accept="application/json,.json" className="hidden" data-testid="spaces-import" onChange={(e) => void importFile(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          </label>
        </div>
      }
    >
      {status ? (
        <div role="status" className="mb-2 text-sm text-muted">
          {status}
        </div>
      ) : null}
      <input className="ae-input mb-2" type="search" placeholder={t('Search saved sets by name, page title or address')} aria-label={t('Search saved sets')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {sets.length === 0 ? (
        <p className="text-sm text-muted py-2">{query ? t('No saved sets match.') : t('Nothing saved yet. Use the save or archive button on a workspace.')}</p>
      ) : (
        sets.map((set) => (
          <div key={set.id} data-testid="saved-set" className="flex flex-wrap items-center gap-3 py-2 border-b border-ae-border last:border-0">
            <span style={{ color: set.color }}>
              <NamedIcon name={set.icon} size={16} />
            </span>
            <input className="ae-input !w-44" defaultValue={set.name} maxLength={60} aria-label={t('Set name')} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== set.name && void run(call('spaces:rename', set.id, e.target.value.trim()))} />
            <span className="text-xs text-muted">
              {tp(set.tabs.length, '{n} tab', '{n} tabs')} · {profileName(set.profileId)} · {formatDate(set.createdAt, locale)}
              {set.archived ? ` · ${t('archived')}` : ''}
            </span>
            <button className="ae-btn subtle ml-auto" onClick={() => void run(call('spaces:restore', set.id))}>
              {t('Open as workspace')}
            </button>
            <button className="ae-icon-btn" aria-label={t('Delete saved set {name}', { name: set.name })} onClick={() => void run(call('spaces:delete', set.id))}>
              <Trash2 />
            </button>
          </div>
        ))
      )}
    </Section>
  );
}

function Privacy() {
  const settings = useCore((s) => s.settings);
  const snapshot = useCore((s) => s.snapshot);
  const update = useCore((s) => s.updateSettings);
  const [perms, setPerms] = useState<PermissionRecord[]>([]);
  const [profileId, setProfileId] = useState<string>('');
  const [cookies, setCookies] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { t, tp } = useT();
  const reload = () => void call('permissions:list').then(setPerms);
  useEffect(reload, []);
  useEffect(() => {
    if (!profileId && snapshot?.profiles[0]) setProfileId(snapshot.profiles[0].id);
  }, [snapshot, profileId]);
  useEffect(() => {
    if (profileId) void call('site:cookies', profileId, null).then((list) => setCookies(list.length));
  }, [profileId, done]);
  if (!settings || !snapshot) return null;
  const byOrigin = perms.reduce<Record<string, PermissionRecord[]>>((acc, p) => ((acc[p.origin] ??= []).push(p), acc), {});
  const flash = (text: string) => {
    setDone(text);
    setTimeout(() => setDone(null), 2500);
  };
  return (
    <>
      <Section title={t('Privacy')}>
        <Field label={t('Ask sites not to sell or share my data')} hint={t('Sends the Global Privacy Control signal.')}>
          <Toggle checked={settings.privacy.sendGlobalPrivacyControl} onChange={(v) => void update({ privacy: { sendGlobalPrivacyControl: v } })} />
        </Field>
        <Field label={t('Warn before opening sites without HTTPS')}>
          <Toggle checked={settings.privacy.httpsWarning} onChange={(v) => void update({ privacy: { httpsWarning: v } })} />
        </Field>
        <Field label={t('Clear cookies and site data when Aether closes')}>
          <Toggle checked={settings.privacy.clearOnExit} onChange={(v) => void update({ privacy: { clearOnExit: v } })} />
        </Field>
      </Section>
      <Section title={t('Cookies and cached files')} description={done ?? undefined}>
        <Field label={t('Profile')}>
          <select className="ae-input !w-48" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
            {snapshot.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Cookies')} hint={cookies === null ? '' : tp(cookies, '{n} cookie stored', '{n} cookies stored')}>
          <button className="ae-btn subtle" onClick={() => void call('site:clearCookies', profileId, null).then(() => flash(t('Cookies cleared')))}>
            {t('Clear cookies')}
          </button>
        </Field>
        <Field label={t('Cached images and files')}>
          <button className="ae-btn subtle" onClick={() => void call('site:clearCache', profileId).then(() => flash(t('Cache cleared')))}>
            {t('Clear cache')}
          </button>
        </Field>
        <Field label={t('Browsing history')}>
          <a className="ae-btn subtle" href="aether://history/">
            {t('Manage history')}
          </a>
        </Field>
      </Section>
      <Section
        title={t('Site permissions')}
        description={t('Sites ask before using your camera, microphone, location or notifications. Your answers are listed here.')}
        actions={
          perms.length ? (
            <button className="ae-btn subtle" onClick={() => void call('permissions:clear', null).then(reload)}>
              {t('Reset all')}
            </button>
          ) : undefined
        }
      >
        {Object.keys(byOrigin).length === 0 ? <div className="text-sm text-muted py-3">{t('No saved permissions.')}</div> : null}
        {Object.entries(byOrigin).map(([origin, list]) => (
          <div key={origin} className="py-3 border-b border-ae-border last:border-0">
            <div className="flex items-center">
              <span className="text-sm font-medium flex-1">{origin}</span>
              <button className="ae-btn subtle !h-7 text-xs" onClick={() => void call('permissions:clear', origin).then(reload)}>
                {t('Reset')}
              </button>
            </div>
            <div className="flex flex-wrap gap-3 mt-2">
              {list.map((p) => (
                <label key={p.permission} className="flex items-center gap-2 text-xs">
                  {p.permission}
                  <select
                    className="ae-input !h-7 !w-24 !text-xs"
                    value={p.decision}
                    onChange={(e) => void call('permissions:set', origin, p.permission, e.target.value as PermissionDecision).then(reload)}
                  >
                    <option value="allow">{t('Allow')}</option>
                    <option value="deny">{t('Block')}</option>
                    <option value="ask">{t('Ask')}</option>
                  </select>
                </label>
              ))}
            </div>
          </div>
        ))}
      </Section>
      <Section title={t('Protections that are always on')}>
        <ul className="text-sm text-muted list-disc pl-5 space-y-1 py-2">
          <li>{t('Web pages run in Chromium’s sandbox with context isolation and no Node.js access.')}</li>
          <li>{t('Certificate errors stop the page; Aether has no option to ignore them.')}</li>
          <li>{t('Pop-ups and new windows can only open web addresses, never local programs.')}</li>
          <li>{t('API keys are encrypted with your system keychain.')}</li>
        </ul>
      </Section>
    </>
  );
}

function Downloads() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  if (!settings) return null;
  return (
    <Section title={t('Downloads')}>
      <Field label={t('Ask where to save each file')}>
        <Toggle checked={settings.downloads.askWhereToSave} onChange={(v) => void update({ downloads: { askWhereToSave: v } })} />
      </Field>
      <Field label={t('Download folder')} hint={settings.downloads.directory ?? t('Your system Downloads folder')}>
        <button className="ae-btn subtle" onClick={() => void call('downloads:chooseFolder')}>
          {t('Choose…')}
        </button>
        {settings.downloads.directory ? (
          <button className="ae-btn subtle" onClick={() => void update({ downloads: { directory: null } })}>
            {t('Use default')}
          </button>
        ) : null}
      </Field>
      <Field label={t('Notify me when a download finishes')} hint={t('A system notification while Aether is in the background. Downloaded files are never opened by themselves.')}>
        <Toggle checked={settings.downloads.notify} onChange={(v) => void update({ downloads: { notify: v } })} />
      </Field>
    </Section>
  );
}

function AiSettings() {
  const settings = useCore((s) => s.settings);
  const replace = useCore((s) => s.replaceSection);
  const [keys, setKeys] = useState<Record<string, boolean>>({});
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [encryption, setEncryption] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AiConnectionStatus>>({});
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const [detected, setDetected] = useState<AiDetectedServer[] | null>(null);
  const tr = useT();
  const { t, tp } = tr;
  const locale = useLocale();
  const providers = settings?.ai.providers;
  useEffect(() => on('ai:status', (s) => setStatuses((all) => ({ ...all, [s.providerId]: s }))), []);
  useEffect(() => {
    void call('ai:encryptionAvailable').then(setEncryption);
    if (!providers) return;
    void Promise.all(providers.map(async (p) => [p.id, await call('ai:hasKey', p.id)] as const)).then((entries) => setKeys(Object.fromEntries(entries)));
  }, [providers]);
  if (!settings) return null;
  const ai = settings.ai;
  const save = (next: AiProviderConfig[], active = ai.activeProviderId) => replace('ai', { ...ai, providers: next, activeProviderId: active }).catch((e) => setError(errorText(e)));
  const add = (kind: AiProviderKind, baseUrl?: string) => {
    const id = `${kind}-${Math.random().toString(36).slice(2, 8)}`;
    void save([...ai.providers, newProviderConfig(id, kind, baseUrl ? { baseUrl } : {})], ai.activeProviderId ?? id);
  };
  const check = async (id: string) => {
    setChecking((c) => ({ ...c, [id]: true }));
    try {
      const status = await call('ai:check', id);
      setStatuses((all) => ({ ...all, [id]: status }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setChecking((c) => ({ ...c, [id]: false }));
    }
  };
  const update = (id: string, change: (p: AiProviderConfig) => AiProviderConfig) => void save(ai.providers.map((x) => (x.id === id ? change(x) : x)));
  return (
    <>
      <Section title={t('AI assistant')} description={t('You pick the provider and the model. Aether only sends what you type, and a page’s text only when you choose to include it.')}>
        <Field
          label={t('Ask before sending page content off this computer')}
          hint={t('Applies to servers on your private network (for example your home PC over Tailscale) and on the internet. A server on this computer keeps everything here.')}
        >
          <Toggle checked={ai.confirmBeforeSendingPage} onChange={(v) => void replace('ai', { ...ai, confirmBeforeSendingPage: v })} />
        </Field>
        <Field label={t('Longest page text to send')}>
          <Select
            value={String(ai.maxPageCharacters)}
            options={[8000, 24000, 60000, 120000].map((n) => ({ value: String(n), label: tp(n, '{n} character', '{n} characters', { n: formatNumber(n, locale) }) }))}
            onChange={(v) => void replace('ai', { ...ai, maxPageCharacters: Number(v) })}
          />
        </Field>
        {!encryption ? <p className="text-xs text-[var(--ae-warning)] py-2">{t('System encryption is not available, so API keys cannot be stored on this computer.')}</p> : null}
      </Section>
      <Section
        title={t('Connections')}
        actions={
          <div className="flex gap-2">
          <button className="ae-btn subtle" onClick={() => void call('ai:detectLocal').then(setDetected).catch((e) => setError(errorText(e)))}>
            {t('Find local servers')}
          </button>
          <select className="ae-input !w-48" value="" onChange={(e) => e.target.value && add(e.target.value as AiProviderKind)} aria-label={t('Add provider')}>
            <option value="">{t('Add provider…')}</option>
            {AI_PROVIDER_KINDS.map((p) => (
              <option key={p.kind} value={p.kind}>
                {t(p.name)}
              </option>
            ))}
          </select>
          </div>
        }
      >
        {error ? <div className="text-sm text-[var(--ae-danger)] mb-2">{error}</div> : null}
        {detected ? (
          <div className="text-sm py-2 flex flex-col gap-1.5">
            {detected.length === 0 ? <span className="text-muted">{t('No Magnitude, LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.')}</span> : null}
            {detected.map((d) => {
              const known = ai.providers.some((p) => p.baseUrl.replace(/\/+$/, '') === d.baseUrl);
              return (
                <div key={d.baseUrl} className="flex items-center gap-2">
                  <span className="flex-1">
                    {t('{name} at {address}', { name: d.name, address: d.baseUrl })} · {tp(d.models.length, '{n} model', '{n} models')}
                  </span>
                  <button className="ae-btn subtle" disabled={known} onClick={() => add(d.kind, d.baseUrl)}>
                    {known ? t('Added') : t('Add')}
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
        {ai.providers.length === 0 ? <div className="text-sm text-muted py-3">{t('No providers yet.')}</div> : null}
        {ai.providers.map((p) => (
          <div key={p.id} className="py-3 border-b border-ae-border last:border-0 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <input type="radio" name="active-provider" checked={ai.activeProviderId === p.id} onChange={() => void save(ai.providers, p.id)} aria-label={t('Use this provider')} />
              <input className="ae-input !w-48" defaultValue={p.name} onBlur={(e) => void save(ai.providers.map((x) => (x.id === p.id ? { ...x, name: e.target.value.trim() || x.name } : x)))} />
              <ProviderIcon kind={p.kind} />
              <span className="text-xs text-muted">{t(AI_PROVIDER_KINDS.find((k) => k.kind === p.kind)?.name ?? p.kind)}</span>
              <button
                className="ae-icon-btn ml-auto"
                aria-label={t('Remove {name}', { name: p.name })}
                onClick={async () => {
                  await call('ai:removeKey', p.id);
                  const next = ai.providers.filter((x) => x.id !== p.id);
                  void save(next, ai.activeProviderId === p.id ? (next[0]?.id ?? null) : ai.activeProviderId);
                }}
              >
                <Trash2 />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input className="ae-input" defaultValue={p.baseUrl} placeholder={t('Server address')} aria-label={t('Server address')} onBlur={(e) => update(p.id, (x) => ({ ...x, baseUrl: e.target.value.trim() }))} />
              {statuses[p.id]?.models.length ? (
                <select className="ae-input" value={p.model} aria-label={t('Model')} onChange={(e) => update(p.id, (x) => ({ ...x, model: e.target.value }))}>
                  {!statuses[p.id]!.models.some((m) => m.id === p.model) ? <option value={p.model}>{p.model || t('Choose a model')}</option> : null}
                  {statuses[p.id]!.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {modelLabel(m, { t })}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="ae-input" key={p.model} defaultValue={p.model} placeholder={t('Model')} aria-label={t('Model')} onBlur={(e) => update(p.id, (x) => ({ ...x, model: e.target.value.trim() }))} />
              )}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button className="ae-btn subtle" onClick={() => void check(p.id)} disabled={checking[p.id]}>
                {checking[p.id] ? t('Checking…') : t('Check connection')}
              </button>
              <span className="text-muted">
                <NetworkNote baseUrl={p.baseUrl} />
              </span>
              {statuses[p.id] || checking[p.id] ? (
                <span className="flex items-center gap-1.5 text-muted">
                  <StatusDot status={statuses[p.id] ?? null} />
                  {statusText(statuses[p.id] ?? null, !!checking[p.id], tr)}
                </span>
              ) : null}
            </div>
            {statuses[p.id] && statuses[p.id]!.state !== 'online' && statuses[p.id]!.message ? (
              <div className="text-xs text-muted flex flex-col gap-1">
                <span>{statuses[p.id]!.message}</span>
                {statuses[p.id]!.state === 'offline' ? <StartServerSteps kind={p.kind} baseUrl={p.baseUrl} /> : null}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>{t('Time limits (seconds):')}</span>
              {(
                [
                  ['connectSec', msg('Connect'), 1, 120],
                  ['firstTokenSec', msg('First token'), 5, 1800],
                  ['idleSec', msg('Pause in answer'), 5, 1800],
                ] as const
              ).map(([field, label, min, max]) => (
                <label key={field} className="flex items-center gap-1.5">
                  {t(label)}
                  <input
                    className="ae-input !w-20 !h-7"
                    type="number"
                    min={min}
                    max={max}
                    defaultValue={p.timeouts[field]}
                    aria-label={t('{label} time limit in seconds', { label: t(label) })}
                    onBlur={(e) => {
                      const value = Math.round(Number(e.target.value));
                      if (Number.isFinite(value) && value >= min && value <= max) update(p.id, (x) => ({ ...x, timeouts: { ...x.timeouts, [field]: value } }));
                      else e.target.value = String(p.timeouts[field]);
                    }}
                  />
                </label>
              ))}
            </div>
            <ModelParameters provider={p} onChange={(params) => update(p.id, (x) => ({ ...x, params }))} />
            {KEY_REQUIRED[p.kind] || KEY_OPTIONAL[p.kind] ? (
              <div className="flex gap-2 items-center">
                <input
                  className="ae-input flex-1"
                  type="password"
                  autoComplete="off"
                  placeholder={keys[p.id] ? t('Key saved. Type a new one to replace it.') : KEY_REQUIRED[p.kind] ? t('API key') : p.kind === 'lmstudio' ? t('API token (only if LM Studio requires authentication)') : t('API key (optional)')}
                  aria-label={t('API key')}
                  value={draftKeys[p.id] ?? ''}
                  onChange={(e) => setDraftKeys({ ...draftKeys, [p.id]: e.target.value })}
                />
                <button
                  className="ae-btn subtle"
                  disabled={!draftKeys[p.id]?.trim() || !encryption}
                  onClick={async () => {
                    try {
                      await call('ai:setKey', p.id, (draftKeys[p.id] ?? '').trim());
                      setDraftKeys({ ...draftKeys, [p.id]: '' });
                      setKeys({ ...keys, [p.id]: true });
                    } catch (e) {
                      setError(errorText(e));
                    }
                  }}
                >
                  {t('Save key')}
                </button>
                {keys[p.id] ? (
                  <button className="ae-btn subtle" onClick={() => void call('ai:removeKey', p.id).then(() => setKeys({ ...keys, [p.id]: false }))}>
                    {t('Remove key')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
      </Section>
      <AiModesSettings />
      <ModeConnectionsSettings />
    </>
  );
}

function ShortcutRecorder({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [recording, setRecording] = useState(false);
  const { t } = useT();
  useEffect(() => {
    if (!recording) return;
    void call('shortcuts:recording', true);
    return () => void call('shortcuts:recording', false);
  }, [recording]);
  return (
    <div className="flex items-center gap-1.5">
      <button
        className={`ae-btn !h-8 min-w-[130px] ${recording ? 'primary' : 'subtle'}`}
        onClick={() => setRecording(!recording)}
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          if (!recording) return;
          e.preventDefault();
          if (e.key === 'Escape') {
            setRecording(false);
            return;
          }
          const accel = acceleratorFromInput({ key: e.key, code: e.code, control: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey }, platform);
          if (accel) {
            onChange(accel);
            setRecording(false);
          }
        }}
      >
        {recording ? t('Press keys…') : value ? formatAccelerator(value, platform) : t('Not set')}
      </button>
      {value ? (
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Clear shortcut')} onClick={() => onChange(null)}>
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
  );
}

const TAB_ACTION_LABELS = {
  none: msg('Nothing'),
  close: msg('Close the tab'),
  duplicate: msg('Duplicate the tab'),
  pin: msg('Pin or unpin the tab'),
  mute: msg('Mute or unmute the tab'),
  sleep: msg('Put the tab to sleep'),
} as const;

function MouseActions() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  if (!settings) return null;
  const a = settings.tabActions;
  return (
    <Section title={t('Mouse actions')} description={t('Dragging a tab still moves it; Ctrl+Shift+T brings back a closed tab and Ctrl+Tab goes to the next one (both can be changed below).')}>
      <Field label={t('Double click on a tab')}>
        <Select
          value={a.doubleClick}
          label={t('Double click on a tab')}
          options={(['none', 'close', 'duplicate', 'pin', 'mute', 'sleep'] as const).map((value) => ({ value, label: t(TAB_ACTION_LABELS[value]) }))}
          onChange={(doubleClick) => void update({ tabActions: { doubleClick } })}
        />
      </Field>
      <Field label={t('Middle click on a tab')}>
        <Select
          value={a.middleClick}
          label={t('Middle click on a tab')}
          options={(['close', 'none', 'duplicate', 'sleep'] as const).map((value) => ({ value, label: t(TAB_ACTION_LABELS[value]) }))}
          onChange={(middleClick) => void update({ tabActions: { middleClick } })}
        />
      </Field>
      <Field label={t('Double click on empty space in the tab bar')} hint={t('With an action here, that space no longer moves the window; the toolbar still does.')}>
        <Select
          value={a.emptyDoubleClick}
          label={t('Double click on empty space in the tab bar')}
          options={[
            { value: 'newTab', label: t('Open a new tab') },
            { value: 'reopen', label: t('Reopen the last closed tab') },
            { value: 'none', label: t('Nothing') },
          ]}
          onChange={(emptyDoubleClick) => void update({ tabActions: { emptyDoubleClick } })}
        />
      </Field>
    </Section>
  );
}

function Shortcuts() {
  const settings = useCore((s) => s.settings);
  const replace = useCore((s) => s.replaceSection);
  const [filter, setFilter] = useState('');
  const { t } = useT();
  const effective = useMemo(() => (settings ? effectiveKeybindings(settings, platform) : null), [settings]);
  if (!settings || !effective) return null;
  const conflicts = (id: CommandId, accel: string | null) => (accel ? COMMANDS.filter((c) => c.id !== id && sameAccelerator(effective[c.id] ?? null, accel, platform)).map((c) => t(c.title)) : []);
  const set = (id: CommandId, accel: string | null) => void replace('keybindings', { ...settings.keybindings, [id]: accel });
  const categories = [...new Set(COMMANDS.map((c) => c.category))];
  return (
    <>
    <MouseActions />
    <Section
      title={t('Keyboard shortcuts')}
      description={t('Click a shortcut and press the new keys. Esc cancels. Aether warns when keys are also used by another command or usually by the system.')}
      actions={
        <div className="flex gap-2">
          <input className="ae-input !w-52" placeholder={t('Filter')} value={filter} onChange={(e) => setFilter(e.target.value)} />
          <button className="ae-btn subtle" onClick={() => void call('settings:reset', 'keybindings')}>
            <RotateCcw /> {t('Reset all')}
          </button>
        </div>
      }
    >
      {categories.map((cat) => {
        const list = COMMANDS.filter((c) => c.category === cat && t(c.title).toLowerCase().includes(filter.toLowerCase()));
        if (!list.length) return null;
        return (
          <div key={cat} className="mb-3">
            <div className="text-xs uppercase tracking-wide text-muted pt-3 pb-1">{t(cat)}</div>
            {list.map((c) => {
              const clash = conflicts(c.id, effective[c.id]);
              const system = systemShortcutConflict(effective[c.id] ?? null, platform);
              const hints = [
                ...(clash.length ? [t('Also used by: {commands}', { commands: clash.join(', ') })] : []),
                ...(system ? [t('The system may keep these keys: it {action}.', { action: t(system) })] : []),
              ];
              return (
                <Field key={c.id} label={t(c.title)} hint={hints.length ? hints.join(' ') : undefined}>
                  <ShortcutRecorder value={effective[c.id]} onChange={(v) => set(c.id, v)} />
                  {settings.keybindings[c.id] !== undefined ? (
                    <button
                      className="ae-icon-btn !w-7 !h-7"
                      aria-label={t('Restore default')}
                      title={t('Restore default')}
                      onClick={() => {
                        const next = { ...settings.keybindings };
                        delete next[c.id];
                        void replace('keybindings', next);
                      }}
                    >
                      <RotateCcw size={14} />
                    </button>
                  ) : null}
                </Field>
              );
            })}
          </div>
        );
      })}
    </Section>
    </>
  );
}

function Developer() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  if (!settings) return null;
  return (
    <Section title="Dev Studio" description={t('Adds the Dev Studio button to the toolbar. The panel has page info with SEO and Open Graph tags, console errors, speed figures, an accessibility check, temporary CSS, responsive sizes, visual comparison, colour tools and more.')}>
      <Field label={t('Show Dev Studio')}>
        <Toggle
          checked={settings.developer.enabled}
          onChange={(enabled) => {
            const items = settings.appearance.toolbarItems.filter((i) => i !== 'devmode');
            void update({ developer: { enabled }, appearance: { toolbarItems: enabled ? [...items.slice(0, -1), 'devmode', ...items.slice(-1)] : items } });
          }}
        />
      </Field>
    </Section>
  );
}

/** What each backup part holds and whether restoring it adds to or replaces what is here. */
const BACKUP_PART_INFO: Record<BackupPartId, { label: string; hint: string; replaces: boolean }> = {
  settings: {
    label: msg('Interface settings'),
    hint: msg('Language, appearance values, interface modes, layout, search, start-up, new tab page, reader and assistant options.'),
    replaces: true,
  },
  themes: { label: msg('Themes'), hint: msg('Custom themes and themes saved in Aether Studio.'), replaces: false },
  shortcuts: { label: msg('Keyboard shortcuts'), hint: msg('The shortcuts you changed.'), replaces: true },
  aiModes: { label: msg('AI modes'), hint: msg('Assistant modes you wrote, and the mode for new chats.'), replaces: false },
  aiConnections: { label: msg('AI connections'), hint: msg('Name, type, address, model and parameters of each connection. Never the key.'), replaces: false },
  workspaces: { label: msg('Workspaces'), hint: msg('Open workspaces and saved sets: names, icons, colours and tab addresses.'), replaces: false },
  bookmarks: { label: msg('Bookmarks'), hint: msg('Bookmarks of this profile, with folders, tags and favourites.'), replaces: false },
};

function backupCount(id: BackupPartId, n: number, tp: (count: number, one: string, other: string) => string): string {
  switch (id) {
    case 'settings':
      return tp(n, '{n} section', '{n} sections');
    case 'themes':
      return tp(n, '{n} theme', '{n} themes');
    case 'shortcuts':
      return tp(n, '{n} changed shortcut', '{n} changed shortcuts');
    case 'aiModes':
      return tp(n, '{n} mode', '{n} modes');
    case 'aiConnections':
      return tp(n, '{n} connection', '{n} connections');
    case 'workspaces':
      return tp(n, '{n} workspace or set', '{n} workspaces or sets');
    case 'bookmarks':
      return tp(n, '{n} bookmark', '{n} bookmarks');
  }
}

function PartChecklist({ parts, chosen, onChange, testId, note }: { parts: readonly BackupPartId[]; chosen: BackupPartId[]; onChange: (next: BackupPartId[]) => void; testId: string; note?: (id: BackupPartId) => string }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 py-2">
      {parts.map((id) => (
        <label key={id} className="flex items-start gap-2 text-[13px]">
          <input
            type="checkbox"
            className="mt-0.5"
            data-testid={`${testId}-${id}`}
            checked={chosen.includes(id)}
            onChange={(e) => onChange(e.target.checked ? BACKUP_PARTS.filter((p) => p === id || chosen.includes(p)) : chosen.filter((p) => p !== id))}
          />
          <span className="min-w-0">
            <span className="font-medium">{t(BACKUP_PART_INFO[id].label)}</span>
            {note ? <span className="block text-xs">{note(id)}</span> : null}
            <span className="block text-xs text-muted">{t(BACKUP_PART_INFO[id].hint)}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

function restoreSummary(result: BackupRestoreResult, t: (text: string, vars?: Record<string, string | number>) => string, tp: (count: number, one: string, other: string, vars?: Record<string, string | number>) => string): string[] {
  const lines: string[] = [];
  const r = result.report;
  if (r.settingsSections) lines.push(tp(r.settingsSections, '{n} section of interface settings replaced.', '{n} sections of interface settings replaced.'));
  if (r.shortcuts !== null) lines.push(t('Keyboard shortcuts replaced.'));
  for (const [id, count] of [
    ['themes', r.themes],
    ['aiModes', r.aiModes],
    ['aiConnections', r.aiConnections],
  ] as const) {
    if (!count) continue;
    const part = t(BACKUP_PART_INFO[id].label);
    lines.push(t('{part}: {added} added, {updated} updated, {unchanged} already the same.', { part, added: count.added, updated: count.updated, unchanged: count.unchanged }));
    if (count.skipped) lines.push(t('{part}: {n} skipped because the list is full or the id belongs to a built-in item.', { part, n: count.skipped }));
  }
  if (result.applied.includes('workspaces')) lines.push(tp(result.workspaces, '{n} saved set added under Workspaces.', '{n} saved sets added under Workspaces.'));
  if (result.bookmarks) lines.push(tp(result.bookmarks.added, '{n} bookmark added to the folder “{folder}”.', '{n} bookmarks added to the folder “{folder}”.', { folder: result.bookmarks.folderTitle }));
  if (result.connectionsNeedingKey.length) lines.push(t('Enter the key again for: {names}', { names: result.connectionsNeedingKey.join(', ') }));
  lines.push(...result.notes);
  return lines;
}

function BackupRestore() {
  const { t, tp } = useT();
  const locale = useLocale();
  const [include, setInclude] = useState<BackupPartId[]>([...BACKUP_PARTS]);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [restoreParts, setRestoreParts] = useState<BackupPartId[]>([]);
  const [result, setResult] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void call('backup:undoInfo').then(setUndo, () => setUndo(null));
  }, []);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    run(async () => {
      if (await call('backup:export', include)) setMessage(t('Backup saved.'));
    });
  const open = () =>
    run(async () => {
      const p = await call('backup:open');
      if (!p) return;
      setResult(null);
      setPreview(p);
      setRestoreParts(p.parts.filter((id) => p.counts[id] > 0));
    });
  const restore = () =>
    run(async () => {
      if (!preview) return;
      const r = await call('backup:restore', preview.id, restoreParts);
      setPreview(null);
      setResult(restoreSummary(r, t, tp));
      if (r.undoAt) setUndo({ at: r.undoAt });
    });
  const undoRestore = () =>
    run(async () => {
      if (await call('backup:undo')) setMessage(t('The settings from before the restore are back.'));
      setUndo(null);
    });
  const created = preview?.createdAt ? formatDateTime(new Date(preview.createdAt), locale) : null;
  return (
    <div data-testid="backup-section">
      <Section
        title={t('Backup and restore')}
        description={t('A backup is one file saved on this computer. It is not sync: nothing is uploaded, and changes you make later are not added to the file. Make a new backup when you want a newer copy.')}
      >
        <Field label={t('What to include')} wide>
          <PartChecklist parts={BACKUP_PARTS} chosen={include} onChange={setInclude} testId="backup-part" />
        </Field>
        <p className="text-xs text-muted py-2" data-testid="backup-keys-note">
          {t('API keys and tokens are never included. History, cookies, passwords, downloads, open pages and chats are not included either. After restoring, enter the keys again in the AI assistant settings.')}
        </p>
        <Field label={t('Create backup')} hint={t('Saves the parts you ticked to a file you choose.')}>
          <button className="ae-btn subtle" data-testid="backup-create" disabled={busy || !include.length} onClick={() => void create()}>
            <Save /> {t('Create backup…')}
          </button>
        </Field>
        <Field label={t('Restore from backup')} hint={t('You see what the file holds and choose what to restore before anything changes.')}>
          <button className="ae-btn subtle" data-testid="backup-open" disabled={busy} onClick={() => void open()}>
            <Archive /> {t('Restore from backup…')}
          </button>
        </Field>
        {preview ? (
          <div className="rounded-[var(--ae-radius-sm)] bg-ae-raised p-4 my-3" data-testid="backup-preview">
            <div className="text-[13px] font-medium">{created ? t('Backup from {date}', { date: created }) : t('Backup file {name}', { name: preview.fileName })}</div>
            <p className="text-xs text-muted mt-1">
              {t('Themes, AI modes and connections with the same id are updated, new ones are added, and nothing is removed. Workspaces are added as saved sets. Bookmarks go into a new folder. Interface settings and shortcuts replace the current ones; you can undo that.')}
            </p>
            <PartChecklist
              parts={preview.parts}
              chosen={restoreParts}
              onChange={setRestoreParts}
              testId="backup-restore-part"
              note={(id) => `${backupCount(id, preview.counts[id], tp)} · ${BACKUP_PART_INFO[id].replaces ? t('replaces current values') : t('adds, keeps what you have')}`}
            />
            {preview.connectionsNeedingKey.length ? (
              <p className="text-xs text-[var(--ae-warning)] mt-1" data-testid="backup-needs-key">
                {t('These connections had a key, which is not in the backup. Enter it again after restoring: {names}', { names: preview.connectionsNeedingKey.join(', ') })}
              </p>
            ) : null}
            {preview.damagedParts.length ? (
              <p className="text-xs text-muted mt-1">
                {t('Some parts of the file could not be read and will be skipped: {parts}', { parts: preview.damagedParts.map((id) => t(BACKUP_PART_INFO[id].label)).join(', ') })}
              </p>
            ) : null}
            {preview.droppedItems ? (
              <p className="text-xs text-muted mt-1">{tp(preview.droppedItems, '{n} item in the file is invalid and will be skipped.', '{n} items in the file are invalid and will be skipped.')}</p>
            ) : null}
            {preview.ignoredSecretFields ? (
              <p className="text-xs text-muted mt-1">
                {tp(preview.ignoredSecretFields, '{n} field that looked like a key or password was ignored.', '{n} fields that looked like keys or passwords were ignored.')}
              </p>
            ) : null}
            <div className="flex gap-2 mt-3">
              <button className="ae-btn primary" data-testid="backup-restore" disabled={busy || !restoreParts.length} onClick={() => void restore()}>
                <RotateCcw /> {t('Restore')}
              </button>
              <button className="ae-btn subtle" disabled={busy} onClick={() => setPreview(null)}>
                {t('Cancel')}
              </button>
            </div>
          </div>
        ) : null}
        {result ? (
          <div className="text-[13px] py-2" data-testid="backup-result" role="status">
            <div className="font-medium">{t('Restore finished.')}</div>
            <ul className="list-disc pl-5 text-xs text-muted">
              {result.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {message ? (
          <p className="text-[13px] py-2" role="status" data-testid="backup-message">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="text-[13px] py-2 text-[var(--ae-danger)]" role="alert" data-testid="backup-error">
            {error}
          </p>
        ) : null}
        {undo ? (
          <Field
            label={t('Undo restore')}
            hint={t('Puts back all settings as they were before the last restore ({date}), including themes, AI modes and connections. Settings changed since then go back too. Bookmarks and workspaces added by the restore stay; remove them by hand if you do not want them.', {
              date: formatDateTime(new Date(undo.at), locale),
            })}
          >
            <button className="ae-btn subtle" data-testid="backup-undo" disabled={busy} onClick={() => void undoRestore()}>
              <RotateCcw /> {t('Undo restore')}
            </button>
          </Field>
        ) : null}
      </Section>
    </div>
  );
}

function Backup() {
  const [message, setMessage] = useState<string | null>(null);
  const { t } = useT();
  return (
    <>
      <BackupRestore />
      <Section title={t('Import, export and reset')} description={message ?? undefined}>
        <Field label={t('Export appearance to a file')} hint={t('Theme, colours, layout and interface modes, as an Aether Studio file. Use a backup for everything else.')}>
          <button
            className="ae-btn subtle"
            data-testid="appearance-export"
            onClick={() => void call('settings:exportToFile').then((ok) => ok && setMessage(t('Appearance exported.')), (e) => setMessage(errorText(e)))}
          >
            <Upload /> {t('Export…')}
          </button>
        </Field>
        <Field label={t('Import appearance from a file')} hint={t('Replaces the current appearance with the one in an Aether Studio file.')}>
          <button
            className="ae-btn subtle"
            data-testid="appearance-import"
            onClick={() =>
              void call('settings:importFromFile').then(
                (s) => s && setMessage(t('Appearance imported.')),
                (e) => setMessage(errorText(e)),
              )
            }
          >
            <Download /> {t('Import…')}
          </button>
        </Field>
        <Field label={t('Reset all settings')} hint={t('Tabs, history and bookmarks are kept.')}>
          <button
            className="ae-btn danger"
            onClick={() => {
              if (confirm(t('Reset all settings to their defaults?'))) void call('settings:reset').then(() => setMessage(t('Settings reset')));
            }}
          >
            <RotateCcw /> {t('Reset')}
          </button>
        </Field>
      </Section>
    </>
  );
}

const VIEWS: Record<SectionId, () => ReactNode> = {
  general: General,
  modes: Modes,
  workspaces: Workspaces,
  privacy: Privacy,
  shield: ShieldSettings,
  downloads: Downloads,
  ai: AiSettings,
  'ai-center': AiControlCenter,
  hud: HudSettingsSection,
  shortcuts: Shortcuts,
  developer: Developer,
  sync: SyncSettings,
  backup: Backup,
};

export default function Settings() {
  const initial = (location.hash.slice(1) as SectionId) || 'general';
  const [view, setView] = useState<SectionId>(SECTIONS.some((s) => s.id === initial) ? initial : 'general');
  const [query, setQuery] = useState('');
  const { t } = useT();
  useEffect(() => {
    const onHash = () => {
      const id = location.hash.slice(1) as SectionId;
      if (SECTIONS.some((s) => s.id === id)) setView(id);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const View = VIEWS[view];
  const visible = SECTIONS.filter((s) => t(s.title).toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="max-w-6xl mx-auto px-6 md:px-8 py-10 grid grid-cols-1 md:grid-cols-[230px_1fr] gap-8">
      <nav className="flex flex-col gap-1 md:sticky md:top-10 h-fit">
        <PageHeader title={t('Settings')} />
        <label className="relative mb-2">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="ae-input !pl-9" placeholder={t('Find a section')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {visible.map((s) => (
          <button
            key={s.id}
            className={`ae-btn !justify-start !h-auto min-h-[30px] !whitespace-normal py-1 text-left ${view === s.id ? 'primary' : 'subtle'}`}
            onClick={() => {
              setView(s.id);
              history.replaceState(null, '', `#${s.id}`);
            }}
          >
            <s.icon className="flex-none" /> <span className="min-w-0">{t(s.title)}</span>
          </button>
        ))}
        <a className="ae-btn subtle !justify-start" href="aether://studio/">
          <Palette /> Aether Studio
        </a>
      </nav>
      <div className="min-w-0">
        <View />
      </div>
    </div>
  );
}

/** A workspace's own AI connection and mode, new-tab page and tab layout (each optional). */
function WorkspaceChoices({ workspace: w, run }: { workspace: Workspace; run: (p: Promise<unknown>) => Promise<unknown> }) {
  const settings = useCore((s) => s.settings);
  const { t } = useT();
  if (!settings) return null;
  const modes = allModes(settings.ai.customModes);
  const update = (patch: Partial<Workspace>) => void run(call('workspace:update', w.id, patch));
  return (
    <div className="basis-full flex flex-wrap items-center gap-2 pl-8 text-sm">
      <select className="ae-input !w-44" value={w.aiProviderId ?? ''} onChange={(e) => update({ aiProviderId: e.target.value || null })} aria-label={t('AI connection in this workspace')}>
        <option value="">{t('AI: the connection from Settings')}</option>
        {settings.ai.providers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <select className="ae-input !w-40" value={w.aiMode ?? ''} onChange={(e) => update({ aiMode: e.target.value || null })} aria-label={t('AI mode in this workspace')}>
        <option value="">{t('AI: the default mode')}</option>
        {modes.map((m) => (
          <option key={m.id} value={m.id}>
            {t(m.name)}
          </option>
        ))}
      </select>
      <select className="ae-input !w-40" value={w.tabLayout ?? ''} onChange={(e) => update({ tabLayout: (e.target.value || null) as Workspace['tabLayout'] })} aria-label={t('Tab layout in this workspace')}>
        <option value="">{t('Tabs: as in Aether Studio')}</option>
        <option value="top">{t('Tabs on top')}</option>
        <option value="bottom">{t('Tabs at the bottom')}</option>
        <option value="left">{t('Tabs on the left')}</option>
        <option value="right">{t('Tabs on the right')}</option>
        <option value="icons">{t('Icons only')}</option>
        <option value="floating">{t('Floating panels')}</option>
      </select>
      <input
        key={w.startPage ?? ''}
        className="ae-input !w-56"
        defaultValue={w.startPage ?? ''}
        placeholder={t('New tab opens: start page')}
        aria-label={t('Page a new tab opens in this workspace')}
        maxLength={2048}
        onBlur={(e) => {
          const value = e.target.value.trim();
          if (value !== (w.startPage ?? '')) update({ startPage: value || null });
        }}
      />
    </div>
  );
}
