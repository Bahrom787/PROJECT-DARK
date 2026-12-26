/**
 * The steps of the AI Screen Assistant, without any Electron import so every one of them is
 * unit-tested: take one picture, decide whether it may be sent and to which model, ask, show.
 *
 * The rules that protect the user are here and not in the window's page:
 *  - one picture for each press of the shortcut (or of "New picture"), never a series;
 *  - the picture stays in this object's memory and is dropped when the window closes;
 *  - it goes to a server outside this computer only after the user allowed that server, for this
 *    picture or always, and "always" ends when the connection's address changes;
 *  - it is written to disk only through `keep`, which acts only when the user turned that on.
 */
import { splitThinking, type AiConnectionStatus } from '@shared/ai';
import { modelCapabilities } from '@shared/ai-capabilities';
import type { AiChatRequest, AiStreamEvent } from '@shared/ipc';
import { serverOrigin } from '@shared/network';
import {
  CLOSED_STATE,
  chooseDisplay,
  needsPermission,
  pictureDestination,
  saysNoPicture,
  screenMessages,
  type ScreenDisplay,
  type ScreenMode,
  type ScreenPermission,
  type ScreenState,
  type ScreenTarget,
  type ScreenTurn,
} from '@shared/screen-ai';
import type { AiProviderConfig, Settings } from '@shared/settings';
import type { AiCompletion } from '../ai/client';

export interface CapturedPicture {
  /** The picture to send, as a data: URL. */
  picture: string;
  thumbnail: string;
}

export interface ScreenFlowDeps {
  settings: () => Pick<Settings, 'screenAi' | 'ai'>;
  /** The language explanations are written in, in English ("Russian"). */
  language: () => string;
  t: (text: string, vars?: Record<string, string | number>) => string;
  displays: () => ScreenDisplay[];
  /** The monitor with the pointer. */
  cursorDisplay: () => number;
  /** False only when the system says Aether may not record the screen (macOS). */
  mayCapture: () => boolean;
  /** Asks the system for that permission, once per press. */
  requestAccess: () => Promise<void>;
  /** Takes one picture of one monitor, with the assistant's own window out of the way. */
  capture: (display: ScreenDisplay) => Promise<CapturedPicture>;
  /** Keeps the picture on this computer when the user turned that on; says whether it did. */
  keep: (picture: string) => Promise<boolean>;
  permissions: () => ScreenPermission[];
  allowAlways: (permission: ScreenPermission) => void;
  lastStatus: (providerId: string) => AiConnectionStatus | null;
  check: (providerId: string) => Promise<AiConnectionStatus>;
  ask: (request: AiChatRequest, onEvent: (event: AiStreamEvent) => void) => Promise<AiCompletion>;
  cancel: (requestId: string) => void;
  chooseModel: (providerId: string, model: string) => void;
  changed: (state: ScreenState) => void;
  newId: () => string;
}

/** The connection for pictures of the screen: its own choice, else the active one. */
export function screenProvider(settings: Pick<Settings, 'screenAi' | 'ai'>): AiProviderConfig | null {
  const { providers, activeProviderId } = settings.ai;
  const own = settings.screenAi.providerId;
  return (own ? providers.find((p) => p.id === own) : undefined) ?? providers.find((p) => p.id === activeProviderId) ?? providers[0] ?? null;
}

/** The model for it. With none chosen anywhere, one that reads pictures and is in memory comes first. */
export function screenModel(settings: Pick<Settings, 'screenAi'>, provider: AiProviderConfig, status: AiConnectionStatus | null): string {
  const s = settings.screenAi;
  // A model belongs to the server it was picked on, so it counts only together with that choice.
  if (s.model && s.providerId === provider.id) return s.model;
  if (provider.model) return provider.model;
  const models = status?.models ?? [];
  const pick = models.find((m) => m.vision && m.loaded) ?? models.find((m) => m.vision) ?? models.find((m) => m.loaded) ?? models[0];
  return pick?.id ?? '';
}

const sameConnection = (a: AiProviderConfig, b: AiProviderConfig | null): boolean => !!b && a.id === b.id && a.baseUrl === b.baseUrl && a.model === b.model;

export class ScreenFlow {
  private state: ScreenState = CLOSED_STATE;
  /** Counts openings and closings; work of an earlier one is dropped when it comes back. */
  private session = 0;
  private picture: string | null = null;
  /** The server the user allowed for this picture only. */
  private allowedOnce: { providerId: string; origin: string } | null = null;
  /** The question waiting while the user decides about sending or picks a model. */
  private pendingQuestion = '';
  private readonly threads: Record<ScreenMode, ScreenTurn[]> = { answers: [], explain: [] };
  private running: string | null = null;
  /** The server already checked for this picture. */
  private checked: string | null = null;
  /** Counts sends: one that a newer one replaced (the mode changed, say) stops at its next step. */
  private sends = 0;
  /** The send that is still asking the server what it has; 0 when there is none. */
  private preparing = 0;
  private opening = false;

  constructor(private readonly deps: ScreenFlowDeps) {}

  current(): ScreenState {
    return this.state;
  }

  get isOpen(): boolean {
    return this.state.phase !== 'closed';
  }

  /** What the shortcut does: opens with a new picture, or closes, also while one is being taken. */
  async toggle(): Promise<void> {
    if (this.isOpen || this.opening) this.close();
    else await this.open();
  }

  /** The picture as it is sent, for a full-size look or for saving it by hand. */
  currentPicture(): string | null {
    return this.picture;
  }

  /** Takes a picture and answers it. Without a monitor, the one chosen in Settings is used. */
  async open(displayId?: number): Promise<void> {
    this.opening = true;
    const mine = this.session + 1;
    try {
      await this.start(displayId);
    } finally {
      if (this.session === mine) this.opening = false;
    }
  }

  private async start(displayId?: number): Promise<void> {
    const keepMode = this.isOpen ? this.state.mode : this.deps.settings().screenAi.mode;
    this.drop();
    const session = this.session;
    const displays = this.deps.displays();
    const chosen = chooseDisplay(displays, this.deps.settings().screenAi, this.deps.cursorDisplay());
    const asked = displayId === undefined ? undefined : displays.find((d) => d.id === displayId);
    const display = asked ?? chosen?.display ?? null;
    const base: ScreenState = {
      ...CLOSED_STATE,
      mode: keepMode,
      display: display ? { id: display.id, name: display.name, index: displays.indexOf(display) + 1 } : null,
      displays: displays.map(({ id, name, width, height, primary }) => ({ id, name, width, height, primary })),
      displayMissing: !asked && !!chosen?.missing,
    };
    if (!display) return this.set({ ...base, phase: 'capture-failed', message: this.deps.t('No monitor was found.') });
    if (!this.deps.mayCapture()) {
      await this.deps.requestAccess().catch(() => undefined);
      if (session !== this.session) return;
      return this.set({ ...base, phase: 'permission' });
    }
    let shot: CapturedPicture;
    try {
      shot = await this.deps.capture(display);
    } catch (error) {
      if (session !== this.session) return;
      return this.set({ ...base, phase: 'capture-failed', message: error instanceof Error ? error.message : String(error) });
    }
    if (session !== this.session) return;
    this.opening = false;
    this.picture = shot.picture;
    this.set({ ...base, phase: 'working', thumbnail: shot.thumbnail });
    void this.deps.keep(shot.picture).then(
      (kept) => {
        if (kept && session === this.session) this.set({ ...this.state, kept });
      },
      () => {
        // The user counts on the copy, so a full disk or a missing folder is said.
        if (session === this.session) this.set({ ...this.state, kept: 'failed' });
      },
    );
    await this.send('');
  }

  /** Stops everything and forgets the picture and the answers. */
  close(): void {
    if (!this.isOpen && !this.picture) {
      // A press while the picture is still being taken calls it off.
      this.session++;
      this.opening = false;
      return;
    }
    this.drop();
    this.opening = false;
    this.set(CLOSED_STATE);
  }

  /** The user allowed the server shown in the window: for this picture, or always. */
  async allow(always: boolean): Promise<void> {
    const target = this.state.target;
    if (this.state.phase !== 'consent' || !target) return;
    const provider = this.deps.settings().ai.providers.find((p) => p.id === target.providerId);
    const { origin, host } = pictureDestination(provider?.baseUrl ?? '', target.model);
    // Only the server the user was shown: a connection changed meanwhile is asked about again.
    if (provider && origin && host === target.host) {
      this.allowedOnce = { providerId: provider.id, origin };
      if (always) this.deps.allowAlways({ providerId: provider.id, origin, name: provider.name, at: Date.now() });
    }
    await this.send(this.pendingQuestion);
  }

  /** Uses another model of the same server for pictures of the screen, from now on. */
  async useModel(model: string): Promise<void> {
    const target = this.state.target;
    if (this.state.phase !== 'no-vision' || !target || !this.state.choices.includes(model)) return;
    this.deps.chooseModel(target.providerId, model);
    this.threads.answers = [];
    this.threads.explain = [];
    await this.send(this.pendingQuestion);
  }

  /** Short answers or explanations. An answer already written for this picture is shown again. */
  async setMode(mode: ScreenMode): Promise<void> {
    if (mode === this.state.mode || !this.isOpen) return;
    this.stop();
    // Whatever was being prepared was for the other mode.
    this.sends++;
    this.preparing = 0;
    this.pendingQuestion = '';
    const thread = this.threads[mode];
    const ready = thread[0]?.status === 'done';
    if (!ready) this.threads[mode] = [];
    this.set({ ...this.state, mode, phase: ready ? 'answer' : this.state.phase, turns: ready ? thread.map((x) => ({ ...x })) : [] });
    if (!ready && this.picture && (this.state.phase === 'answer' || this.state.phase === 'working')) await this.send('');
  }

  /** A question about the same picture. */
  async ask(question: string): Promise<void> {
    const text = question.trim();
    if (!text || this.state.phase !== 'answer' || this.busy || !this.picture) return;
    if (this.threads[this.state.mode][0]?.status !== 'done') return;
    await this.send(text);
  }

  /** Tries the last step again: the answer that failed, or the whole thing when there is no picture. */
  async retry(): Promise<void> {
    if (!this.isOpen || this.busy) return;
    if (!this.picture) return this.open(this.state.display?.id);
    const thread = this.threads[this.state.mode];
    const last = thread[thread.length - 1];
    const question = this.state.phase === 'answer' ? (last?.question ?? '') : this.pendingQuestion;
    if (this.state.phase === 'answer' && last) thread.pop();
    this.checked = null;
    await this.send(question);
  }

  /** A request is running or about to be sent. */
  private get busy(): boolean {
    return this.running !== null || this.preparing !== 0;
  }

  stop(): void {
    if (this.running) return this.deps.cancel(this.running);
    if (!this.preparing || !this.isOpen) return;
    // Not sent yet: called off before it starts.
    this.sends++;
    this.preparing = 0;
    const thread = this.threads[this.state.mode];
    thread.push({ id: `screen-${this.deps.newId()}`, question: this.pendingQuestion, text: '', reasoning: false, status: 'stopped' });
    this.set({ ...this.state, phase: 'answer', turns: thread.map((x) => ({ ...x })) });
  }

  private drop(): void {
    this.session++;
    if (this.running) this.deps.cancel(this.running);
    this.running = null;
    this.preparing = 0;
    this.picture = null;
    this.allowedOnce = null;
    this.pendingQuestion = '';
    this.checked = null;
    this.threads.answers = [];
    this.threads.explain = [];
  }

  private set(state: ScreenState): void {
    this.state = state;
    this.deps.changed(state);
  }

  /**
   * Every request goes through here, so none skips a check: the connection, the user's
   * permission for its server, and whether the model can read pictures at all.
   */
  private async send(question: string, again = false): Promise<void> {
    const session = this.session;
    const mine = ++this.sends;
    const mode = this.state.mode;
    const { t } = this.deps;
    const settings = this.deps.settings();
    const provider = screenProvider(settings);
    this.pendingQuestion = question;
    if (!this.picture) return;
    if (!provider) return this.set({ ...this.state, phase: 'no-connection', target: null });

    const describe = (status: AiConnectionStatus | null): ScreenTarget => {
      const model = screenModel(settings, provider, status);
      const { vision } = modelCapabilities(status, model);
      const { host, network } = pictureDestination(provider.baseUrl, model);
      return {
        providerId: provider.id,
        name: provider.name,
        host,
        network,
        model,
        ...(vision !== undefined ? { vision } : {}),
      };
    };

    /** True when the user has to be asked first; the window then shows the question. */
    const mustAsk = (target: ScreenTarget): boolean => {
      const allowed = [...this.deps.permissions(), ...(this.allowedOnce ? [this.allowedOnce] : [])];
      if (!needsPermission({ ...provider, model: target.model }, allowed)) return false;
      this.set({ ...this.state, phase: 'consent', target, message: null });
      return true;
    };
    if (mustAsk(describe(this.deps.lastStatus(provider.id)))) return;

    // Ask the server which models it has now (LM Studio may have loaded another one).
    let status = this.deps.lastStatus(provider.id);
    const key = `${provider.id}|${provider.baseUrl}`;
    if (this.checked !== key) {
      this.preparing = mine;
      if (!question) this.set({ ...this.state, phase: 'working', target: describe(status), message: null });
      else {
        const waiting: ScreenTurn = { id: `screen-${this.deps.newId()}`, question, text: '', reasoning: false, status: 'waiting' };
        this.set({ ...this.state, phase: 'answer', message: null, turns: [...this.threads[mode].map((x) => ({ ...x })), waiting] });
      }
      status = await this.deps.check(provider.id).catch(() => null);
      if (session !== this.session || mine !== this.sends) return;
      this.preparing = 0;
      // Another connection or address by now: everything is looked at again, also the permission.
      const now = this.deps.settings();
      if (!sameConnection(provider, screenProvider(now))) return this.send(question, again);
      this.checked = key;
      if (status && (status.state === 'offline' || status.state === 'unauthorized')) {
        this.checked = null;
        return this.fail(mode, question, describe(status), status.message ?? t('The server did not answer.'), status.code);
      }
    }
    const target = describe(status);
    // The server's list can name another model than before, one that runs somewhere else.
    if (mustAsk(target)) return;
    const choices = (status?.models ?? []).filter((m) => m.vision === true && m.id !== target.model).map((m) => m.id);
    if (target.vision === false) return this.set({ ...this.state, phase: 'no-vision', target, choices, message: null });

    const thread = this.threads[mode];
    const previous = thread.filter((x) => x.status === 'done').map((x) => ({ question: x.question, answer: splitThinking(x.text).answer }));
    const turn: ScreenTurn = { id: `screen-${this.deps.newId()}`, question, text: '', reasoning: false, status: 'waiting' };
    thread.push(turn);
    this.running = turn.id;
    const show = () => {
      // The user may have gone to the other mode, or this thread was started again.
      if (session === this.session && mode === this.state.mode && this.threads[mode] === thread) this.set({ ...this.state, phase: 'answer', target, message: null, turns: thread.map((x) => ({ ...x })) });
    };
    show();
    const result = await this.deps.ask(
      {
        requestId: turn.id,
        providerId: provider.id,
        model: target.model,
        messages: screenMessages({ mode, language: this.deps.language(), picture: this.picture, ...(question ? { previous, question } : {}) }),
        // The connection's own system prompt is for chats; here it would undo the short form.
        params: { systemPrompt: '' },
        // What was checked above is checked once more where the request leaves (ai/client.ts).
        onlyTo: serverOrigin(provider.baseUrl) ?? '',
      },
      (event) => {
        if (session !== this.session) return;
        if (event.type === 'delta') {
          turn.text += event.text;
          turn.status = 'writing';
        } else if (event.type === 'reasoning') turn.reasoning = true;
        else return;
        show();
      },
    );
    if (this.running === turn.id) this.running = null;
    if (session !== this.session) return;
    if (result.error?.code === 'server-changed' && !again) {
      thread.splice(thread.indexOf(turn), 1);
      this.checked = null;
      if (mine !== this.sends) return;
      this.set({ ...this.state, turns: thread.map((x) => ({ ...x })) });
      await this.send(question, true);
      return;
    }
    turn.text = result.text;
    if (result.stats) turn.stats = result.stats;
    const { answer } = splitThinking(result.text);
    if (result.error?.code === 'no-vision' || (!result.error && !result.cancelled && saysNoPicture(answer))) {
      thread.splice(thread.indexOf(turn), 1);
      if (mode === this.state.mode && this.threads[mode] === thread) this.set({ ...this.state, phase: 'no-vision', target: { ...target, vision: false }, choices, turns: [], message: null });
      return;
    }
    if (result.error) {
      turn.status = 'error';
      turn.error = result.error.message;
      turn.code = result.error.code as ScreenTurn['code'];
    } else if (result.cancelled) turn.status = 'stopped';
    else if (!answer.trim()) {
      turn.status = 'error';
      turn.error = t('The model thought about it but wrote no answer. Try again, or raise its token limit in Settings → AI assistant.');
    } else turn.status = 'done';
    show();
  }

  private fail(mode: ScreenMode, question: string, target: ScreenTarget, message: string, code?: ScreenTurn['code']): void {
    const thread = this.threads[mode];
    thread.push({ id: `screen-${this.deps.newId()}`, question, text: '', reasoning: false, status: 'error', error: message, ...(code ? { code } : {}) });
    this.set({ ...this.state, phase: 'answer', target, message: null, turns: thread.map((x) => ({ ...x })) });
  }
}
