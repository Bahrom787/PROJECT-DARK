/** Settings → AI assistant: model parameters for one connection, and the assistant's modes. */
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BUILT_IN_MODES, allModes } from '@shared/ai-modes';
import { aiParamsSchema, type AiCustomMode, type AiModeSettings, type AiParams, type AiProviderConfig, type AiProviderKind, type Settings } from '@shared/settings';
import { useT } from '@common/i18n';
import { msg } from '@shared/i18n';
import { useCore } from '@common/store';
import { Field, Section, Select, Toggle } from '@common/ui';

/**
 * A starting point for a ~30B model on one consumer GPU: a moderate context leaves memory for
 * the weights, and a low temperature keeps code steady. It is a suggestion, not a measurement.
 */
export const SUGGESTED_LOCAL_30B: Partial<AiParams> = { contextLength: 8192, temperature: 0.3, maxTokens: 2048 };

type NumberField = 'temperature' | 'maxTokens' | 'topP' | 'topK' | 'contextLength' | 'seed' | 'repeatPenalty';

/** Servers that accept top_k (see providers.ts openAiParams). */
const TOP_K_KINDS: readonly AiProviderKind[] = ['lmstudio', 'magnitude', 'openai-compatible'];

const NUMBER_FIELDS: { field: NumberField; label: string; hint: string; step: number; integer?: boolean; lmOnly?: boolean; topK?: boolean }[] = [
  { field: 'temperature', label: msg('Temperature'), hint: msg('0 to 2. Lower is steadier; empty uses the server’s default.'), step: 0.05 },
  { field: 'maxTokens', label: msg('Max tokens in an answer'), hint: msg('Empty lets the server decide.'), step: 1, integer: true },
  { field: 'topP', label: msg('Top P'), hint: msg('0 to 1. Empty uses the server’s default.'), step: 0.05 },
  { field: 'topK', label: msg('Top K'), hint: msg('1 to 1000. Sent only to Magnitude, LM Studio and OpenAI-compatible servers.'), step: 1, integer: true, topK: true },
  {
    field: 'contextLength',
    label: msg('Context to fit into (tokens)'),
    hint: msg(
      'Aether leaves out the oldest messages to stay within it. It does not change the model: set the context length in LM Studio when loading the model. Empty uses the length LM Studio reports.',
    ),
    step: 256,
    integer: true,
  },
  { field: 'seed', label: msg('Seed'), hint: msg('The same seed and prompt can repeat an answer, if the server supports it.'), step: 1, integer: true },
  { field: 'repeatPenalty', label: msg('Repeat penalty'), hint: msg('Sent only to LM Studio and OpenAI-compatible servers.'), step: 0.05, lmOnly: true },
];

export function ModelParameters({ provider, onChange }: { provider: AiProviderConfig; onChange: (params: AiParams) => void }) {
  const { t } = useT();
  const p = provider.params;
  const [error, setError] = useState<string | null>(null);
  const apply = (patch: Partial<AiParams>) => {
    const parsed = aiParamsSchema.safeParse({ ...p, ...patch });
    if (!parsed.success) {
      // Zod's own message is developer text; it is shown as is.
      setError(parsed.error.issues[0]?.message ?? t('Value out of range'));
      return false;
    }
    setError(null);
    onChange(parsed.data);
    return true;
  };
  const supportsRepeat = provider.kind === 'lmstudio' || provider.kind === 'openai-compatible';
  const supportsTopK = TOP_K_KINDS.includes(provider.kind);
  const openAiStyle = provider.kind !== 'anthropic' && provider.kind !== 'gemini';
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted">{t('Model parameters')}</summary>
      <div className="flex flex-col gap-2 pt-2" key={JSON.stringify(p)}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {NUMBER_FIELDS.filter((f) => (!f.lmOnly || supportsRepeat) && (!f.topK || supportsTopK)).map((f) => (
            <label key={f.field} className="flex flex-col gap-1" title={t(f.hint)}>
              <span className="text-muted">{t(f.label)}</span>
              <input
                className="ae-input !h-8"
                type="number"
                step={f.step}
                defaultValue={p[f.field] ?? ''}
                placeholder={t('Default')}
                aria-label={t(f.label)}
                onBlur={(e) => {
                  const raw = e.target.value.trim();
                  const value = raw === '' ? null : f.integer ? Math.round(Number(raw)) : Number(raw);
                  if (value !== null && !Number.isFinite(value)) return;
                  if (value === p[f.field]) return;
                  if (!apply({ [f.field]: value } as Partial<AiParams>)) e.target.value = String(p[f.field] ?? '');
                }}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1" title={t('Up to 4 sequences, separated by commas. The answer stops when one appears.')}>
            <span className="text-muted">{t('Stop sequences')}</span>
            <input
              className="ae-input !h-8"
              defaultValue={p.stop.join(', ')}
              placeholder={t('None')}
              aria-label={t('Stop sequences')}
              onBlur={(e) => {
                const stop = e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (stop.join('|') !== p.stop.join('|') && !apply({ stop })) e.target.value = p.stop.join(', ');
              }}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          <label className="flex flex-col gap-1" title={t('For reasoning models that accept it. Not sent to DeepSeek, Ollama, Anthropic or Gemini.')}>
            <span className="text-muted">{t('Reasoning effort')}</span>
            <select
              className="ae-input !h-8"
              value={p.reasoningEffort ?? ''}
              aria-label={t('Reasoning effort')}
              onChange={(e) => apply({ reasoningEffort: (e.target.value || null) as AiParams['reasoningEffort'] })}
            >
              <option value="">{t('Default')}</option>
              <option value="low">{t('Low')}</option>
              <option value="medium">{t('Medium')}</option>
              <option value="high">{t('High')}</option>
            </select>
          </label>
          {openAiStyle ? (
            <label className="flex items-center gap-2 mt-5" title={t('Off asks for the whole answer at once. Speed figures then cover the whole answer.')}>
              <input type="checkbox" checked={p.stream !== false} onChange={(e) => apply({ stream: e.target.checked ? null : false })} />
              <span>{t('Stream the answer as it is written')}</span>
            </label>
          ) : null}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-muted">{t('System prompt for this connection (added to every request, after the mode’s instructions)')}</span>
          <textarea
            className="ae-input !h-auto min-h-[60px] py-1.5"
            defaultValue={p.systemPrompt}
            aria-label={t('System prompt')}
            maxLength={20000}
            onBlur={(e) => e.target.value !== p.systemPrompt && apply({ systemPrompt: e.target.value })}
          />
        </label>
        <p className="text-muted">
          {t('GPU offload, Flash Attention, quantization and the number of loaded models are set in the engine itself (LM Studio, Magnitude); the chat API cannot change them, so they are not offered here.')}
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <button className="ae-btn subtle !h-7" onClick={() => apply(SUGGESTED_LOCAL_30B)} title={t('Context 8,192 tokens, temperature 0.3, answers up to 2,048 tokens')}>
            {t('Use suggested values for a local 30B model')}
          </button>
          <button className="ae-btn subtle !h-7" onClick={() => apply(aiParamsSchema.parse({}))}>
            {t('Reset to server defaults')}
          </button>
          <span className="text-muted">{t('The suggestion is a starting point, not a measured optimum. Lower the context if the model runs out of memory.')}</span>
        </div>
        {error ? <div className="text-[var(--ae-danger)]">{error}</div> : null}
      </div>
    </details>
  );
}

function ModeEditor({ mode, onChange, onRemove }: { mode: AiCustomMode; onChange: (m: AiCustomMode) => void; onRemove: () => void }) {
  const { t } = useT();
  return (
    <div className="py-2 border-b border-ae-border last:border-0 flex flex-col gap-1.5 text-xs">
      <div className="flex gap-2 items-center">
        <input className="ae-input !w-56 !h-8" defaultValue={mode.name} maxLength={60} aria-label={t('Mode name')} onBlur={(e) => e.target.value.trim() && onChange({ ...mode, name: e.target.value.trim() })} />
        <label className="flex items-center gap-1.5 text-muted">
          {t('Temperature')}
          <input
            className="ae-input !w-20 !h-8"
            type="number"
            step={0.05}
            min={0}
            max={2}
            placeholder={t('Default')}
            defaultValue={mode.temperature ?? ''}
            aria-label={t('Mode temperature')}
            onBlur={(e) => {
              const v = e.target.value.trim() === '' ? null : Number(e.target.value);
              if (v === null || (Number.isFinite(v) && v >= 0 && v <= 2)) onChange({ ...mode, temperature: v });
              else e.target.value = String(mode.temperature ?? '');
            }}
          />
        </label>
        <button className="ae-icon-btn ml-auto" aria-label={t('Remove {name}', { name: mode.name })} onClick={onRemove}>
          <Trash2 size={15} />
        </button>
      </div>
      <textarea
        className="ae-input !h-auto min-h-[56px] py-1.5"
        defaultValue={mode.systemPrompt}
        maxLength={8000}
        placeholder={t('Instructions for this mode, for example: Answer as a strict code reviewer.')}
        aria-label={t('Mode instructions')}
        onBlur={(e) => onChange({ ...mode, systemPrompt: e.target.value })}
      />
    </div>
  );
}

/** The AI settings as they are now (with changes still on their way), not as last rendered. */
const freshAi = () => (useCore.getState().settings as Settings).ai;

export function AiModesSettings() {
  const settings = useCore((s) => s.settings);
  const replace = useCore((s) => s.replaceSection);
  const { t } = useT();
  if (!settings) return null;
  const ai = settings.ai;
  const modeName = (m: { name: string; custom?: boolean }) => (m.custom ? m.name : t(m.name));
  const setModes = (customModes: AiCustomMode[]) => void replace('ai', { ...freshAi(), customModes });
  const preset = (id: string) => {
    const base = BUILT_IN_MODES.find((m) => m.id === id);
    if (!base) return;
    setModes([...ai.customModes, { id: `custom-${Date.now().toString(36)}`, name: t('{name} (my version)', { name: t(base.name) }).slice(0, 60), systemPrompt: base.systemPrompt, temperature: base.temperature }]);
  };
  return (
    <Section
      title={t('Modes and privacy')}
      description={t('A mode adds instructions (and sometimes a temperature) to your requests. No mode gives the model web access, files or control of the browser.')}
      actions={
        <div className="flex gap-2">
          <select className="ae-input !w-52" value="" aria-label={t('New mode from a preset')} onChange={(e) => e.target.value && preset(e.target.value)} disabled={ai.customModes.length >= 30}>
            <option value="">{t('New mode from a preset…')}</option>
            {BUILT_IN_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {t(m.name)}
              </option>
            ))}
          </select>
          <button
            className="ae-btn subtle"
            disabled={ai.customModes.length >= 30}
            onClick={() => setModes([...ai.customModes, { id: `custom-${Date.now().toString(36)}`, name: t('My mode'), systemPrompt: '', temperature: null }])}
          >
            <Plus size={14} /> {t('New mode')}
          </button>
        </div>
      }
    >
      <Field label={t('Mode for new chats')}>
        <Select value={ai.defaultMode} options={allModes(ai.customModes).map((m) => ({ value: m.id, label: modeName(m) }))} onChange={(v) => void replace('ai', { ...freshAi(), defaultMode: v })} />
      </Field>
      <Field
        label={t('Remove sensitive values before sending')}
        hint={t(
          'Card numbers, API keys and tokens, passwords written as “password: …”, IBANs and private keys in page text and attached files are replaced with placeholders. You always see the result before sending.',
        )}
      >
        <Toggle checked={ai.redactSensitive} onChange={(v) => void replace('ai', { ...freshAi(), redactSensitive: v })} />
      </Field>
      {ai.customModes.map((m) => (
        <ModeEditor
          key={m.id}
          mode={m}
          onChange={(next) => setModes(ai.customModes.map((x) => (x.id === m.id ? next : x)))}
          onRemove={() => {
            const rest = ai.customModes.filter((x) => x.id !== m.id);
            void replace('ai', { ...freshAi(), customModes: rest, defaultMode: ai.defaultMode === m.id ? 'general' : ai.defaultMode });
          }}
        />
      ))}
    </Section>
  );
}

const MODE_NUMBERS: { field: 'temperature' | 'topP' | 'topK' | 'maxTokens' | 'contextLength'; label: string; step: number; integer?: boolean }[] = [
  { field: 'temperature', label: msg('Temperature'), step: 0.05 },
  { field: 'topP', label: msg('Top P'), step: 0.05 },
  { field: 'topK', label: msg('Top K'), step: 1, integer: true },
  { field: 'maxTokens', label: msg('Max tokens in an answer'), step: 1, integer: true },
  { field: 'contextLength', label: msg('Context to fit into (tokens)'), step: 256, integer: true },
];

/**
 * Per mode: its own connection, model and sampling values (for example a small fast model for
 * Fast and a reasoning model for Deep thinking). Empty fields use the chat's connection.
 */
export function ModeConnectionsSettings() {
  const settings = useCore((s) => s.settings);
  const replace = useCore((s) => s.replaceSection);
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  if (!settings) return null;
  const ai = settings.ai;
  const modes = allModes(ai.customModes);
  const save = (id: string, next: AiModeSettings | null) => {
    const modeSettings = { ...freshAi().modeSettings };
    if (next) modeSettings[id] = next;
    else delete modeSettings[id];
    void replace('ai', { ...freshAi(), modeSettings });
  };
  return (
    <Section
      title={t('Model for each mode')}
      description={t('Give a mode its own connection, model and values, for example a small model for Fast and a reasoning model for Deep thinking. Empty fields use the chat’s connection. Nothing switches to a paid service unless you choose it here.')}
    >
      {error ? <div className="text-xs text-[var(--ae-danger)] mb-1">{error}</div> : null}
      {modes.map((mode) => {
        const current = ai.modeSettings[mode.id];
        const value: AiModeSettings = current ?? { providerId: null, model: '', params: {} };
        const set = (patch: Partial<AiModeSettings>) => {
          const next = { ...value, ...patch };
          const empty = !next.providerId && !next.model && Object.values(next.params).every((v) => v === null || v === undefined);
          save(mode.id, empty ? null : next);
        };
        const setParam = (field: keyof AiParams, raw: string, integer?: boolean) => {
          const v = raw.trim() === '' ? null : integer ? Math.round(Number(raw)) : Number(raw);
          if (v !== null && !Number.isFinite(v)) return false;
          const params = { ...value.params, [field]: v };
          const parsed = aiParamsSchema.partial().safeParse(params);
          if (!parsed.success) {
            setError(t('{mode}: {field} is out of range.', { mode: mode.custom ? mode.name : t(mode.name), field: t(MODE_NUMBERS.find((f) => f.field === field)?.label ?? field) }));
            return false;
          }
          setError(null);
          set({ params: parsed.data });
          return true;
        };
        return (
          <details key={mode.id} className="py-2 border-b border-ae-border last:border-0 text-xs" open={!!current}>
            <summary className="cursor-pointer flex items-center gap-2">
              <span className="font-medium">{mode.custom ? mode.name : t(mode.name)}</span>
              <span className="text-muted truncate">
                {current
                  ? [ai.providers.find((p) => p.id === current.providerId)?.name ?? t('Chat’s connection'), current.model || null].filter(Boolean).join(' · ')
                  : t('Uses the chat’s connection')}
              </span>
            </summary>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2" key={JSON.stringify(value)}>
              <label className="flex flex-col gap-1">
                <span className="text-muted">{t('Connection')}</span>
                <select className="ae-input !h-8" value={value.providerId ?? ''} onChange={(e) => set({ providerId: e.target.value || null, model: '' })} aria-label={t('Connection for {mode}', { mode: mode.custom ? mode.name : t(mode.name) })}>
                  <option value="">{t('Chat’s connection')}</option>
                  {ai.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-muted">{t('Model')}</span>
                <input
                  className="ae-input !h-8"
                  defaultValue={value.model}
                  placeholder={t('Connection’s model')}
                  spellCheck={false}
                  aria-label={t('Model for {mode}', { mode: mode.custom ? mode.name : t(mode.name) })}
                  onBlur={(e) => e.target.value.trim() !== value.model && set({ model: e.target.value.trim().slice(0, 200) })}
                />
              </label>
              {MODE_NUMBERS.map((f) => (
                <label key={f.field} className="flex flex-col gap-1">
                  <span className="text-muted">{t(f.label)}</span>
                  <input
                    className="ae-input !h-8"
                    type="number"
                    step={f.step}
                    defaultValue={value.params[f.field] ?? ''}
                    placeholder={f.field === 'temperature' && mode.temperature !== null ? String(mode.temperature) : t('Default')}
                    aria-label={`${t(f.label)} (${mode.custom ? mode.name : t(mode.name)})`}
                    onBlur={(e) => {
                      if ((value.params[f.field] ?? '') === (e.target.value.trim() === '' ? '' : Number(e.target.value))) return;
                      if (!setParam(f.field, e.target.value, f.integer)) e.target.value = String(value.params[f.field] ?? '');
                    }}
                  />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                <span className="text-muted">{t('Reasoning effort')}</span>
                <select className="ae-input !h-8" value={value.params.reasoningEffort ?? ''} onChange={(e) => set({ params: { ...value.params, reasoningEffort: (e.target.value || null) as AiParams['reasoningEffort'] } })}>
                  <option value="">{t('Default')}</option>
                  <option value="low">{t('Low')}</option>
                  <option value="medium">{t('Medium')}</option>
                  <option value="high">{t('High')}</option>
                </select>
              </label>
            </div>
            {current ? (
              <button className="ae-btn subtle !h-7 mt-2" onClick={() => save(mode.id, null)}>
                {t('Use the chat’s connection again')}
              </button>
            ) : null}
          </details>
        );
      })}
    </Section>
  );
}
