/**
 * Provider adapters for the AI assistant. Each adapter only builds HTTP requests and parses
 * streamed responses, so they can be unit-tested without network access.
 */
import type { AiModelInfo } from '@shared/ai';
import { msg } from '@shared/i18n';
import { networkOfHost } from '@shared/network';
import { isAllowedImageDataUrl, splitDataUrl } from '@shared/ai-images';
import type { AiChatMessage } from '@shared/ipc';
import type { AiParams, AiProviderKind } from '@shared/settings';

export { DEFAULT_BASE_URLS, KEY_REQUIRED } from '@shared/ai';

export interface HttpRequest {
  url: string;
  headers: Record<string, string>;
  body?: string;
  method: 'GET' | 'POST';
}

/**
 * Servers on the internet must use HTTPS. Plain HTTP is accepted on this computer and on
 * private networks (LAN, Tailscale, WireGuard), where the interface says it is not encrypted
 * by Aether. Certificate checks are never skipped.
 */
export function validateBaseUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(msg('Enter a full server address, for example http://127.0.0.1:1234/v1.'));
  }
  if (url.username || url.password) throw new Error(msg('Put the API token in the token field, not in the address.'));
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(msg('Use an http:// or https:// address.'));
  if (url.protocol === 'http:' && networkOfHost(url.hostname) === 'internet') {
    throw new Error(msg('Use an https:// address for servers on the internet (http:// is only allowed on this computer and private networks).'));
  }
  url.hash = '';
  return url.toString().replace(/\/+$/, '');
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, '');
}

/**
 * Where an OpenAI-style server keeps its API. LM Studio, Ollama, vLLM, llama.cpp and OpenAI all
 * serve it under /v1, but LM Studio shows its address without it ("http://127.0.0.1:1234"), and
 * at /chat/completions it answers 200 with no reply. So an address with no path gets /v1 added,
 * once; an address that has a path is used as typed. OpenRouter's API is under /api/v1, so its
 * address is left alone.
 */
export function apiBaseUrl(kind: AiProviderKind, baseUrl: string): string {
  const base = trimSlash(baseUrl);
  if (!isOpenAiStyle(kind) || kind === 'openrouter') return base;
  try {
    const url = new URL(base);
    // Magnitude serves its OpenAI-style API under /inference/v1 (port 10100).
    if (url.pathname === '/' || url.pathname === '') return kind === 'magnitude' ? `${base}/inference/v1` : `${base}/v1`;
  } catch {
    // validateBaseUrl reports addresses that are not valid.
  }
  return base;
}

export interface ChatOptions {
  params?: Partial<AiParams>;
  /** Ask OpenAI-style servers for token counts at the end of the stream. */
  includeUsage?: boolean;
}

/** Servers that speak the OpenAI chat API. */
export function isOpenAiStyle(kind: AiProviderKind): boolean {
  return kind !== 'anthropic' && kind !== 'gemini';
}

/** Sampling fields for OpenAI-style servers. Only values the user set are sent. */
function openAiParams(kind: AiProviderKind, p: Partial<AiParams>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.temperature != null) out['temperature'] = p.temperature;
  if (p.topP != null) out['top_p'] = p.topP;
  // OpenAI's own API replaced max_tokens with max_completion_tokens; other servers use max_tokens.
  if (p.maxTokens != null) out[kind === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = p.maxTokens;
  if (p.stop?.length) out['stop'] = p.stop;
  if (p.seed != null) out['seed'] = p.seed;
  // repeat_penalty is a llama.cpp sampler that LM Studio and llama.cpp's server accept.
  if (p.repeatPenalty != null && (kind === 'lmstudio' || kind === 'openai-compatible')) out['repeat_penalty'] = p.repeatPenalty;
  // top_k is a llama.cpp-style sampler: local servers accept it, hosted OpenAI-style APIs do not.
  if (p.topK != null && (kind === 'lmstudio' || kind === 'magnitude' || kind === 'openai-compatible')) out['top_k'] = p.topK;
  if (p.reasoningEffort != null) {
    // OpenRouter takes a reasoning object; OpenAI, Magnitude, LM Studio (gpt-oss) and most
    // compatible servers take reasoning_effort. DeepSeek picks reasoning by model instead.
    if (kind === 'openrouter') out['reasoning'] = { effort: p.reasoningEffort };
    else if (kind !== 'deepseek' && kind !== 'ollama') out['reasoning_effort'] = p.reasoningEffort;
  }
  return out;
}

/** Adds the user's own system prompt after the app's, as one system message. */
export function withSystemPrompt(messages: AiChatMessage[], prompt: string | undefined): AiChatMessage[] {
  const extra = prompt?.trim();
  if (!extra) return messages;
  const index = messages.findIndex((m) => m.role === 'system');
  if (index === -1) return [{ role: 'system', content: extra }, ...messages];
  return messages.map((m, i) => (i === index ? { ...m, content: `${m.content}\n\n${extra}` } : m));
}

/** Rough token estimate (about 3.5 characters per token for mixed text). Used only for trimming. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5) + 4;
}

/**
 * Drops the oldest turns until the conversation fits the context length, keeping every system
 * message and the newest message. Returns how many messages were dropped. With `keepPictures`
 * messages with pictures stay too: the conversation is about them.
 */
export function fitToContext(messages: AiChatMessage[], contextLength: number | null | undefined, reserve: number, keepPictures = false): { messages: AiChatMessage[]; dropped: number } {
  if (!contextLength) return { messages, dropped: 0 };
  const budget = Math.max(256, contextLength - reserve);
  const system = messages.filter((m) => m.role === 'system');
  const pinned = messages.filter((m) => keepPictures && m.role !== 'system' && !!m.images?.length);
  const rest = messages.filter((m) => m.role !== 'system' && !pinned.includes(m));
  let used = [...system, ...pinned].reduce((n, m) => n + estimateTokens(m.content), 0);
  const kept: AiChatMessage[] = [];
  for (let i = rest.length - 1; i >= 0; i--) {
    const cost = estimateTokens(rest[i]!.content);
    if (kept.length > 0 && used + cost > budget) break;
    kept.unshift(rest[i]!);
    used += cost;
  }
  if (!pinned.length) return { messages: [...system, ...kept], dropped: rest.length - kept.length };
  return { messages: messages.filter((m) => m.role === 'system' || pinned.includes(m) || kept.includes(m)), dropped: rest.length - kept.length };
}

export function buildChatRequest(
  kind: AiProviderKind,
  baseUrl: string,
  apiKey: string | null,
  model: string,
  messages: AiChatMessage[],
  options: ChatOptions = {},
): HttpRequest {
  const base = trimSlash(baseUrl);
  const p = options.params ?? {};
  if (!model) throw new Error('Choose a model for this provider first.');
  if (kind === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const chat = messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const pictures = imagesOf(m).map(({ mimeType, data }) => ({ type: 'image', source: { type: 'base64', media_type: mimeType, data } }));
        return { role: m.role, content: pictures.length ? [...pictures, { type: 'text', text: m.content }] : m.content };
      });
    const sampling: Record<string, unknown> = {};
    // Recent Claude models accept temperature or top_p, not both.
    if (p.temperature != null) sampling['temperature'] = Math.min(1, p.temperature);
    else if (p.topP != null) sampling['top_p'] = p.topP;
    if (p.stop?.length) sampling['stop_sequences'] = p.stop;
    return {
      method: 'POST',
      url: `${base}/v1/messages`,
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        ...(apiKey ? { 'x-api-key': apiKey } : {}),
      },
      body: JSON.stringify({ model, max_tokens: p.maxTokens ?? 4096, stream: true, ...sampling, ...(system ? { system } : {}), messages: chat }),
    };
  }
  if (kind === 'gemini') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [...imagesOf(m).map((img) => ({ inlineData: img })), { text: m.content }] }));
    const modelPath = model.startsWith('models/') ? model : `models/${model}`;
    return {
      method: 'POST',
      url: `${base}/v1beta/${modelPath}:streamGenerateContent?alt=sse`,
      headers: { 'content-type': 'application/json', ...(apiKey ? { 'x-goog-api-key': apiKey } : {}) },
      body: JSON.stringify({
        contents,
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        ...(Object.keys(geminiConfig(p)).length ? { generationConfig: geminiConfig(p) } : {}),
      }),
    };
  }
  // OpenAI and every OpenAI-compatible server (OpenRouter, Ollama, LM Studio, vLLM...).
  return {
    method: 'POST',
    url: `${apiBaseUrl(kind, base)}/chat/completions`,
    headers: {
      'content-type': 'application/json',
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      ...(kind === 'openrouter' ? { 'x-title': 'Aether Browser' } : {}),
    },
    body: JSON.stringify({
      model,
      messages: messages.map(openAiMessage),
      stream: p.stream !== false,
      ...(options.includeUsage && p.stream !== false ? { stream_options: { include_usage: true } } : {}),
      ...openAiParams(kind, p),
    }),
  };
}

/** Checked pictures of a message; anything that is not an allowed data: URL is left out. */
function imagesOf(m: AiChatMessage): { mimeType: string; data: string }[] {
  return (m.images ?? []).flatMap((url) => {
    const part = isAllowedImageDataUrl(url) ? splitDataUrl(url) : null;
    return part ? [part] : [];
  });
}

/** OpenAI's message format: plain text, or text and image parts for models that accept images. */
function openAiMessage(m: AiChatMessage): Record<string, unknown> {
  const pictures = imagesOf(m);
  if (!pictures.length) return { role: m.role, content: m.content };
  return {
    role: m.role,
    content: [{ type: 'text', text: m.content }, ...pictures.map(({ mimeType, data }) => ({ type: 'image_url', image_url: { url: `data:${mimeType};base64,${data}` } }))],
  };
}

function geminiConfig(p: Partial<AiParams>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.temperature != null) out['temperature'] = p.temperature;
  if (p.topP != null) out['topP'] = p.topP;
  if (p.maxTokens != null) out['maxOutputTokens'] = p.maxTokens;
  if (p.stop?.length) out['stopSequences'] = p.stop;
  if (p.seed != null) out['seed'] = p.seed;
  return out;
}

/** LM Studio's own REST API, which adds load state, quantization and context sizes. */
export function buildLmStudioModelsRequest(baseUrl: string, apiKey: string | null): HttpRequest {
  const origin = new URL(baseUrl).origin;
  return { method: 'GET', url: `${origin}/api/v0/models`, headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {} };
}

export function parseLmStudioModels(json: unknown): AiModelInfo[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
  const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 200) : undefined);
  return data
    .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && typeof (m as { id?: unknown }).id === 'string')
    .map((m) => {
      const info: AiModelInfo = { id: String(m['id']).slice(0, 200) };
      const state = m['state'];
      if (state === 'loaded' || state === 'not-loaded') info.loaded = state === 'loaded';
      const optional: [keyof AiModelInfo, unknown][] = [
        ['type', str(m['type'])],
        ['publisher', str(m['publisher'])],
        ['arch', str(m['arch'])],
        ['quantization', str(m['quantization'])],
        ['maxContext', num(m['max_context_length'])],
        ['loadedContext', num(m['loaded_context_length'])],
      ];
      for (const [key, value] of optional) if (value !== undefined) (info as unknown as Record<string, unknown>)[key] = value;
      // LM Studio lists models that read pictures as "vlm" and text-only ones as "llm".
      if (info.type === 'vlm') info.vision = true;
      else if (info.type === 'llm') info.vision = false;
      return info;
    });
}

/**
 * Extra fields that some OpenAI-style model lists carry for each model: Magnitude and OpenRouter
 * give a name, the context length, input kinds (images) and, Magnitude, reasoning efforts.
 * Nothing is guessed: a field the server does not send stays unset.
 */
export function parseModelDetails(json: unknown): AiModelInfo[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 40) : undefined);
  const out: AiModelInfo[] = [];
  for (const m of data) {
    if (!m || typeof m !== 'object' || typeof (m as { id?: unknown }).id !== 'string') continue;
    const r = m as Record<string, unknown>;
    const info: AiModelInfo = { id: String(r['id']).slice(0, 200) };
    if (typeof r['name'] === 'string' && r['name'] && r['name'] !== r['id']) info.name = r['name'].slice(0, 200);
    const context = num(r['context_length']) ?? num((r['top_provider'] as { context_length?: unknown } | undefined)?.context_length);
    if (context) info.maxContext = context;
    const inputs = strings((r['architecture'] as { input_modalities?: unknown } | undefined)?.input_modalities);
    if (inputs) info.vision = inputs.includes('image');
    const efforts = strings((r['reasoning'] as { supported_efforts?: unknown } | undefined)?.supported_efforts);
    if (efforts?.length) info.reasoningEfforts = efforts;
    const params = strings(r['supported_parameters']);
    if (params?.length) info.supportedParameters = params;
    if (Object.keys(info).length > 1) out.push(info);
  }
  return out;
}

/** Merges the OpenAI model list with LM Studio's details. Embedding models cannot chat. */
export function mergeModelInfo(ids: string[], details: AiModelInfo[]): AiModelInfo[] {
  const byId = new Map(details.map((d) => [d.id, d]));
  const all = ids.length ? ids.map((id) => byId.get(id) ?? { id }) : details;
  return all
    .filter((m) => m.type !== 'embeddings' && !/(?:^|[-_/])embed(?:ding)?s?(?:[-_.]|$)/i.test(m.id))
    .sort((a, b) => Number(b.loaded === true) - Number(a.loaded === true) || a.id.localeCompare(b.id));
}

export function buildModelsRequest(kind: AiProviderKind, baseUrl: string, apiKey: string | null): HttpRequest {
  const base = trimSlash(baseUrl);
  if (kind === 'anthropic') {
    return {
      method: 'GET',
      url: `${base}/v1/models?limit=100`,
      headers: { 'anthropic-version': '2023-06-01', ...(apiKey ? { 'x-api-key': apiKey } : {}) },
    };
  }
  if (kind === 'gemini') {
    return { method: 'GET', url: `${base}/v1beta/models?pageSize=200`, headers: apiKey ? { 'x-goog-api-key': apiKey } : {} };
  }
  return { method: 'GET', url: `${apiBaseUrl(kind, base)}/models`, headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {} };
}

/**
 * Whether an answer is a model list at all. Some servers answer 200 at an address that is not
 * their API (LM Studio does, with an error message), and that must not count as "connected".
 */
export function isModelList(kind: AiProviderKind, json: unknown): boolean {
  if (!json || typeof json !== 'object') return false;
  const data = json as { data?: unknown; models?: unknown };
  if (kind === 'gemini') return Array.isArray(data.models);
  if (kind === 'ollama' && Array.isArray(data.models)) return true;
  return Array.isArray(data.data);
}

export function parseModels(kind: AiProviderKind, json: unknown): string[] {
  const data = json as {
    data?: { id?: string }[];
    models?: { name?: string; supportedGenerationMethods?: string[] }[];
  };
  if (kind === 'gemini') {
    return (data.models ?? [])
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean);
  }
  if (kind === 'ollama' && !data.data && data.models) {
    // Ollama's native /api/tags answer, in case the user points the base URL at it.
    return data.models.map((m) => m.name ?? '').filter(Boolean).sort();
  }
  return (data.data ?? []).map((m) => m.id ?? '').filter(Boolean).sort();
}

export interface StreamPart {
  text?: string;
  /** Reasoning ("thinking") text that some models stream separately from the answer. */
  reasoning?: string;
  done?: boolean;
  error?: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  finishReason?: string;
  /** The server's error code, when it sent one (Magnitude: memory_shortage, device_lost...). */
  errorCode?: string;
  /** Speeds the server measured itself (llama.cpp-style "timings": Magnitude, llama.cpp server). */
  timings?: ServerTimings;
}

export interface ServerTimings {
  /** Prompt (input) processing speed, tokens per second. */
  promptPerSecond?: number;
  /** Generation speed, tokens per second. */
  predictedPerSecond?: number;
  promptTokens?: number;
  predictedTokens?: number;
  /** Input tokens served from the server's cache. */
  cachedTokens?: number;
  ttftMs?: number;
}

/** Reads a llama.cpp-style "timings" object; only finite, non-negative numbers are kept. */
export function parseTimings(value: unknown): ServerTimings | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const t = value as Record<string, unknown>;
  const out: ServerTimings = {};
  const set = (key: keyof ServerTimings, v: unknown) => {
    const n = count(v);
    if (n !== undefined) out[key] = Math.round(n * 10) / 10;
  };
  set('promptPerSecond', t['prompt_per_second']);
  set('predictedPerSecond', t['predicted_per_second']);
  set('promptTokens', t['prompt_n']);
  set('predictedTokens', t['predicted_n']);
  set('cachedTokens', t['cache_n']);
  set('ttftMs', t['time_to_first_token_ms']);
  return Object.keys(out).length ? out : undefined;
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

/** Extracts the text delta and any usage figures from one server-sent event's data payload. */
export function parseStreamData(kind: AiProviderKind, data: string): StreamPart {
  if (data === '[DONE]') return { done: true };
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(data) as Record<string, unknown>;
  } catch {
    return {};
  }
  if (json['error']) {
    const err = json['error'] as { message?: string; code?: unknown } | string;
    if (typeof err === 'string') return { error: err };
    return { error: err.message ?? msg('Provider error'), ...(typeof err.code === 'string' ? { errorCode: err.code.slice(0, 60) } : {}) };
  }
  if (kind === 'anthropic') {
    const type = json['type'];
    if (type === 'content_block_delta') {
      const delta = json['delta'] as { type?: string; text?: string; thinking?: string };
      if (delta?.type === 'text_delta') return { text: delta.text ?? '' };
      if (delta?.type === 'thinking_delta') return { reasoning: delta.thinking ?? '' };
      return {};
    }
    if (type === 'message_start') {
      const usage = (json['message'] as { usage?: { input_tokens?: number } })?.usage;
      return usage ? { usage: { promptTokens: count(usage.input_tokens) } } : {};
    }
    if (type === 'message_delta') {
      const usage = json['usage'] as { output_tokens?: number } | undefined;
      const stop = (json['delta'] as { stop_reason?: string })?.stop_reason;
      return { ...(usage ? { usage: { completionTokens: count(usage.output_tokens) } } : {}), ...(stop ? { finishReason: stop } : {}) };
    }
    if (type === 'message_stop') return { done: true };
    return {};
  }
  if (kind === 'gemini') {
    const candidates = json['candidates'] as { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[] | undefined;
    const parts = candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    const reasoning = parts.filter((p) => p.thought).map((p) => p.text ?? '').join('');
    const meta = json['usageMetadata'] as { promptTokenCount?: number; candidatesTokenCount?: number } | undefined;
    const finish = candidates?.[0]?.finishReason;
    return {
      ...(text ? { text } : {}),
      ...(reasoning ? { reasoning } : {}),
      ...(meta ? { usage: { promptTokens: count(meta.promptTokenCount), completionTokens: count(meta.candidatesTokenCount) } } : {}),
      ...(finish && finish !== 'FINISH_REASON_UNSPECIFIED' ? { finishReason: finish.toLowerCase() } : {}),
    };
  }
  const choices = json['choices'] as { delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null }; finish_reason?: string | null }[] | undefined;
  const choice = choices?.[0];
  const usage = json['usage'] as { prompt_tokens?: number; completion_tokens?: number } | null | undefined;
  const part: StreamPart = {};
  if (choice?.delta?.content) part.text = choice.delta.content;
  const reasoning = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning;
  if (reasoning) part.reasoning = reasoning;
  if (choice?.finish_reason) part.finishReason = choice.finish_reason;
  if (usage) part.usage = { promptTokens: count(usage.prompt_tokens), completionTokens: count(usage.completion_tokens) };
  const timings = parseTimings(json['timings']);
  if (timings) part.timings = timings;
  return part;
}

/** Incremental SSE parser: feed it chunks, get complete "data:" payloads back. */
export class SseParser {
  private buffer = '';

  push(chunk: string): string[] {
    this.buffer += chunk.replace(/\r\n/g, '\n');
    const events: string[] = [];
    let index: number;
    while ((index = this.buffer.indexOf('\n\n')) !== -1) {
      const raw = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 2);
      const data = raw
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) events.push(data);
    }
    return events;
  }
}

/** A whole (not streamed) OpenAI-style answer: choices[0].message, usage and timings. */
export function parseCompletion(body: string): StreamPart | null {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
  const choice = (json['choices'] as { message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }[] | undefined)?.[0];
  if (!choice?.message) return null;
  const text = typeof choice.message.content === 'string' ? choice.message.content : '';
  const reasoning = choice.message.reasoning_content ?? choice.message.reasoning;
  const usage = json['usage'] as { prompt_tokens?: number; completion_tokens?: number } | undefined;
  const timings = parseTimings(json['timings']);
  return {
    text,
    ...(typeof reasoning === 'string' && reasoning ? { reasoning } : {}),
    ...(usage ? { usage: { promptTokens: count(usage.prompt_tokens), completionTokens: count(usage.completion_tokens) } } : {}),
    ...(typeof choice.finish_reason === 'string' ? { finishReason: choice.finish_reason } : {}),
    ...(timings ? { timings } : {}),
  };
}
