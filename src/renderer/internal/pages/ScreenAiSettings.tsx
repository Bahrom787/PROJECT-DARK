/**
 * Settings → AI Screen Assistant (Aether 2.4): the shortcut, the model, the monitor, the window,
 * and what the user decided: whether it is on at all and whether pictures are kept. Those two are
 * not settings a page can write; the main process keeps them (screen:* channels).
 */
import { FolderOpen, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { modelLabel, type AiConnectionStatus } from '@shared/ai';
import { modelCapabilities } from '@shared/ai-capabilities';
import { COMMANDS, sameAccelerator } from '@shared/commands';
import { HUD_ANCHORS, HUD_FONTS, HUD_MAX, HUD_MIN } from '@shared/hud';
import { msg } from '@shared/i18n';
import { formatNumber } from '@shared/i18n/format';
import { networkOfUrl } from '@shared/network';
import { findFixed, type ScreenAiSettings, type ScreenInfo } from '@shared/screen-ai';
import { effectiveKeybindings } from '@shared/settings';
import { systemShortcutConflict } from '@shared/system-shortcuts';
import { call, isPhone, on, platform } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { DesktopOnly, Field, Section, Select, Slider, Toggle } from '@common/ui';
import { errorText } from '../Shell';
import { ShortcutRecorder } from '../ShortcutRecorder';

const ANCHOR_LABELS: Record<ScreenAiSettings['anchor'], string> = { 'top-right': msg('Top right'), 'top-left': msg('Top left'), 'bottom-right': msg('Bottom right'), 'bottom-left': msg('Bottom left') };
const FONT_LABELS: Record<ScreenAiSettings['font'], string> = { system: msg('Interface font'), sans: msg('Sans serif'), serif: msg('Serif'), mono: msg('Monospace') };

const SHORTCUT_PROBLEMS: Record<NonNullable<ScreenInfo['shortcut']['problem']>, string> = {
  off: msg('No shortcut is set, so the assistant opens only from the command palette or the icon in the notification area.'),
  'no-modifier': msg('Add Ctrl, Alt or Cmd: this key alone could then not be typed in any program.'),
  unsupported: msg('The system cannot use these keys everywhere. Choose a letter, a digit or a function key.'),
  taken: msg('Another program or the system already uses these keys. Choose others.'),
};

export function ScreenAiSettingsSection() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const replace = useCore((s) => s.replaceSection);
  const { t, tp, locale } = useT();
  const [info, setInfo] = useState<ScreenInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => void call('screen:info').then(setInfo, () => undefined), []);
  // The shortcut is registered again after a change; monitors and permissions change outside.
  const keys = settings ? effectiveKeybindings(settings, platform)['ai.screen'] : null;
  const active = info?.active ?? false;
  useEffect(() => {
    const timer = setTimeout(refresh, 150);
    addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      removeEventListener('focus', refresh);
    };
  }, [refresh, keys]);

  if (!settings) return null;
  const s = settings.screenAi;
  const failed = (e: unknown) => setError(errorText(e));
  const set = (patch: Partial<ScreenAiSettings>) => void update({ screenAi: patch }).catch(failed);
  const change = (work: Promise<ScreenInfo>) => void work.then(setInfo, failed);

  const clash = keys ? COMMANDS.filter((c) => c.id !== 'ai.screen' && sameAccelerator(effectiveKeybindings(settings, platform)[c.id], keys, platform)).map((c) => t(c.title)) : [];
  const system = systemShortcutConflict(keys, platform);
  const shortcutHint = [
    info?.shortcut.registered ? t('Works in every program, also over full screen. The same keys close the window.') : '',
    active && info?.shortcut.problem ? t(SHORTCUT_PROBLEMS[info.shortcut.problem]) : '',
    clash.length ? t('Also used by: {commands}', { commands: clash.join(', ') }) : '',
    system ? t('The system may keep these keys: it {action}.', { action: t(system) }) : '',
  ].filter(Boolean);

  const displays = info?.displays ?? [];
  const displayName = (d: ScreenInfo['displays'][number], i: number) => `${d.name || t('Monitor {n}', { n: i + 1 })} · ${d.width}×${d.height}${d.primary ? ` · ${t('main')}` : ''}`;
  /** Two of a kind cannot be told apart after the system renumbered them, so that is kept too. */
  const alike = (d: ScreenInfo['displays'][number]) => displays.filter((x) => x.name === d.name && x.width === d.width && x.height === d.height).length;
  const fixed = s.fixedDisplay ? findFixed(displays, s.fixedDisplay) : null;
  const fixedMissing = s.display === 'fixed' && !fixed;

  return (
    <>
      <Section
        title={t('AI Screen Assistant')}
        description={t('Press the keys in any program: Aether takes one picture of the screen and shows it to you. After you press Send, a model that reads pictures explains the tasks step by step, or gives short numbered answers, in a small window on top.')}
      >
        {error ? (
          <div className="text-xs text-[var(--ae-danger)] py-2" role="alert">
            {error}
          </div>
        ) : null}
        <Field label={t('Use the screen assistant')} hint={t('Off until you turn it on: the keys are free for other programs and nothing is captured. Turning it off also stops a picture that is being taken.')}>
          <Toggle checked={active} onChange={(v) => change(call('screen:setActive', v))} label={t('Use the screen assistant')} />
        </Field>
        <DesktopOnly>
          <Field label={t('Shortcut')} hint={shortcutHint.join(' ') || undefined}>
            <ShortcutRecorder value={keys} onChange={(v) => void replace('keybindings', { ...(useCore.getState().settings ?? settings).keybindings, 'ai.screen': v }).catch(failed)} />
          </Field>
        </DesktopOnly>
        <Field label={t('Show first')} hint={t('You can switch in the window; the same picture is used.')}>
          <Select
            value={s.firstMode}
            label={t('Show first')}
            options={[
              { value: 'explain', label: t('Explanations step by step') },
              { value: 'answers', label: t('Short answers only') },
            ]}
            onChange={(firstMode) => set({ firstMode })}
          />
        </Field>
        <DesktopOnly>
          <Field label={t('Keep running when the browser window is closed')} hint={t('Closing the window then only puts it away: open pages stay open, and the icon in the notification area or the menu bar opens Aether or quits it.')}>
            <Toggle checked={s.background} onChange={(v) => set({ background: v })} label={t('Keep running when the browser window is closed')} />
          </Field>
        </DesktopOnly>
        {isPhone ? (
          <p className="text-sm pt-3" data-testid="screen-ai-phone">
            {t('To ask about what is on the screen in any app: in the Shortcuts app put “Take Screenshot” and “Ask Aether about a picture” together, then choose this shortcut for a double tap on the back (Settings → Accessibility → Touch → Back Tap) or for the Action button. You can also share a screenshot and pick Aether.')}
          </p>
        ) : null}
        <p className="text-xs text-muted pt-3">
          {t('For studying on your own, practice and everyday work. The window is visible in screen sharing and recordings, and pictures protected by a program stay black: Aether does not get around either.')}
        </p>
      </Section>

      <ModelSection s={s} set={set} />

      <Section title={t('Picture')} description={t('One picture for each press. It stays in memory and is overwritten when the window closes.')}>
        {info?.access === 'needed' ? (
          <Field label={t('macOS has not allowed Aether to see the screen yet')} hint={t('Turn on Aether Browser under Privacy & Security → Screen & System Audio Recording. macOS may ask to restart Aether after that.')}>
            <button className="ae-btn primary" onClick={() => void call('screen:openAccess')}>
              {t('Open System Settings')}
            </button>
            <button className="ae-btn subtle" onClick={() => void call('screen:restart')}>
              {t('Restart Aether')}
            </button>
          </Field>
        ) : info?.access === 'granted' ? (
          <Field label={t('Permission to see the screen')}>
            <span className="text-xs text-muted">{t('Given in macOS')}</span>
          </Field>
        ) : null}
        <DesktopOnly>
          <Field label={t('Monitor to take')} hint={fixedMissing ? t('The chosen monitor is not connected now. Until it is back, the assistant takes nothing and asks which monitor to use.') : undefined}>
            <Select
              value={s.display === 'fixed' ? `id:${fixed?.id ?? 'missing'}` : s.display}
              label={t('Monitor to take')}
              options={[
                { value: 'cursor', label: t('The one with the pointer') },
                { value: 'primary', label: t('The main one') },
                ...displays.map((d, i) => ({ value: `id:${d.id}`, label: displayName(d, i) })),
                ...(fixedMissing ? [{ value: 'id:missing', label: s.fixedDisplay?.name || t('Not connected') }] : []),
              ]}
              onChange={(v) => {
                if (v === 'cursor' || v === 'primary') return set({ display: v });
                const d = displays.find((x) => `id:${x.id}` === v);
                if (d) set({ display: 'fixed', fixedDisplay: { id: d.id, name: d.name, width: d.width, height: d.height, unique: alike(d) === 1 } });
              }}
            />
          </Field>
        </DesktopOnly>
        <Field label={t('Detail')} hint={t('High keeps small print and formulas readable; Standard is faster and uses fewer tokens.')}>
          <Select
            value={s.detail}
            label={t('Detail')}
            options={[
              { value: 'high', label: t('High (up to 2560 px)') },
              { value: 'standard', label: t('Standard (up to 1568 px)') },
            ]}
            onChange={(detail) => set({ detail })}
          />
        </Field>
        <Field label={t('Keep every picture on this computer')} hint={t('Off unless you turn it on. What you sent is kept, without the parts you left out. The files are not encrypted and stay until you delete them.')}>
          <Toggle checked={info?.keepScreenshots ?? false} onChange={(v) => change(call('screen:setKeep', v))} label={t('Keep every picture on this computer')} />
        </Field>
        {info && (info.keepScreenshots || info.saved.count > 0) ? (
          <Field label={t('Kept pictures')} hint={`${tp(info.saved.count, '{n} picture', '{n} pictures')} · ${formatNumber(info.saved.bytes / 1_048_576, locale, { maximumFractionDigits: 1 })} MB`}>
            {info.saved.count > 0 ? (
              <>
                <button className="ae-btn subtle" onClick={() => void call('screen:openSaved')}>
                  <FolderOpen size={14} /> {t('Open folder')}
                </button>
                <button
                  className="ae-btn danger"
                  onClick={() => {
                    if (confirm(t('Delete all kept pictures of the screen? This cannot be undone.'))) change(call('screen:clearSaved'));
                  }}
                >
                  <Trash2 size={14} /> {t('Delete all')}
                </button>
              </>
            ) : null}
          </Field>
        ) : null}
      </Section>

      <Section title={t('Before a picture is sent')} description={t('The window shows every picture first, also when the model is on this computer. You can send only a part of it, paint over what is private, and see the exact address it goes to. Consent holds for that one picture and that address, and ends when the connection changes.')}>
        <p className="text-xs text-muted py-2">{t('“Find text and personal details” reads the picture on this computer (English, Russian and Uzbek, without the internet) and suggests what to hide: e-mail addresses, phone and card numbers, keys and passwords. It does not find everything.')}</p>
      </Section>

      <Section title={t('Window')} description={t('You can also move the window by its top bar and resize it by its corner.')}>
        <DesktopOnly>
          <Field label={t('Show it on')}>
            <Select
              value={s.showOn}
              label={t('Show it on')}
              options={[
                { value: 'captured', label: t('The monitor in the picture') },
                { value: 'other', label: t('Another monitor, when there is one') },
              ]}
              onChange={(showOn) => set({ showOn })}
            />
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Corner')}>
            <Select value={s.anchor} label={t('Corner')} options={HUD_ANCHORS.map((a) => ({ value: a, label: t(ANCHOR_LABELS[a]) }))} onChange={(anchor) => set({ anchor, offsetX: 16, offsetY: 16 })} />
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Width')}>
            <Slider value={s.width} min={HUD_MIN.width} max={Math.min(1000, HUD_MAX.width)} step={10} onChange={(width) => set({ width })} format={(v) => `${v} px`} label={t('Width')} />
          </Field>
        </DesktopOnly>
        <DesktopOnly>
          <Field label={t('Height')}>
            <Slider value={s.height} min={HUD_MIN.height} max={Math.min(1000, HUD_MAX.height)} step={10} onChange={(height) => set({ height })} format={(v) => `${v} px`} label={t('Height')} />
          </Field>
        </DesktopOnly>
        <Field label={t('Opacity')} hint={t('Of the background; the text stays solid.')}>
          <Slider value={s.opacity} min={0.2} max={1} step={0.01} onChange={(opacity) => set({ opacity })} format={(v) => `${Math.round(v * 100)}%`} label={t('Opacity')} />
        </Field>
        <Field label={t('Font')}>
          <Select value={s.font} label={t('Font')} options={HUD_FONTS.map((f) => ({ value: f, label: t(FONT_LABELS[f]) }))} onChange={(font) => set({ font })} />
        </Field>
        <Field label={t('Text size')}>
          <Slider value={s.fontSize} min={11} max={26} onChange={(fontSize) => set({ fontSize })} format={(v) => `${v} px`} label={t('Text size')} />
        </Field>
      </Section>
    </>
  );
}

/** The connection and model for pictures, and whether that model can read them. */
function ModelSection({ s, set }: { s: ScreenAiSettings; set: (patch: Partial<ScreenAiSettings>) => void }) {
  const ai = useCore((state) => state.settings?.ai);
  const tr = useT();
  const { t } = tr;
  const [status, setStatus] = useState<AiConnectionStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const active = ai?.providers.find((p) => p.id === ai.activeProviderId) ?? ai?.providers[0] ?? null;
  const provider = ai?.providers.find((p) => p.id === s.providerId) ?? active;
  const key = provider ? `${provider.id}|${provider.baseUrl}` : null;

  const check = useCallback((id: string) => {
    setChecking(true);
    void call('ai:check', id)
      .catch(() => undefined)
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    setStatus(null);
    if (!provider) return;
    let alive = true;
    const off = on('ai:status', (next) => {
      if (alive && next.providerId === provider.id) setStatus(next);
    });
    void call('ai:status', provider.id).then((known) => {
      if (!alive) return;
      if (known) setStatus(known);
      // A server on the internet is asked only when the user presses Check.
      else if (networkOfUrl(provider.baseUrl) !== 'internet') check(provider.id);
    });
    return () => {
      alive = false;
      off();
    };
  }, [key, check]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ai) return null;
  if (!provider) {
    return (
      <Section title={t('Model')}>
        <p className="text-xs text-muted py-2">{t('Add an AI connection first (AI assistant, on the left): LM Studio, another server or an API with a model that reads pictures.')}</p>
      </Section>
    );
  }
  const own = s.providerId === provider.id ? s.model : '';
  const model = own || provider.model;
  const { vision } = modelCapabilities(status, model);
  const models = status?.models ?? [];
  const verdict =
    vision === true
      ? t('The server says this model reads pictures.')
      : vision === false
        ? t('The server says this model reads only text. The assistant will not work with it; choose one with vision.')
        : t('The server does not say whether this model reads pictures. If it cannot, the window tells you.');
  return (
    <Section title={t('Model')} description={t('Text, formulas, tables and pictures are read by the model itself, so how well it reads them depends on the model you choose here. It must have vision.')}>
      <Field label={t('Connection')}>
        <Select
          value={ai.providers.some((p) => p.id === s.providerId) ? (s.providerId as string) : ''}
          label={t('Connection')}
          options={[{ value: '', label: t('The active one ({name})', { name: active?.name ?? '' }) }, ...ai.providers.map((p) => ({ value: p.id, label: p.name }))]}
          onChange={(id) => set({ providerId: id || null, model: '' })}
        />
      </Field>
      <Field label={t('Model')} hint={model ? verdict : status?.message}>
        {models.length || own ? (
          <Select
            value={own}
            label={t('Model')}
            options={[
              { value: '', label: provider.model ? t('The connection’s ({model})', { model: provider.model }) : t('Chosen from the server’s list') },
              // Models that read pictures come first.
              ...[...models].sort((a, b) => Number(b.vision === true) - Number(a.vision === true)).map((m) => ({ value: m.id, label: modelLabel(m, tr) })),
              ...(own && !models.some((m) => m.id === own) ? [{ value: own, label: own }] : []),
            ]}
            onChange={(id) => set(id ? { providerId: provider.id, model: id } : { model: '' })}
          />
        ) : (
          <span className="text-xs text-muted">{provider.model || t('Not checked yet')}</span>
        )}
        <button className="ae-icon-btn" aria-label={t('Check {name}', { name: provider.name })} title={t('Check {name}', { name: provider.name })} disabled={checking} onClick={() => check(provider.id)}>
          <RefreshCw size={14} className={checking ? 'animate-spin' : ''} />
        </button>
      </Field>
    </Section>
  );
}
