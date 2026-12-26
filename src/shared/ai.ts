/**
 * Provider metadata shared by the AI settings screens and the main-process adapters.
 */
import { msg, translator, type Locale, type Translator } from './i18n';
import { networkOfUrl } from './network';
import { aiParamsSchema, aiTimeoutsSchema, type AiProviderConfig, type AiProviderKind } from './settings';
import { formatNumber } from './i18n/format';

export const AI_PROVIDER_KINDS: { kind: AiProviderKind; name: string; hint: string }[] = [
  { kind: 'openrouter', name: 'OpenRouter', hint: msg('One key for many hosted models.') },
  { kind: 'openai', name: 'OpenAI', hint: msg('Requires an OpenAI API key.') },
  { kind: 'anthropic', name: 'Anthropic', hint: msg('Requires an Anthropic API key.') },
  { kind: 'gemini', name: 'Google Gemini', hint: msg('Requires a Gemini API key.') },
  { kind: 'deepseek', name: 'DeepSeek', hint: msg('Requires a DeepSeek API key.') },
  { kind: 'magnitude', name: 'Magnitude', hint: msg('Local engine from magnitude.dev. Nothing leaves your computer.') },
  { kind: 'lmstudio', name: 'LM Studio', hint: msg('Local server started from LM Studio.') },
  { kind: 'ollama', name: 'Ollama', hint: msg('Local models. Nothing leaves your computer.') },
  { kind: 'openai-compatible', name: msg('OpenAI-compatible'), hint: msg('Any server that speaks the OpenAI chat API.') },
];

export const DEFAULT_BASE_URLS: Record<AiProviderKind, string> = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com',
  deepseek: 'https://api.deepseek.com/v1',
  // Magnitude's OpenAI-compatible API (magnitude.dev, docs/api/overview).
  magnitude: 'http://127.0.0.1:10100/inference/v1',
  // 127.0.0.1 rather than localhost: localhost may resolve to ::1 first, and LM Studio and
  // Ollama listen on IPv4 by default, which then looks like "server not running".
  ollama: 'http://127.0.0.1:11434/v1',
  lmstudio: 'http://127.0.0.1:1234/v1',
  'openai-compatible': 'http://localhost:8000/v1',
};

export const KEY_REQUIRED: Record<AiProviderKind, boolean> = {
  openai: true,
  openrouter: true,
  anthropic: true,
  gemini: true,
  deepseek: true,
  magnitude: false,
  ollama: false,
  lmstudio: false,
  'openai-compatible': false,
};

/** Servers on this computer: page content sent to them does not leave the device. */
export function isLocalBaseUrl(raw: string): boolean {
  return networkOfUrl(raw) === 'this-device';
}

/** Local servers that accept an optional token (LM Studio's "Require authentication", etc.). */
export const KEY_OPTIONAL: Record<AiProviderKind, boolean> = {
  openai: false,
  openrouter: false,
  anthropic: false,
  gemini: false,
  deepseek: false,
  magnitude: true,
  ollama: true,
  lmstudio: true,
  'openai-compatible': true,
};

export type AiConnectionState = 'unknown' | 'checking' | 'online' | 'no-models' | 'offline' | 'unauthorized' | 'error';

/** Why a request or a connection check failed, so the interface can offer the right next step. */
export type AiErrorCode =
  | 'unreachable'
  | 'not-found-host'
  | 'timeout'
  | 'tls'
  | 'unauthorized'
  | 'model-not-found'
  | 'no-model'
  | 'no-model-loaded'
  | 'out-of-memory'
  | 'context-overflow'
  | 'no-vision'
  | 'bad-address'
  /** The connection changed after the user allowed its server; nothing was sent. */
  | 'server-changed'
  | 'empty-response'
  | 'rate-limited'
  | 'server'
  | 'unknown';

/** A model as the server reports it. Fields other than id are only set when the server says so. */
export interface AiModelInfo {
  id: string;
  /** LM Studio: whether the model is in memory now. */
  loaded?: boolean;
  /** LM Studio: llm, vlm or embeddings. */
  type?: string;
  publisher?: string;
  arch?: string;
  quantization?: string;
  /** Largest context the model supports, in tokens. */
  maxContext?: number;
  /** Context the model was loaded with, in tokens. */
  loadedContext?: number;
  /** A readable name, when the server gives one besides the id (Magnitude, OpenRouter). */
  name?: string;
  /** The server says the model accepts images. Unknown when not set. */
  vision?: boolean;
  /** Reasoning efforts the model accepts, as the server lists them (Magnitude). */
  reasoningEfforts?: string[];
  /** Request parameters the server says the model accepts (Magnitude, OpenRouter). */
  supportedParameters?: string[];
}

export interface AiConnectionStatus {
  providerId: string;
  state: AiConnectionState;
  baseUrl: string;
  checkedAt: number;
  /** When this server last answered with models, also from earlier sessions. */
  lastOnlineAt?: number;
  latencyMs?: number;
  models: AiModelInfo[];
  code?: AiErrorCode;
  message?: string;
  /** True when the server also answered LM Studio's own REST API (load state, quantization). */
  lmStudioDetails?: boolean;
}

export interface AiRequestStats {
  requestId: string;
  providerId: string;
  model: string;
  startedAt: number;
  /** Time to the first token, when one arrived. */
  ttftMs?: number;
  totalMs: number;
  /** Token counts are shown only when the server reported them. */
  promptTokens?: number;
  completionTokens?: number;
  tokensPerSecond?: number;
  finishReason?: string;
  /** Prompt (input) processing speed as the server measured it. Only some servers report it. */
  promptTokensPerSecond?: number;
  /** Generation speed as the server measured it (tokensPerSecond is Aether's own measurement). */
  serverTokensPerSecond?: number;
  /** Input tokens the server took from its cache. */
  cachedTokens?: number;
  outcome: 'done' | 'cancelled' | 'error';
  errorCode?: AiErrorCode;
}

/** What Aether can learn about the computer for the AI Performance Center. */
export interface AiSystemInfo {
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  /** The graphics card Chromium reports, if any. Its memory use (VRAM) is not available. */
  gpu: string | null;
  platform: string;
}

export interface AiMetrics {
  active: number;
  queued: number;
  recent: AiRequestStats[];
}

/** A server found on this computer by "Detect local servers". */
export interface AiDetectedServer {
  kind: AiProviderKind;
  name: string;
  baseUrl: string;
  models: string[];
}

/** Loopback addresses probed by "Detect local servers". Nothing on the network is scanned. */
export const LOCAL_SERVER_CANDIDATES: { kind: AiProviderKind; name: string; baseUrl: string }[] = [
  { kind: 'lmstudio', name: 'LM Studio', baseUrl: 'http://127.0.0.1:1234/v1' },
  { kind: 'ollama', name: 'Ollama', baseUrl: 'http://127.0.0.1:11434/v1' },
  { kind: 'magnitude', name: 'Magnitude', baseUrl: 'http://127.0.0.1:10100/inference/v1' },
  { kind: 'openai-compatible', name: 'llama.cpp server', baseUrl: 'http://127.0.0.1:8080/v1' },
];

/** A new provider entry with default parameters and timeouts. */
export function newProviderConfig(id: string, kind: AiProviderKind, fields: Partial<Omit<AiProviderConfig, 'id' | 'kind'>> = {}): AiProviderConfig {
  return {
    id,
    kind,
    name: fields.name ?? AI_PROVIDER_KINDS.find((p) => p.kind === kind)?.name ?? kind,
    baseUrl: fields.baseUrl ?? DEFAULT_BASE_URLS[kind],
    model: fields.model ?? '',
    params: fields.params ?? aiParamsSchema.parse({}),
    timeouts: fields.timeouts ?? aiTimeoutsSchema.parse({}),
  };
}

/**
 * Splits "<think>…</think>" reasoning that some models (Qwen3, DeepSeek R1) put inside the
 * answer text. An unclosed block while streaming counts as reasoning so far.
 */
export function splitThinking(text: string): { reasoning: string; answer: string } {
  const reasoning: string[] = [];
  let answer = '';
  let rest = text;
  for (;;) {
    const open = rest.indexOf('<think>');
    if (open === -1) {
      answer += rest;
      break;
    }
    answer += rest.slice(0, open);
    const close = rest.indexOf('</think>', open + 7);
    if (close === -1) {
      reasoning.push(rest.slice(open + 7));
      break;
    }
    reasoning.push(rest.slice(open + 7, close));
    rest = rest.slice(close + 8);
  }
  return { reasoning: reasoning.join('\n').trim(), answer: answer.replace(/^\s+/, '') };
}

const ENGLISH = translator('en');

/** One decimal place: "4.2" in English (as before localization), "4,2" in Russian and Uzbek. */
export function decimal(value: number, locale: Locale): string {
  return locale === 'en' ? value.toFixed(1) : formatNumber(value, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/**
 * One line of measured figures. Fields the server did not report are left out, never guessed.
 * Pass the interface translator to get it in the user's language; English otherwise.
 */
export function formatStats(stats: AiRequestStats, tr: Translator = ENGLISH): string {
  const { t, tp } = tr;
  const sec = (ms: number) => decimal(ms / 1000, tr.locale);
  const parts: string[] = [];
  if (stats.ttftMs !== undefined) parts.push(t('first token {seconds} s', { seconds: sec(stats.ttftMs) }));
  parts.push(t('total {seconds} s', { seconds: sec(stats.totalMs) }));
  const speed = (n: number) => (tr.locale === 'en' ? n : formatNumber(n, tr.locale));
  // The server's own figures, when it sends them, separate reading the prompt from writing.
  if (stats.promptTokensPerSecond !== undefined) parts.push(t('prompt {speed} tok/s', { speed: speed(stats.promptTokensPerSecond) }));
  if (stats.serverTokensPerSecond !== undefined) parts.push(t('generation {speed} tok/s', { speed: speed(stats.serverTokensPerSecond) }));
  else if (stats.tokensPerSecond !== undefined) parts.push(t('{speed} tok/s', { speed: speed(stats.tokensPerSecond) }));
  if (stats.completionTokens !== undefined) parts.push(tp(stats.completionTokens, '{n} tokens', '{n} tokens'));
  if (stats.finishReason === 'length' || stats.finishReason === 'max_tokens' || stats.finishReason === 'MAX_TOKENS') parts.push(t('cut off at the token limit'));
  return parts.join(' · ');
}

export function modelLabel(m: AiModelInfo, tr: Pick<Translator, 't'> = ENGLISH): string {
  const { t } = tr;
  const extra = [m.quantization, m.vision ? t('images') : undefined, m.loaded === true ? t('loaded') : m.loaded === false ? t('not loaded') : undefined].filter(Boolean);
  const label = m.name ? `${m.name} · ${m.id}` : m.id;
  return extra.length ? `${label} (${extra.join(', ')})` : label;
}

/** Starting points for a new connection. The address of a remote one is the user's to fill in. */
export interface AiConnectionTemplate {
  id: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  /** Shown in an empty address field. */
  placeholder?: string;
  hint: string;
}

export const AI_CONNECTION_TEMPLATES: readonly AiConnectionTemplate[] = [
  { id: 'home-local', name: msg('Home PC (this computer)'), kind: 'lmstudio', baseUrl: 'http://127.0.0.1:1234/v1', hint: msg('LM Studio running on this computer. Nothing leaves it.') },
  {
    id: 'home-remote',
    name: msg('Home PC (remote)'),
    kind: 'lmstudio',
    baseUrl: '',
    placeholder: 'https://home-pc.your-tailnet.ts.net/v1',
    hint: msg('LM Studio on your home computer, reached over a private network such as Tailscale. See the remote access guide.'),
  },
  { id: 'lmstudio', name: 'LM Studio', kind: 'lmstudio', baseUrl: DEFAULT_BASE_URLS.lmstudio, hint: msg('LM Studio’s local server.') },
  { id: 'magnitude', name: 'Magnitude', kind: 'magnitude', baseUrl: DEFAULT_BASE_URLS.magnitude, hint: msg('Magnitude on this computer (the app or "magnitude serve").') },
  { id: 'ollama', name: 'Ollama', kind: 'ollama', baseUrl: DEFAULT_BASE_URLS.ollama, hint: msg('Ollama on this computer.') },
  { id: 'llamacpp', name: 'llama.cpp server', kind: 'openai-compatible', baseUrl: 'http://127.0.0.1:8080/v1', hint: msg('llama-server from llama.cpp, OpenAI-compatible API.') },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openrouter', baseUrl: DEFAULT_BASE_URLS.openrouter, hint: msg('Hosted models, paid by your OpenRouter key.') },
  { id: 'openai', name: 'OpenAI', kind: 'openai', baseUrl: DEFAULT_BASE_URLS.openai, hint: msg('Hosted, paid by your OpenAI key.') },
  { id: 'anthropic', name: 'Anthropic', kind: 'anthropic', baseUrl: DEFAULT_BASE_URLS.anthropic, hint: msg('Hosted, paid by your Anthropic key.') },
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', baseUrl: DEFAULT_BASE_URLS.gemini, hint: msg('Hosted, paid by your Gemini key.') },
  { id: 'deepseek', name: 'DeepSeek', kind: 'deepseek', baseUrl: DEFAULT_BASE_URLS.deepseek, hint: msg('Hosted, paid by your DeepSeek key.') },
  { id: 'custom', name: msg('Custom'), kind: 'openai-compatible', baseUrl: '', placeholder: 'http://192.168.1.20:8000/v1', hint: msg('Any server with an OpenAI-compatible chat API.') },
];

/** Hosted services billed by the user's key. Aether never switches to one by itself. */
export function isPaidService(provider: Pick<AiProviderConfig, 'kind'>): boolean {
  return provider.kind === 'openai' || provider.kind === 'anthropic' || provider.kind === 'gemini' || provider.kind === 'openrouter' || provider.kind === 'deepseek';
}

/** Reasoning efforts in order. Which of them a model accepts is the server's to say. */
export const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/**
 * The efforts the server lists for this model (Magnitude's /models gives
 * reasoning.supported_efforts), in the usual order. null when the server lists none, so
 * nothing is offered that was not confirmed.
 */
export function listedEfforts(model: AiModelInfo | undefined): ReasoningEffort[] | null {
  const listed = model?.reasoningEfforts;
  if (!listed?.length) return null;
  const known = REASONING_EFFORTS.filter((e) => listed.includes(e));
  return known.length ? known : null;
}

/**
 * The effort to send: unchanged when the server lists nothing for the model (the connection's
 * own setting, as before), dropped when the server lists efforts and this one is not among them.
 */
export function effortToSend<E extends string>(effort: E | null | undefined, model: AiModelInfo | undefined): E | null {
  if (!effort) return null;
  const listed = model?.reasoningEfforts;
  if (!listed?.length) return effort;
  return listed.includes(effort) ? effort : null;
}
