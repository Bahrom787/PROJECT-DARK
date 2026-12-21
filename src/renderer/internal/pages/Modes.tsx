/**
 * Browser modes and the Memory Manager on aether://performance.
 */
import { BatteryLow, Briefcase, Code2, Gamepad2, GraduationCap, Lock, LockOpen, Moon, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BROWSER_MODES, BROWSER_MODE_INFO, type BrowserMode } from '@shared/browser-modes';
import { MEMORY_PRESETS, memoryPolicy, type MemoryMode } from '@shared/memory';
import type { ProcessMetric, TabState } from '@shared/types';
import { hostOf } from '@shared/url';
import { msg } from '@shared/i18n';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { Field, Section, Select, Toggle } from '@common/ui';
import { formatBytes } from './Downloads';
import { errorText } from '../Shell';

export const MODE_ICONS: Record<BrowserMode, ReactNode> = {
  standard: <Sparkles size={18} />,
  gaming: <Gamepad2 size={18} />,
  productivity: <Briefcase size={18} />,
  study: <GraduationCap size={18} />,
  coding: <Code2 size={18} />,
  battery: <BatteryLow size={18} />,
};

export function BrowserModesSection() {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  if (!settings) return null;
  const active = settings.browserModes.active;
  const run = (p: Promise<unknown>) => p.then(() => setError(null), (e: unknown) => setError(errorText(e)));
  return (
    <Section
      title={t('Browser mode')}
      description={t('Each mode keeps its own look and performance settings: changes you make while a mode is on stay with that mode. Modes change only Aether, never the sites you have open, and never stop other programs.')}
    >
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3" data-testid="browser-modes">
        {BROWSER_MODES.map((mode) => {
          const info = BROWSER_MODE_INFO[mode];
          const on = mode === active;
          return (
            <button
              key={mode}
              className={`text-left p-3 rounded-[var(--ae-radius-sm)] border ${on ? 'border-[var(--ae-accent)] bg-[var(--ae-accent-soft)]' : 'border-ae-border hover:bg-ae-raised'}`}
              aria-pressed={on}
              data-mode={mode}
              onClick={() => void run(call('mode:set', mode))}
            >
              <div className="flex items-center gap-2 font-medium">
                {MODE_ICONS[mode]} {t(info.title)}
                {mode === 'gaming' ? <span className="ml-auto text-[10px] text-muted font-mono">Ctrl+Shift+G</span> : null}
              </div>
              <div className="text-xs text-muted mt-1">{t(info.description)}</div>
            </button>
          );
        })}
      </div>
      {error ? <div className="text-sm text-[var(--ae-danger)] mt-2">{error}</div> : null}
      <div className="flex items-center gap-2 mt-3">
        <button className="ae-btn" data-testid="mode-reset" disabled={active === 'standard'} onClick={() => void run(call('mode:reset', active))}>
          <RotateCcw size={14} /> {t('Reset this mode to its starting values')}
        </button>
      </div>
      <Field label={t('Show memory and processor use in the toolbar while Gaming is on')}>
        <Toggle checked={settings.browserModes.gameHud} onChange={(v) => void update({ browserModes: { gameHud: v } })} />
      </Field>
      <Field label={t('Offer to stop a local AI answer when Gaming starts')} hint={t('Nothing is stopped without your click.')}>
        <Toggle checked={settings.browserModes.offerStopAi} onChange={(v) => void update({ browserModes: { offerStopAi: v } })} />
      </Field>
      <Field
        label={t('Lite Mode')}
        hint={t('For computers with little memory: no animations or WebGL effects, simple glass, no moving wallpaper, slower widgets, at most 4 background tabs awake for 10 minutes. Sites, bookmarks and your data stay as they are.')}
      >
        <Toggle checked={settings.performance.lite} onChange={(v) => void update({ performance: { lite: v } })} />
      </Field>
    </Section>
  );
}

const MEMORY_MODE_LABEL: Record<MemoryMode, string> = {
  auto: msg('Automatic (performance mode)'),
  disabled: msg('Disabled'),
  balanced: msg('Balanced'),
  aggressive: msg('Aggressive Memory Saving'),
  custom: msg('Custom'),
};

/** Why a tab is not put to sleep by itself now, or null. */
function protection(tab: TabState, visible: boolean, exceptions: string[], t: (s: string) => string): string | null {
  if (tab.sleeping) return null;
  if (visible) return t('On screen');
  if (tab.audible || tab.mediaPlaying) return t('Playing audio or video');
  if (tab.keepAwake) return t('Kept awake');
  if (exceptions.some((e) => {
    const host = hostOf(tab.url);
    return host === e || host.endsWith(`.${e}`);
  }))
    return t('Site exception');
  return null;
}

export function MemoryManagerSection({ metrics, onMessage }: { metrics: ProcessMetric[]; onMessage: (text: string | null) => void }) {
  const settings = useCore((s) => s.settings);
  const update = useCore((s) => s.updateSettings);
  const snapshot = useCore((s) => s.snapshot);
  const tr = useT();
  const { t, tp } = tr;
  const [site, setSite] = useState('');
  if (!settings) return null;
  const p = settings.performance;
  const policy = memoryPolicy(p, snapshot?.window.onBattery ?? false);
  const byTab = new Map(metrics.filter((m) => m.tabId).map((m) => [m.tabId as string, m]));
  const activeId = snapshot ? snapshot.activeTabs[snapshot.activeWorkspaceId] : null;
  const split = snapshot?.splits.find((sp) => activeId && sp.tabIds.includes(activeId));
  const visible = new Set(split ? split.tabIds : activeId ? [activeId] : []);
  const tabs = snapshot?.tabs ?? [];
  const addException = (raw: string) => {
    const host = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '');
    if (!/^[a-z0-9.-]+\.[a-z0-9-]+$|^localhost$/.test(host) || p.sleepExceptions.includes(host)) return;
    void update({ performance: { sleepExceptions: [...p.sleepExceptions, host] } });
    setSite('');
  };
  const minutes = (n: number) => (n === 0 ? t('never') : n >= 60 && n % 60 === 0 ? tp(n / 60, '{n} hour', '{n} hours') : tp(n, '{n} minute', '{n} minutes'));
  return (
    <Section
      title={t('Memory Manager')}
      description={t('Background tabs go to sleep to free memory; a sleeping tab keeps its address and history and loads again when you open it. Some sites can lose what they held in memory, such as the position in a video.')}
    >
      <Field label={t('Mode')} hint={t('In use: tabs sleep after {time}; {limit}.', { time: minutes(policy.sleepMinutes), limit: policy.maxLive ? tp(policy.maxLive, 'at most {n} background tab awake', 'at most {n} background tabs awake') : t('no limit of awake tabs') })}>
        <Select
          value={p.memoryMode}
          label={t('Memory Manager mode')}
          options={(Object.keys(MEMORY_MODE_LABEL) as MemoryMode[]).map((value) => ({ value, label: t(MEMORY_MODE_LABEL[value]) }))}
          onChange={(memoryMode) => {
            const preset = memoryMode === 'balanced' || memoryMode === 'aggressive' ? MEMORY_PRESETS[memoryMode] : null;
            void update({ performance: { memoryMode, ...(memoryMode === 'custom' && p.memoryMode !== 'custom' ? { maxLiveTabs: preset?.maxLive ?? (policy.maxLive || 6), sleepAfterMinutes: policy.sleepMinutes || 30 } : {}) } });
          }}
        />
      </Field>
      {p.memoryMode === 'custom' ? (
        <>
          <Field label={t('Background tabs kept awake at most')} hint={t('0 means no limit. Over the limit, the tabs unused for longest sleep first, after a minute in the background.')}>
            <input
              className="ae-input !w-24"
              type="number"
              min={0}
              max={50}
              aria-label={t('Background tabs kept awake at most')}
              value={p.maxLiveTabs}
              onChange={(e) => {
                const n = Math.max(0, Math.min(50, Math.round(Number(e.target.value) || 0)));
                void update({ performance: { maxLiveTabs: n } });
              }}
            />
          </Field>
          <Field label={t('Sleep after')}>
            <Select
              value={String(p.sleepAfterMinutes ?? 30)}
              options={['1', '5', '15', '30', '60', '240', '0'].map((v) => ({ value: v, label: minutes(Number(v)) }))}
              onChange={(v) => void update({ performance: { sleepAfterMinutes: Number(v) } })}
            />
          </Field>
        </>
      ) : null}
      {p.memoryMode === 'auto' ? (
        <Field label={t('Memory Saver: sleep inactive tabs after')} hint={t('Overrides the mode. Leave on Automatic to use the mode’s value.')}>
          <Select
            value={String(p.sleepAfterMinutes ?? 'auto')}
            options={[
              { value: 'auto', label: t('Automatic') },
              { value: '5', label: tp(5, '{n} minute', '{n} minutes') },
              { value: '15', label: tp(15, '{n} minute', '{n} minutes') },
              { value: '60', label: tp(1, '{n} hour', '{n} hours') },
              { value: '240', label: tp(4, '{n} hour', '{n} hours') },
              { value: '0', label: t('Never') },
            ]}
            onChange={(v) => void update({ performance: { sleepAfterMinutes: v === 'auto' ? null : Number(v) } })}
          />
        </Field>
      ) : null}
      <Field label={t('When the computer is short of memory')} hint={t('Short of memory: less than a tenth of it free, as the system reports.')}>
        <Select
          value={p.lowMemory}
          options={[
            { value: 'sleep', label: t('Put the oldest background tabs to sleep') },
            { value: 'nothing', label: t('Do nothing') },
          ]}
          onChange={(lowMemory) => void update({ performance: { lowMemory } })}
        />
      </Field>
      <Field label={t('Never put these sites to sleep')} hint={t('Subdomains are included.')} wide>
        <div className="flex flex-wrap gap-1 mb-2" data-testid="sleep-exceptions">
          {p.sleepExceptions.map((host) => (
            <span key={host} className="inline-flex items-center gap-1 px-2 h-7 rounded-md bg-ae-raised text-xs">
              {host}
              <button className="text-muted" aria-label={t('Remove {site}', { site: host })} onClick={() => void update({ performance: { sleepExceptions: p.sleepExceptions.filter((h) => h !== host) } })}>
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addException(site);
          }}
        >
          <input className="ae-input" placeholder="example.com" aria-label={t('Site to keep awake')} value={site} onChange={(e) => setSite(e.target.value)} />
          <button className="ae-btn" type="submit">
            <Plus size={14} /> {t('Add')}
          </button>
        </form>
      </Field>
      <div className="mt-3 text-xs text-muted">
        {t('Never put to sleep by themselves: the tab on screen, tabs playing sound or video, video calls, downloads, pages with text you typed, pages writing an AI answer, tabs with DevTools, and tabs you keep awake.')}
      </div>
      <div className="mt-3" data-testid="memory-tabs">
        {tabs.map((tab) => {
          const m = byTab.get(tab.id);
          const why = protection(tab, visible.has(tab.id), p.sleepExceptions, t);
          return (
            <div key={tab.id} className="flex items-center gap-3 py-2 border-b border-ae-border last:border-0 text-sm" data-testid="memory-tab">
              <div className="flex-1 min-w-0 truncate-1">{tab.title || tab.url}</div>
              <div className="text-xs text-muted w-36 truncate-1">{tab.sleeping ? t('Asleep') : (why ?? t('Awake'))}</div>
              <div className="text-xs text-muted tabular-nums w-20 text-right">{m ? formatBytes(m.memoryKb * 1024, tr) : '—'}</div>
              <div className="text-xs text-muted tabular-nums w-14 text-right">{m ? `${m.cpu.toFixed(1)}%` : '—'}</div>
              <button
                className={`ae-icon-btn ${tab.keepAwake ? 'active' : ''}`}
                aria-pressed={Boolean(tab.keepAwake)}
                aria-label={tab.keepAwake ? t('Let {title} sleep again', { title: tab.title || t('tab') }) : t('Keep {title} awake', { title: tab.title || t('tab') })}
                title={tab.keepAwake ? t('Let it sleep again') : t('Keep awake until closed')}
                onClick={() => void call('perf:keepAwake', tab.id, !tab.keepAwake).catch((e: unknown) => onMessage(errorText(e)))}
              >
                {tab.keepAwake ? <Lock /> : <LockOpen />}
              </button>
              <button
                className="ae-icon-btn"
                disabled={tab.sleeping}
                aria-label={t('Put {title} to sleep', { title: tab.title || t('tab') })}
                title={t('Put to sleep')}
                onClick={() =>
                  void call('perf:sleepTab', tab.id).then(
                    (ok) => onMessage(ok ? null : t('That tab cannot sleep now: it is visible, playing, has DevTools open, or has unsaved changes.')),
                    (e: unknown) => onMessage(errorText(e)),
                  )
                }
              >
                <Moon />
              </button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
