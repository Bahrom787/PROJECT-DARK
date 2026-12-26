/**
 * AI Assistant backend. Requests go out from the main process only when the user sends a
 * message in the assistant or checks a connection. API keys and tokens are encrypted with the
 * OS keychain through Electron's safeStorage and never reach a renderer, a log or the settings
 * file. Each key is bound to the server it was saved for (see key-binding.ts): if the
 * connection's address changes, the key is not sent until the user enters it again.
 * Page text is only read when the user explicitly asks for it (the UI asks first).
 */
import { app, net, safeStorage, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { freemem, totalmem } from 'node:os';
import { isLocalBaseUrl, type AiConnectionStatus, type AiDetectedServer, type AiMetrics, type AiRequestStats, type AiSystemInfo } from '@shared/ai';
import { BENCHMARK_PARAMS, BENCHMARK_SYSTEM_PROMPT, BENCHMARK_TASKS, checkAnswer, finalAnswer, type BenchmarkCategory, type BenchmarkRun } from '@shared/ai-benchmark';
import type { AiChatRequest, AiFollowResult, AiHandoff, AiStreamEvent } from '@shared/ipc';
import type { AppDatabase } from '../db/database';
import type { Broadcaster } from '../broadcaster';
import type { SettingsManager } from '../managers/settings-manager';
import { mainTranslator } from '../i18n';
import { AiClient, type AiCompletion } from './client';
import { keyMatches, keyOrigin, readStoredKey, storedKeyRecord, type StoredKey } from './key-binding';

const LAST_ONLINE_PREFIX = 'ai.lastOnline.';
const KEY_PREFIX = 'ai.key.';
const HISTORY_KEY = 'ai.history';
const BENCHMARKS_KEY = 'ai.benchmarks';
/** Measurements kept on this computer: the newest requests and benchmark runs. */
const HISTORY_LIMIT = 500;
const BENCHMARK_LIMIT = 30;

export class AiManager {
  private readonly client: AiClient;
  /** Who asked for each running request: its answer streams back to that page only. */
  private readonly requesters = new Map<string, WebContents>();
  /** Connection of each running request. */
  private readonly requestProviders = new Map<string, string>();

  constructor(
    private readonly db: AppDatabase,
    private readonly settings: SettingsManager,
    private readonly broadcaster: Broadcaster,
  ) {
    this.client = new AiClient({
      // Electron's net stack uses the system's certificate store and proxy settings.
      fetch: (url, init) => net.fetch(url, init),
      provider: (id) => this.settings.get().ai.providers.find((p) => p.id === id),
      getKey: (id) => this.getKey(id),
      emit: (event) => this.deliver(event),
      emitStatus: (status) => this.broadcaster.toAll('ai:status', status),
      translator: () => mainTranslator(this.settings.get()),
      onStats: (stats) => this.remember(stats),
      lastOnline: {
        get: (id) => {
          const at = this.db.getJson<number>(LAST_ONLINE_PREFIX + id);
          return typeof at === 'number' && Number.isFinite(at) ? at : undefined;
        },
        set: (id, at) => this.db.setJson(LAST_ONLINE_PREFIX + id, at),
      },
    });
    this.bindLegacyKeys();
  }

  private provider(providerId: string) {
    return this.settings.get().ai.providers.find((p) => p.id === providerId);
  }

  private stored(providerId: string): StoredKey | null {
    return readStoredKey(this.db.getJson<unknown>(KEY_PREFIX + providerId));
  }

  /**
   * Keys saved before keys were bound to a server get the address their connection has now,
   * at start-up, before anything (such as restoring a backup) can change it. A key whose
   * connection is gone or has no valid address stays unbound and is never sent.
   */
  private bindLegacyKeys(): void {
    for (const row of this.db.all<{ key: string }>("SELECT key FROM kv WHERE key LIKE 'ai.key.%'")) {
      const stored = readStoredKey(this.db.getJson<unknown>(row.key));
      if (!stored || stored.origin !== null) continue;
      const provider = this.provider(row.key.slice(KEY_PREFIX.length));
      const origin = provider ? keyOrigin(provider.baseUrl) : null;
      if (origin) this.db.setJson(row.key, storedKeyRecord(origin, stored.data));
    }
  }

  encryptionAvailable(): boolean {
    return safeStorage.isEncryptionAvailable();
  }

  setKey(providerId: string, key: string): void {
    const { t } = mainTranslator(this.settings.get());
    const trimmed = key.trim();
    if (!trimmed) throw new Error(t('Empty key'));
    if (trimmed.length > 4096) throw new Error(t('Key is too long'));
    const provider = this.provider(providerId);
    const origin = provider ? keyOrigin(provider.baseUrl) : null;
    if (!origin) throw new Error(t('Save the connection with a valid server address before adding its key.'));
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(t('The system keychain is not available, so the key cannot be stored securely.'));
    }
    this.db.setJson(KEY_PREFIX + providerId, storedKeyRecord(origin, safeStorage.encryptString(trimmed).toString('base64')));
  }

  /** True when a key is saved for this connection's current server (one for another server does not count). */
  hasKey(providerId: string): boolean {
    // A key this computer cannot decrypt (a portable copy moved to another PC or Windows account,
    // whose encryption is tied to the user account) counts as missing, so it is asked for again.
    return this.getKey(providerId) !== null;
  }

  removeKey(providerId: string): void {
    this.db.run('DELETE FROM kv WHERE key = ?', KEY_PREFIX + providerId);
  }

  /** The key for a request, only when the connection still points at the server it was saved for. */
  private getKey(providerId: string): string | null {
    const stored = this.stored(providerId);
    if (!stored || !keyMatches(stored, this.provider(providerId)?.baseUrl)) return null;
    try {
      return safeStorage.decryptString(Buffer.from(stored.data, 'base64'));
    } catch {
      return null;
    }
  }

  async listModels(providerId: string): Promise<string[]> {
    const status = await this.client.check(providerId);
    const { t } = mainTranslator(this.settings.get());
    if (status.state !== 'online' && status.state !== 'no-models') throw new Error(status.message ?? t('The server did not answer.'));
    return status.models.map((m) => m.id);
  }

  check(providerId: string): Promise<AiConnectionStatus> {
    return this.client.check(providerId);
  }

  status(providerId: string): AiConnectionStatus | null {
    return this.client.lastStatus(providerId) ?? null;
  }

  watch(providerId: string | null, owner?: string): void {
    this.client.watch(providerId, owner);
  }

  detectLocal(): Promise<AiDetectedServer[]> {
    return this.client.detectLocal();
  }

  metrics(): AiMetrics {
    return this.client.metrics();
  }

  /** What each running answer holds so far, so another page can take it over (follow). */
  private readonly running = new Map<string, { seq: number; text: string; reasoning: string; model: string | null; detach: () => void }>();
  /** Answers that ended in the last two minutes, for a page that takes over a chat just then. */
  private readonly finished = new Map<string, { result: AiFollowResult; at: number }>();
  /** Chats left by one AI surface for another (HUD, side panel, AI page), newest per target. */
  private readonly handoffs = new Map<AiHandoff['target'], { handoff: AiHandoff; at: number }>();

  chat(request: AiChatRequest, requester: WebContents): void {
    if (this.requesters.has(request.requestId)) throw new Error('A request with this id is already running');
    this.requestProviders.set(request.requestId, request.providerId);
    this.running.set(request.requestId, { seq: 0, text: '', reasoning: '', model: null, detach: () => undefined });
    this.attach(request.requestId, requester);
    void this.client.chat(request).finally(() => {
      this.running.get(request.requestId)?.detach();
      this.running.delete(request.requestId);
      this.requesters.delete(request.requestId);
      this.requestProviders.delete(request.requestId);
    });
  }

  /**
   * A request of the browser itself (the screen assistant): its events go to the caller, not to a
   * page. It counts as a running request, so stopping local answers for Gaming stops it too.
   */
  async ask(request: AiChatRequest, onEvent: (event: AiStreamEvent) => void): Promise<AiCompletion> {
    this.requestProviders.set(request.requestId, request.providerId);
    try {
      return await this.client.complete(request, onEvent);
    } finally {
      this.requestProviders.delete(request.requestId);
    }
  }

  /** The answer streams to this page; closing or reloading the page stops it. */
  private attach(requestId: string, requester: WebContents): void {
    const state = this.running.get(requestId);
    if (!state) return;
    state.detach();
    this.requesters.set(requestId, requester);
    const stop = () => this.client.cancel(requestId);
    const navigated = (details: { isMainFrame: boolean; isSameDocument: boolean }) => {
      if (details.isMainFrame && !details.isSameDocument) stop();
    };
    requester.once('destroyed', stop);
    requester.on('did-start-navigation', navigated);
    state.detach = () => {
      if (requester.isDestroyed()) return;
      requester.off('destroyed', stop);
      requester.off('did-start-navigation', navigated);
    };
  }

  /**
   * Moves a running answer to another page (a chat moved from the HUD to the side panel, for
   * example). The new page gets what was written so far and every later event; the old page
   * gets nothing more and the request goes on without a new one.
   */
  follow(requestId: string, requester: WebContents): AiFollowResult | null {
    const state = this.running.get(requestId);
    if (!state) {
      // It ended while the chat was moving: hand over the whole answer and how it ended.
      const done = this.finished.get(requestId);
      this.finished.delete(requestId);
      return done && Date.now() - done.at < 120_000 ? done.result : null;
    }
    this.attach(requestId, requester);
    return { seq: state.seq, text: state.text, reasoning: state.reasoning, model: state.model };
  }

  /** Keeps a chat for another surface. Only the newest per target is kept, for two minutes. */
  handoff(handoff: AiHandoff): void {
    this.handoffs.set(handoff.target, { handoff, at: Date.now() });
  }

  takeHandoff(target: AiHandoff['target']): AiHandoff | null {
    const entry = this.handoffs.get(target);
    this.handoffs.delete(target);
    return entry && Date.now() - entry.at < 120_000 ? entry.handoff : null;
  }

  private deliver(event: AiStreamEvent): void {
    const state = this.running.get(event.requestId);
    let seq: number | undefined;
    if (state) {
      seq = ++state.seq;
      if (event.type === 'delta') state.text += event.text;
      else if (event.type === 'reasoning') state.reasoning += event.text;
      else if (event.type === 'started') state.model = event.model;
    }
    const target = this.requesters.get(event.requestId);
    const sent = seq === undefined ? event : { ...event, seq };
    if (target && !target.isDestroyed()) target.send('aether-event:ai:stream', sent);
    if (state && (event.type === 'done' || event.type === 'error')) {
      state.detach();
      this.running.delete(event.requestId);
      const now = Date.now();
      for (const [id, entry] of this.finished) if (now - entry.at > 120_000 || this.finished.size > 20) this.finished.delete(id);
      this.finished.set(event.requestId, { result: { seq: state.seq, text: state.text, reasoning: state.reasoning, model: state.model, final: sent }, at: now });
    }
  }

  /** Only the page that started a request may stop it. */
  cancel(requestId: string, requester?: WebContents): void {
    const owner = this.requesters.get(requestId);
    if (requester && owner && owner !== requester) return;
    this.client.cancel(requestId);
  }

  /** Web contents ids of pages whose AI answer is being written now. */
  busyWebContentsIds(): Set<number> {
    const ids = new Set<number>();
    for (const wc of this.requesters.values()) if (!wc.isDestroyed()) ids.add(wc.id);
    return ids;
  }

  /** Requests running now on a server on this computer (LM Studio, Ollama, Magnitude...). */
  runningLocal(): string[] {
    return [...this.requestProviders.entries()]
      .filter(([, providerId]) => {
        const provider = this.provider(providerId);
        return provider ? isLocalBaseUrl(provider.baseUrl) : false;
      })
      .map(([requestId]) => requestId);
  }

  /** Stops every local answer being written (the user chose it, for example when Gaming starts). */
  cancelLocal(): number {
    const ids = this.runningLocal();
    for (const id of ids) this.client.cancel(id);
    return ids.length;
  }

  // ---------- measurement history ----------

  private remember(stats: AiRequestStats): void {
    const list = this.history();
    list.push(stats);
    this.db.setJson(HISTORY_KEY, list.slice(-HISTORY_LIMIT));
  }

  /** Figures of earlier requests, oldest first. Only numbers and model names, never text. */
  history(): AiRequestStats[] {
    const list = this.db.getJson<unknown>(HISTORY_KEY);
    return Array.isArray(list) ? (list.filter((x) => x && typeof x === 'object' && typeof (x as AiRequestStats).requestId === 'string') as AiRequestStats[]) : [];
  }

  clearHistory(): void {
    this.db.setJson(HISTORY_KEY, []);
  }

  /** What this computer can say about memory and the graphics card. VRAM use is not available. */
  async systemInfo(): Promise<AiSystemInfo> {
    let gpu: string | null;
    try {
      const info = (await Promise.race([app.getGPUInfo('complete'), new Promise((resolve) => setTimeout(() => resolve(null), 3000))])) as {
        auxAttributes?: { glRenderer?: string };
        gpuDevice?: { active?: boolean; deviceString?: string }[];
      } | null;
      gpu = info?.gpuDevice?.find((d) => d.active)?.deviceString || info?.auxAttributes?.glRenderer || null;
    } catch {
      gpu = null;
    }
    return { totalMemoryBytes: totalmem(), freeMemoryBytes: freemem(), gpu: gpu ? gpu.slice(0, 200) : null, platform: process.platform };
  }

  // ---------- benchmark ----------

  private benchmark: { run: BenchmarkRun; cancelled: boolean; requestId: string | null } | null = null;

  benchmarks(): BenchmarkRun[] {
    const list = this.db.getJson<unknown>(BENCHMARKS_KEY);
    return Array.isArray(list) ? (list as BenchmarkRun[]) : [];
  }

  deleteBenchmark(id: string): void {
    this.db.setJson(
      BENCHMARKS_KEY,
      this.benchmarks().filter((r) => r.id !== id),
    );
  }

  /**
   * Sends the same tasks, with the same settings, to each connection in turn (one request at a
   * time, so they do not compete for the GPU) and checks every answer.
   */
  runBenchmark(providerIds: string[], categories: BenchmarkCategory[], onProgress: (run: BenchmarkRun, done: number, total: number) => void): string {
    if (this.benchmark && !this.benchmark.run.finishedAt) throw new Error(mainTranslator(this.settings.get()).t('A benchmark is already running.'));
    const run: BenchmarkRun = { id: randomUUID(), startedAt: Date.now(), categories, results: [] };
    const state = { run, cancelled: false, requestId: null as string | null };
    this.benchmark = state;
    const tasks = BENCHMARK_TASKS.filter((task) => categories.includes(task.category));
    const total = tasks.length * providerIds.length;
    void (async () => {
      try {
        for (const providerId of providerIds) {
          const provider = this.provider(providerId);
          if (!provider) continue;
          const status = this.client.lastStatus(providerId) ?? (await this.client.check(providerId));
          for (const task of tasks) {
            if (state.cancelled) break;
            const base = { taskId: task.id, category: task.category, providerId, providerName: provider.name, model: provider.model };
            const modelInfo = status.models.find((m) => m.id === provider.model);
            if (task.image && modelInfo?.vision !== true) {
              run.results.push({ ...base, correct: null, answer: '', skipped: modelInfo?.vision === false ? 'no-image-input' : 'image-input-unknown' });
              onProgress(run, run.results.length, total);
              continue;
            }
            const requestId = `bench-${run.id}-${task.id}-${providerId}`.slice(0, 64);
            state.requestId = requestId;
            const result = await this.client.complete({
              requestId,
              providerId,
              messages: [
                { role: 'system', content: BENCHMARK_SYSTEM_PROMPT },
                { role: 'user', content: task.prompt, ...(task.image ? { images: [task.image] } : {}) },
              ],
              params: { ...BENCHMARK_PARAMS, stop: [], stream: null },
            });
            state.requestId = null;
            if (result.cancelled) break;
            run.results.push({
              ...base,
              model: result.stats?.model || provider.model,
              correct: result.error ? false : checkAnswer(task, result.text),
              answer: finalAnswer(result.text).slice(0, 300),
              ...(result.error ? { error: result.error.message.slice(0, 300) } : {}),
              ...(result.stats ? { stats: result.stats } : {}),
            });
            onProgress(run, run.results.length, total);
          }
          if (state.cancelled) break;
        }
      } catch {
        // A failure in the middle (a check, saving) ends the run instead of leaving it "running".
        state.cancelled = true;
      }
      run.finishedAt = Date.now();
      if (state.cancelled) run.cancelled = true;
      try {
        this.db.setJson(BENCHMARKS_KEY, [...this.benchmarks(), run].slice(-BENCHMARK_LIMIT));
      } finally {
        onProgress(run, run.results.length, total);
      }
    })();
    return run.id;
  }

  cancelBenchmark(): void {
    if (!this.benchmark) return;
    this.benchmark.cancelled = true;
    if (this.benchmark.requestId) this.client.cancel(this.benchmark.requestId);
  }

  dispose(): void {
    this.cancelBenchmark();
    this.client.dispose();
  }
}
