/**
 * The part of the AI assistant that talks to servers: connection checks, streaming chat,
 * timeouts, cancelling, one request at a time per provider, and measured figures. It has no
 * Electron imports, so unit tests run it against a real local HTTP server.
 *
 * Nothing here invents data: a status is only "online" after the server answered, and token
 * counts and speeds are only reported when the server sent them.
 */
import type { AiConnectionStatus, AiDetectedServer, AiMetrics, AiModelInfo, AiRequestStats } from '@shared/ai';
import { LOCAL_SERVER_CANDIDATES, effortToSend } from '@shared/ai';
import { translator, type Translator } from '@shared/i18n';
import type { AiChatRequest, AiStreamEvent } from '@shared/ipc';
import { serverAddress } from '@shared/network';
import type { AiProviderConfig } from '@shared/settings';
import { AiError, classifyCode, classifyHttpError, classifyMessage, classifyNetworkError, errorBodyCode, errorBodyText, timeoutError, type ErrorContext, type TimeoutPhase } from './errors';
import {
  buildChatRequest,
  buildLmStudioModelsRequest,
  parseModelDetails,
  parseCompletion,
  buildModelsRequest,
  fitToContext,
  isModelList,
  isOpenAiStyle,
  mergeModelInfo,
  parseLmStudioModels,
  parseModels,
  parseStreamData,
  SseParser,
  validateBaseUrl,
  withSystemPrompt,
  type HttpRequest,
  type ServerTimings,
} from './providers';

export type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal; redirect?: 'error' }) => Promise<Response>;

export interface AiClientDeps {
  fetch: FetchFn;
  provider: (providerId: string) => AiProviderConfig | undefined;
  getKey: (providerId: string) => string | null;
  emit: (event: AiStreamEvent) => void;
  emitStatus: (status: AiConnectionStatus) => void;
  /** Remembered time of the last successful check, kept across restarts. */
  lastOnline?: { get: (providerId: string) => number | undefined; set: (providerId: string, at: number) => void };
  now?: () => number;
  /** The interface language for messages the user reads; English when left out. */
  translator?: () => Translator;
  /** Called with the figures of every finished request (kept as measurement history). */
  onStats?: (stats: AiRequestStats) => void;
}

/** The whole outcome of one request, for callers that do not stream (the benchmark). */
export interface AiCompletion {
  text: string;
  reasoning: string;
  stats?: AiRequestStats;
  error?: { code: string; message: string; neverSent?: boolean };
  cancelled?: boolean;
}

/** Re-check delays while a watched server is unreachable, then once a minute while it is up. */
export const RECHECK_DELAYS_MS = [3_000, 5_000, 10_000, 20_000, 30_000, 60_000];
export const ONLINE_RECHECK_MS = 60_000;
const RECENT_LIMIT = 50;
const MAX_MESSAGES = 200;

interface Queued {
  /** Takes the request out of the queue at once, and with it what it carries (a picture, say). */
  leave: () => void;
}

export class AiClient {
  private readonly now: () => number;
  private readonly statuses = new Map<string, AiConnectionStatus>();
  private readonly controllers = new Map<string, AbortController>();
  /** The tail of each provider's request chain: requests run one after another. */
  private readonly chains = new Map<string, Promise<void>>();
  private readonly waiting = new Map<string, Queued>();
  private active = 0;
  private readonly recent: AiRequestStats[] = [];
  /**
   * Who watches which provider (one entry per page that has the assistant open). Before 2.3 there
   * was one watched provider for the whole browser: a page closing its assistant stopped the
   * checks for every other page, and two pages on different connections kept replacing each other.
   */
  private readonly watchers = new Map<string, string>();
  /** The newest check started for each provider. */
  private readonly checkSeq = new Map<string, number>();
  private readonly watchTimers = new Map<string, { timer: ReturnType<typeof setTimeout> | null; failures: number }>();

  constructor(private readonly deps: AiClientDeps) {
    this.now = deps.now ?? Date.now;
  }

  private tr(): Translator {
    return this.deps.translator?.() ?? translator('en');
  }

  private config(providerId: string): AiProviderConfig {
    const { t } = this.tr();
    const provider = this.deps.provider(providerId);
    if (!provider) throw new AiError('bad-address', t('Provider not found. Add it in Settings → AI assistant.'));
    try {
      return { ...provider, baseUrl: validateBaseUrl(provider.baseUrl) };
    } catch (error) {
      // validateBaseUrl's messages are marked with msg() where they are written.
      throw new AiError('bad-address', error instanceof Error ? t(error.message) : t('The server address is not valid.'));
    }
  }

  private ctx(provider: AiProviderConfig, model?: string): ErrorContext {
    return { kind: provider.kind, name: provider.name, baseUrl: provider.baseUrl, ...(model ? { model } : {}), t: this.tr().t };
  }

  /**
   * Fetch with a deadline for the response headers. The outer signal (cancel, idle limit) keeps
   * working on the response body after the headers arrive.
   */
  private async request(http: HttpRequest, timeoutMs: number, ctx: ErrorContext, outer?: AbortSignal, phase: TimeoutPhase = 'connect', noRedirect = false): Promise<Response> {
    const deadline = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      deadline.abort();
    }, timeoutMs);
    const signal = outer ? AbortSignal.any([outer, deadline.signal]) : deadline.signal;
    try {
      return await this.deps.fetch(http.url, { method: http.method, headers: http.headers, ...(http.body ? { body: http.body } : {}), signal, ...(noRedirect ? { redirect: 'error' as const } : {}) });
    } catch (error) {
      if (timedOut) throw timeoutError(phase, Math.round(timeoutMs / 1000), ctx);
      if (outer?.aborted) throw error;
      throw classifyNetworkError(error, ctx);
    } finally {
      clearTimeout(timer);
    }
  }

  lastStatus(providerId: string): AiConnectionStatus | undefined {
    return this.statuses.get(providerId);
  }

  /** Asks the server which models it has. Never reports "online" without an answer. */
  async check(providerId: string): Promise<AiConnectionStatus> {
    const started = this.now();
    // Checks can overlap (a recheck, the watch timer, a changed address): only the newest one counts.
    const seq = (this.checkSeq.get(providerId) ?? 0) + 1;
    this.checkSeq.set(providerId, seq);
    let provider: AiProviderConfig;
    try {
      provider = this.config(providerId);
    } catch (error) {
      const e = error instanceof AiError ? error : classifyNetworkError(error, { kind: 'openai-compatible', name: 'AI', baseUrl: '', t: this.tr().t });
      return this.setStatus({ providerId, state: 'error', baseUrl: this.deps.provider(providerId)?.baseUrl ?? '', checkedAt: started, models: [], code: e.code, message: e.message }, seq);
    }
    const ctx = this.ctx(provider);
    const { t } = this.tr();
    const key = this.deps.getKey(providerId);
    const timeoutMs = provider.timeouts.connectSec * 1000;
    try {
      const details = provider.kind === 'lmstudio' ? this.lmStudioDetails(provider, key, timeoutMs, ctx) : Promise.resolve(null);
      const response = await this.request(buildModelsRequest(provider.kind, provider.baseUrl, key), timeoutMs, ctx);
      const latencyMs = this.now() - started;
      if (!response.ok) throw classifyHttpError(response.status, await response.text().catch(() => ''), ctx);
      const body = await response.text().catch(() => '');
      let json: unknown = null;
      try {
        json = JSON.parse(body);
      } catch {
        // Not JSON: reported below as an address with no API.
      }
      if (!isModelList(provider.kind, json)) throw this.notAnApi(body, ctx, 'models');
      const ids = parseModels(provider.kind, json);
      const extra = await details;
      // Magnitude and OpenRouter describe each model in the list itself (context, images, reasoning).
      const listed = parseModelDetails(json);
      const models = mergeModelInfo(ids, extra ?? listed);
      return this.setStatus({
        providerId,
        state: models.length ? 'online' : 'no-models',
        baseUrl: provider.baseUrl,
        checkedAt: this.now(),
        latencyMs,
        models,
        ...(extra ? { lmStudioDetails: true } : {}),
        ...(models.length
          ? {}
          : {
              code: 'no-model-loaded' as const,
              message:
                provider.kind === 'lmstudio'
                  ? t('LM Studio is running but lists no models. Load a model in LM Studio (or run "lms load"), or turn on just-in-time model loading.')
                  : t('{name} is running but lists no models.', { name: provider.name }),
            }),
      }, seq);
    } catch (error) {
      const e = error instanceof AiError ? error : classifyNetworkError(error, ctx);
      const state = e.code === 'unauthorized' ? 'unauthorized' : e.code === 'unreachable' || e.code === 'timeout' || e.code === 'not-found-host' ? 'offline' : 'error';
      return this.setStatus({ providerId, state, baseUrl: provider.baseUrl, checkedAt: this.now(), models: [], code: e.code, message: e.message }, seq);
    }
  }

  /**
   * A server answered 200, but not as the API: usually the address is missing /v1 or points
   * somewhere else. The server's own words, if any, are added as they are.
   */
  private notAnApi(body: string, ctx: ErrorContext, what: 'models' | 'chat'): AiError {
    const { t } = this.tr();
    const said = errorBodyText(body);
    const text =
      what === 'models'
        ? t('{name} has no model API at {baseUrl}: the server answered, but not with a model list. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).', { name: ctx.name, baseUrl: ctx.baseUrl })
        : t('{name} has no chat API at {baseUrl}: the server answered, but not with a reply. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).', { name: ctx.name, baseUrl: ctx.baseUrl });
    return new AiError('bad-address', said ? `${text} (${said})` : text);
  }

  /** LM Studio's REST API is optional extra detail; older versions do not have it. */
  private async lmStudioDetails(provider: AiProviderConfig, key: string | null, timeoutMs: number, ctx: ErrorContext): Promise<AiModelInfo[] | null> {
    try {
      const response = await this.request(buildLmStudioModelsRequest(provider.baseUrl, key), timeoutMs, ctx);
      if (!response.ok) return null;
      const models = parseLmStudioModels(await response.json());
      return models.length ? models : null;
    } catch {
      return null;
    }
  }

  private setStatus(status: AiConnectionStatus, seq?: number): AiConnectionStatus {
    // An older check that finished after a newer one is not shown (2.3 audit).
    if (seq !== undefined && seq < (this.checkSeq.get(status.providerId) ?? 0)) return status;
    if (status.state === 'online' || status.state === 'no-models') {
      status.lastOnlineAt = status.checkedAt;
      this.deps.lastOnline?.set(status.providerId, status.checkedAt);
    } else {
      const last = this.statuses.get(status.providerId)?.lastOnlineAt ?? this.deps.lastOnline?.get(status.providerId);
      if (last) status.lastOnlineAt = last;
    }
    this.statuses.set(status.providerId, status);
    this.deps.emitStatus(status);
    if (this.isWatched(status.providerId)) this.scheduleWatch(status);
    return status;
  }

  /**
   * Keeps one provider's status fresh while the assistant is open: re-checks quickly after a
   * failure (so it reconnects when the server comes back) and once a minute while it is up.
   * Any check, including one the user started, resets the schedule.
   */
  watch(providerId: string | null, owner = 'default'): void {
    const before = this.watchers.get(owner) ?? null;
    if (providerId) this.watchers.set(owner, providerId);
    else this.watchers.delete(owner);
    if (before && before !== providerId && !this.isWatched(before)) this.stopWatching(before);
    if (!providerId) return;
    const entry = this.watchTimers.get(providerId);
    if (entry?.timer) clearTimeout(entry.timer);
    this.watchTimers.set(providerId, { timer: null, failures: 0 });
    void this.check(providerId);
  }

  /** The providers some page watches now. */
  watchedProviders(): string[] {
    return [...new Set(this.watchers.values())];
  }

  private isWatched(providerId: string): boolean {
    for (const id of this.watchers.values()) if (id === providerId) return true;
    return false;
  }

  private stopWatching(providerId: string): void {
    const entry = this.watchTimers.get(providerId);
    if (entry?.timer) clearTimeout(entry.timer);
    this.watchTimers.delete(providerId);
  }

  private scheduleWatch(status: AiConnectionStatus): void {
    const providerId = status.providerId;
    const entry = this.watchTimers.get(providerId) ?? { timer: null, failures: 0 };
    if (entry.timer) clearTimeout(entry.timer);
    const up = status.state === 'online';
    entry.failures = up ? 0 : entry.failures + 1;
    const delay = up ? ONLINE_RECHECK_MS : RECHECK_DELAYS_MS[Math.min(entry.failures, RECHECK_DELAYS_MS.length) - 1]!;
    entry.timer = setTimeout(() => {
      entry.timer = null;
      // A connection removed in Settings is not checked again.
      if (!this.deps.provider(providerId)) return this.stopWatching(providerId);
      if (this.isWatched(providerId)) void this.check(providerId);
    }, delay);
    entry.timer.unref?.();
    this.watchTimers.set(providerId, entry);
  }

  /** Looks for servers on this computer only (loopback addresses). */
  async detectLocal(timeoutMs = 1500): Promise<AiDetectedServer[]> {
    const found = await Promise.all(
      LOCAL_SERVER_CANDIDATES.map(async (candidate) => {
        const ctx: ErrorContext = { kind: candidate.kind, name: candidate.name, baseUrl: candidate.baseUrl };
        try {
          const response = await this.request(buildModelsRequest(candidate.kind, candidate.baseUrl, null), timeoutMs, ctx);
          // 401 still means a server is there: LM Studio with authentication turned on.
          if (response.status === 401 || response.status === 403) return { ...candidate, models: [] };
          if (!response.ok) return null;
          const models = mergeModelInfo(parseModels(candidate.kind, await response.json()), []).map((m) => m.id);
          return { ...candidate, models };
        } catch {
          return null;
        }
      }),
    );
    return found.filter((s): s is AiDetectedServer => s !== null);
  }

  metrics(): AiMetrics {
    return { active: this.active, queued: this.waiting.size, recent: [...this.recent] };
  }

  cancel(requestId: string): void {
    this.controllers.get(requestId)?.abort();
    this.waiting.get(requestId)?.leave();
  }

  /** Starts a request. Requests to the same provider wait for the one before them. */
  chat(request: AiChatRequest): Promise<void> {
    const { requestId, providerId } = request;
    const controller = new AbortController();
    this.controllers.set(requestId, controller);
    // Only this variable holds the request while it waits, so leaving the queue lets go of it.
    let job: AiChatRequest | null = request;
    let left: Promise<void> | null = null;
    const previous = this.chains.get(providerId);
    const gone = new Promise<void>((resolve) => {
      if (!previous) return;
      const leave = () => {
        if (!job) return;
        job = null;
        this.waiting.delete(requestId);
        // Ends the usual way for a cancelled request, only without its contents.
        left = this.run({ requestId, providerId, messages: [] }, controller).then(resolve, () => resolve());
      };
      this.waiting.set(requestId, { leave });
      this.emit({ requestId, type: 'queued', position: this.waiting.size });
    });
    const run = (previous ?? Promise.resolve()).then(async () => {
      this.waiting.delete(requestId);
      const mine = job;
      job = null;
      if (mine) await this.run(mine, controller);
      else await left;
    });
    const tail = run.catch(() => undefined);
    this.chains.set(providerId, tail);
    void tail.then(() => {
      if (this.chains.get(providerId) === tail) this.chains.delete(providerId);
    });
    return previous ? Promise.race([tail, gone]) : tail;
  }

  private record(stats: AiRequestStats): AiRequestStats {
    this.recent.push(stats);
    if (this.recent.length > RECENT_LIMIT) this.recent.shift();
    this.deps.onStats?.(stats);
    return stats;
  }

  /** Requests run by complete() report here instead of to a page. */
  private readonly collectors = new Map<string, (event: AiStreamEvent) => void>();

  private emit(event: AiStreamEvent): void {
    const collect = this.collectors.get(event.requestId);
    if (collect) collect(event);
    else this.deps.emit(event);
  }

  /** Runs one request to the end and returns its text and figures; `onEvent` sees it being written. */
  async complete(request: AiChatRequest, onEvent?: (event: AiStreamEvent) => void): Promise<AiCompletion> {
    const out: AiCompletion = { text: '', reasoning: '' };
    this.collectors.set(request.requestId, (event) => {
      if (event.type === 'delta') out.text += event.text;
      else if (event.type === 'reasoning') out.reasoning += event.text;
      else if (event.type === 'error') {
        out.error = { code: event.code ?? 'unknown', message: event.message, ...(event.neverSent ? { neverSent: true } : {}) };
        if (event.stats) out.stats = event.stats;
      } else if (event.type === 'done') {
        if (event.stats) out.stats = event.stats;
        if (event.cancelled) out.cancelled = true;
      }
      onEvent?.(event);
    });
    try {
      await this.chat(request);
    } finally {
      this.collectors.delete(request.requestId);
    }
    return out;
  }

  private async run(request: AiChatRequest, controller: AbortController): Promise<void> {
    const { requestId, providerId } = request;
    const startedAt = this.now();
    let firstTokenAt: number | undefined;
    let model = '';
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;
    let finishReason: string | undefined;
    let timings: ServerTimings | undefined;
    const stats = (outcome: AiRequestStats['outcome'], errorCode?: AiError['code']): AiRequestStats => {
      const totalMs = this.now() - startedAt;
      const generationMs = firstTokenAt !== undefined ? this.now() - firstTokenAt : 0;
      return this.record({
        requestId,
        providerId,
        model,
        startedAt,
        totalMs,
        outcome,
        ...(firstTokenAt !== undefined ? { ttftMs: firstTokenAt - startedAt } : {}),
        ...(promptTokens !== undefined ? { promptTokens } : {}),
        ...(completionTokens !== undefined ? { completionTokens } : {}),
        ...(completionTokens && generationMs > 0 ? { tokensPerSecond: Math.round((completionTokens / (generationMs / 1000)) * 10) / 10 } : {}),
        ...(finishReason ? { finishReason } : {}),
        ...(errorCode ? { errorCode } : {}),
        // What the server measured itself, kept apart from Aether's own timing.
        ...(timings?.promptPerSecond !== undefined ? { promptTokensPerSecond: timings.promptPerSecond } : {}),
        ...(timings?.predictedPerSecond !== undefined ? { serverTokensPerSecond: timings.predictedPerSecond } : {}),
        ...(timings?.cachedTokens !== undefined ? { cachedTokens: timings.cachedTokens } : {}),
      });
    };

    if (controller.signal.aborted) {
      this.controllers.delete(requestId);
      this.emit({ requestId, type: 'done', cancelled: true, stats: stats('cancelled') });
      return;
    }
    this.active++;
    const { t } = this.tr();
    // From here on the server may have the request, whatever happens next.
    let posted = false;
    let ctx: ErrorContext = { kind: 'openai-compatible', name: 'AI', baseUrl: '', t };
    // Which wait ended the request, if a timer did.
    let timedOut: { phase: TimeoutPhase; seconds: number } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = (phase: TimeoutPhase, seconds: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = { phase, seconds };
        controller.abort();
      }, seconds * 1000);
    };
    try {
      const provider = this.config(providerId);
      // A mode may name its own model on this connection.
      model = request.model?.trim() || provider.model;
      ctx = this.ctx(provider, model);
      if (!model) throw new AiError('no-model', t('Choose a model for {name} first.', { name: provider.name }));
      // The connection is read again here, maybe minutes after the user was asked (requests to one
      // server wait for each other), so what they allowed is compared with what is there now.
      if (request.onlyTo !== undefined && (serverAddress(provider.baseUrl) !== request.onlyTo || model !== request.model?.trim())) {
        throw new AiError('server-changed', t('The connection was changed in the meantime, so nothing was sent.'));
      }
      const messages = withSystemPrompt(
        request.messages.slice(-MAX_MESSAGES).map((m) => ({ role: m.role, content: m.content.slice(0, 400_000), ...(m.images?.length ? { images: m.images } : {}) })),
        // A request may replace the connection's system prompt ('' leaves it out, as the benchmark does).
        request.params?.systemPrompt ?? provider.params.systemPrompt,
      );
      // Keep within the context the user set, or the one LM Studio says the model was loaded with.
      const loadedContext = this.statuses.get(providerId)?.models.find((m) => m.id === model)?.loadedContext;
      const contextLength = request.params?.contextLength ?? provider.params.contextLength ?? loadedContext ?? null;
      const maxTokens = request.params?.maxTokens ?? provider.params.maxTokens;
      const fitted = fitToContext(messages, contextLength, maxTokens ?? Math.min(2048, Math.floor((contextLength ?? 4096) / 4)), request.onlyTo !== undefined);
      this.emit({ requestId, type: 'started', model, ...(fitted.dropped ? { trimmed: fitted.dropped } : {}) });

      const key = this.deps.getKey(provider.id);
      // A mode may set its own values (temperature, top K...) for this request.
      const merged = { ...provider.params, ...(request.params ?? {}), ...(typeof request.temperature === 'number' ? { temperature: request.temperature } : {}) };
      // A reasoning effort the server does not list for this model is left out (it would be refused).
      const modelInfo = this.statuses.get(providerId)?.models.find((m) => m.id === model);
      const params = { ...merged, reasoningEffort: effortToSend(merged.reasoningEffort, modelInfo) };
      const send = async (includeUsage: boolean) => {
        const http = buildChatRequest(provider.kind, provider.baseUrl, key, model, fitted.messages, { params, includeUsage });
        posted = true;
        const answer = await this.request(http, provider.timeouts.firstTokenSec * 1000, ctx, controller.signal, 'first-token', request.onlyTo !== undefined);
        if (request.onlyTo !== undefined) this.emit({ requestId, type: 'received' });
        return answer;
      };
      const usageOption = isOpenAiStyle(provider.kind);
      let response = await send(usageOption);
      if (!response.ok && usageOption && (response.status === 400 || response.status === 422)) {
        // A strict server that rejects stream_options: try once without it.
        const body = await response.text().catch(() => '');
        if (/stream_options|include_usage/i.test(body)) response = await send(false);
        else throw classifyHttpError(response.status, body, ctx);
      }
      if (!response.ok || !response.body) throw classifyHttpError(response.status, await response.text().catch(() => ''), ctx);

      // Streaming turned off: the whole answer arrives as one JSON body (OpenAI-style servers).
      if (usageOption && params.stream === false) {
        arm('first-token', Math.max(1, provider.timeouts.firstTokenSec - Math.floor((this.now() - startedAt) / 1000)));
        const body = await response.text();
        const whole = parseCompletion(body);
        if (!whole) throw classifyCode(errorBodyCode(body), ctx) ?? classifyMessage(errorBodyText(body) || body, ctx) ?? this.notAnApi(body, ctx, 'chat');
        firstTokenAt = this.now();
        if (whole.reasoning) this.emit({ requestId, type: 'reasoning', text: whole.reasoning });
        if (!whole.text && !whole.reasoning) throw new AiError('empty-response', t('{name} sent back an empty answer. Try again, or check the model in {name}.', { name: ctx.name }));
        if (whole.text) this.emit({ requestId, type: 'delta', text: whole.text });
        promptTokens = whole.usage?.promptTokens;
        completionTokens = whole.usage?.completionTokens;
        finishReason = whole.finishReason;
        timings = whole.timings;
        this.emit({ requestId, type: 'done', stats: stats('done') });
        return;
      }

      // The first-token limit counts from when the request was sent.
      arm('first-token', Math.max(1, provider.timeouts.firstTokenSec - Math.floor((this.now() - startedAt) / 1000)));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const parser = new SseParser();
      let finished = false;
      let raw = '';
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (raw.length < 2000) raw += chunk;
        for (const data of parser.push(chunk)) {
          const part = parseStreamData(provider.kind, data);
          // A server's own words pass through unchanged; only Aether's "Provider error" is translated.
          if (part.error) throw classifyCode(part.errorCode, ctx) ?? classifyMessage(part.error, ctx) ?? new AiError('server', `${provider.name}: ${t(part.error).slice(0, 300)}`);
          if (part.timings) timings = { ...timings, ...part.timings };
          if (part.text || part.reasoning) {
            if (firstTokenAt === undefined) firstTokenAt = this.now();
            arm('idle', provider.timeouts.idleSec);
            if (part.reasoning) this.emit({ requestId, type: 'reasoning', text: part.reasoning });
            if (part.text) this.emit({ requestId, type: 'delta', text: part.text });
          }
          if (part.usage?.promptTokens !== undefined) promptTokens = part.usage.promptTokens;
          else if (part.timings?.promptTokens !== undefined && promptTokens === undefined) promptTokens = part.timings.promptTokens;
          if (part.usage?.completionTokens !== undefined) completionTokens = part.usage.completionTokens;
          if (part.finishReason) finishReason = part.finishReason;
          if (part.done) finished = true;
        }
      }
      if (firstTokenAt === undefined) {
        if (!raw.includes('data:')) {
          // Not a stream at all: some servers answer an error as a plain JSON body with status 200
          // (LM Studio does at an address without /v1). Say so instead of showing a blank answer.
          throw classifyMessage(errorBodyText(raw) || raw, ctx) ?? this.notAnApi(raw, ctx, 'chat');
        }
        // A real stream that carried no text at all.
        throw new AiError('empty-response', t('{name} sent back an empty answer. Try again, or check the model in {name}.', { name: ctx.name }));
      }
      this.emit({ requestId, type: 'done', stats: stats('done') });
    } catch (error) {
      if (timedOut) {
        const limit = timedOut as { phase: TimeoutPhase; seconds: number };
        const e = timeoutError(limit.phase, limit.seconds, ctx);
        this.emit({ requestId, type: 'error', message: e.message, code: e.code, stats: stats('error', e.code) });
      } else if (controller.signal.aborted) {
        this.emit({ requestId, type: 'done', cancelled: true, stats: stats('cancelled') });
      } else {
        const e = error instanceof AiError ? error : classifyNetworkError(error, ctx);
        this.emit({ requestId, type: 'error', message: e.message, code: e.code, ...(!posted || e.neverSent ? { neverSent: true } : {}), stats: stats('error', e.code) });
      }
    } finally {
      if (timer) clearTimeout(timer);
      this.active--;
      this.controllers.delete(requestId);
    }
  }

  dispose(): void {
    this.watchers.clear();
    for (const id of [...this.watchTimers.keys()]) this.stopWatching(id);
    for (const controller of this.controllers.values()) controller.abort();
  }
}
