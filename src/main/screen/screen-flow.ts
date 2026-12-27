/**
 * The steps of the AI Screen Assistant, without any Electron import so every one of them is
 * unit-tested: take one picture, let the user look at it and leave things out, ask, show.
 *
 * The rules that protect the user are here and not in the window's page:
 *  - nothing happens while the assistant is off, also when it is turned off halfway;
 *  - one picture for each press of the shortcut (or of "New picture"), never a series, and never
 *    of another monitor than the one the user chose;
 *  - no model gets the picture, not even one on this computer, before the user saw it and pressed
 *    Send; what they cut away or hid is removed from the picture itself, and the whole one is wiped;
 *  - that consent is for this picture, this connection and its exact address, and ends when any
 *    of them changes;
 *  - the picture stays in this object's memory, is overwritten when the window closes, and is
 *    written to disk only through `keep`, which acts only when the user turned that on.
 */
import { splitThinking, type AiConnectionStatus } from '@shared/ai';
import { modelCapabilities } from '@shared/ai-capabilities';
import type { AiChatRequest, AiStreamEvent } from '@shared/ipc';
import { serverAddress } from '@shared/network';
import {
  CLOSED_STATE,
  chooseDisplay,
  covers,
  pictureDestination,
  saysNoPicture,
  screenMessages,
  type PictureEdit,
  type ScreenConsent,
  type ScreenDelivery,
  type ScreenDisplay,
  type ScreenMode,
  type ScreenState,
  type ScreenTarget,
  type ScreenTurn,
} from '@shared/screen-ai';
import type { AiProviderConfig, Settings } from '@shared/settings';
import type { AiCompletion } from '../ai/client';

export interface ScreenFlowDeps {
  /** The user turned the assistant on. Asked again after every wait. */
  active: () => boolean;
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
  /** Takes one picture (PNG or JPEG bytes) of one monitor, with the assistant's own window out of the way. */
  capture: (display: ScreenDisplay) => Promise<Buffer>;
  /** A new picture with only what the user left in it, in the size that is sent. */
  edit: (picture: Buffer, edit: PictureEdit) => Buffer;
  /** Keeps the picture on this computer when the user turned that on; says whether it did. */
  keep: (picture: Buffer) => Promise<boolean>;
  lastStatus: (providerId: string) => AiConnectionStatus | null;
  check: (providerId: string) => Promise<AiConnectionStatus>;
  ask: (request: AiChatRequest, onEvent: (event: AiStreamEvent) => void) => Promise<AiCompletion>;
  cancel: (requestId: string) => void;
  chooseModel: (providerId: string, model: string) => void;
  changed: (state: ScreenState) => void;
  newId: () => string;
  now?: () => number;
}

/** Overwrites a picture that is not needed any more; freeing alone would leave it in memory. */
export function wipe(picture: Buffer | null): void {
  picture?.fill(0);
}

export function pictureUrl(picture: Buffer): string {
  return `data:image/${picture[0] === 0x89 ? 'png' : 'jpeg'};base64,${picture.toString('base64')}`;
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

const sameConnection = (a: AiProviderConfig, b: AiProviderConfig | null): boolean => !!b && a.id === b.id && a.kind === b.kind && a.baseUrl === b.baseUrl && a.model === b.model;

export class ScreenFlow {
  private state: ScreenState = CLOSED_STATE;
  /** Counts openings and closings; work of an earlier one is dropped when it comes back. */
  private session = 0;
  private picture: Buffer | null = null;
  private consent: (ScreenConsent & { kind: string }) | null = null;
  /** The question waiting while the user looks at the picture or picks a model. */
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
  /** `chooseModel` changes the settings; that change is not one the user made elsewhere. */
  private choosing = false;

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

  /** The picture as it is now: the whole one before Send, what was sent after it. */
  currentPicture(): Buffer | null {
    return this.picture;
  }

  /** Takes a picture and shows it. Without a monitor, the one chosen in Settings is used. */
  async open(displayId?: number): Promise<void> {
    if (!this.deps.active()) return this.close();
    this.opening = true;
    const mine = this.session + 1;
    try {
      await this.start(displayId);
    } finally {
      if (this.session === mine) this.opening = false;
    }
  }

  private async start(displayId?: number): Promise<void> {
    const mode = this.isOpen ? this.state.mode : this.deps.settings().screenAi.firstMode;
    this.drop();
    const session = this.session;
    /** Closed, opened anew or turned off in the meantime. */
    const over = () => session !== this.session || !this.deps.active();
    const displays = this.deps.displays();
    const base: ScreenState = { ...CLOSED_STATE, mode, picture: this.state.picture, displays: displays.map(({ id, name, width, height, primary }) => ({ id, name, width, height, primary })) };
    if (!displays.length) return this.set({ ...base, phase: 'capture-failed', message: this.deps.t('No monitor was found.') });
    const display = displayId === undefined ? chooseDisplay(displays, this.deps.settings().screenAi, this.deps.cursorDisplay())?.display : displays.find((d) => d.id === displayId);
    // Never another monitor instead: it may show something the user does not want in a picture.
    if (!display) return this.set({ ...base, phase: 'no-monitor' });
    base.display = { id: display.id, name: display.name, index: displays.indexOf(display) + 1 };
    if (!this.deps.mayCapture()) {
      await this.deps.requestAccess().catch(() => undefined);
      if (over()) return this.abandon(session);
      return this.set({ ...base, phase: 'permission' });
    }
    let shot: Buffer;
    try {
      shot = await this.deps.capture(display);
    } catch (error) {
      if (over()) return this.abandon(session);
      return this.set({ ...base, phase: 'capture-failed', message: error instanceof Error ? error.message : String(error) });
    }
    if (over()) {
      wipe(shot);
      return this.abandon(session);
    }
    this.opening = false;
    this.picture = shot;
    this.state = { ...base, takenAt: (this.deps.now ?? Date.now)(), picture: base.picture + 1 };
    await this.review('');
  }

  /** Turned off while something was being waited for: closed, unless a newer opening took over. */
  private abandon(session: number): void {
    if (session === this.session) this.close();
  }

  /** Stops everything and forgets the picture and the answers. */
  close(): void {
    const something = this.isOpen || this.opening || !!this.picture;
    this.drop();
    this.opening = false;
    if (something) this.set({ ...CLOSED_STATE, picture: this.state.picture });
  }

  private describe(provider: AiProviderConfig, status: AiConnectionStatus | null): ScreenTarget {
    const model = screenModel(this.deps.settings(), provider, status);
    const { vision } = modelCapabilities(status, model);
    const { address, network } = pictureDestination(provider.baseUrl, model);
    return { providerId: provider.id, name: provider.name, address: address ?? '', network, model, ...(vision !== undefined ? { vision } : {}) };
  }

  /** Shows the picture and where it would go. Nothing leaves before `confirm`. */
  private async review(question: string, moved = false): Promise<void> {
    this.pendingQuestion = question;
    const provider = screenProvider(this.deps.settings());
    if (!provider) return this.set({ ...this.state, phase: 'no-connection', target: null });
    const target = this.describe(provider, this.deps.lastStatus(provider.id));
    this.set({ ...this.state, phase: 'review', target, moved, message: null });
    // A server on this computer can be asked now what its model reads; that sends nothing of the
    // picture. Any other server hears from Aether only after Send.
    if (target.network !== 'this-device') return;
    const session = this.session;
    const mine = ++this.sends;
    const status = await this.deps.check(provider.id).catch(() => null);
    if (session !== this.session || mine !== this.sends || this.state.phase !== 'review') return;
    if (!sameConnection(provider, screenProvider(this.deps.settings()))) return this.review(question, true);
    if (!status || status.state === 'offline' || status.state === 'unauthorized') return;
    this.checked = `${provider.id}|${provider.baseUrl}`;
    const now = this.describe(provider, status);
    if (now.vision === false) this.set({ ...this.state, phase: 'no-vision', target: now, choices: this.choices(status, now.model) });
    else this.set({ ...this.state, target: now, moved: moved || now.address !== target.address });
  }

  private choices(status: AiConnectionStatus | null, model: string): string[] {
    return (status?.models ?? []).filter((m) => m.vision === true && m.id !== model).map((m) => m.id);
  }

  /**
   * Send, pressed under the picture: what to leave out, and the address the window showed. When
   * the connection leads elsewhere by now, the user is shown that and asked again.
   */
  async confirm(edit: PictureEdit, address: string, picture = this.state.picture): Promise<void> {
    const provider = screenProvider(this.deps.settings());
    if (this.state.phase !== 'review' || !this.picture || !this.deps.active()) return;
    // Pressed under an earlier picture, just before this one was shown: this one was not looked over.
    if (picture !== this.state.picture) return;
    const target = provider ? this.describe(provider, this.deps.lastStatus(provider.id)) : null;
    if (!provider || !target?.address || target.address !== address) return this.review(this.pendingQuestion, true);
    let sent: Buffer;
    try {
      sent = this.deps.edit(this.picture, edit);
    } catch (error) {
      return this.set({ ...this.state, message: error instanceof Error ? error.message : String(error) });
    }
    if (sent !== this.picture) wipe(this.picture);
    this.picture = sent;
    this.consent = { providerId: provider.id, address, kind: provider.kind };
    // Answers so far may tell what was just hidden, and may come from another server than this one.
    this.threads.answers = [];
    this.threads.explain = [];
    this.set({ ...this.state, picture: this.state.picture + 1, moved: false, message: null });
    const session = this.session;
    // A copy, because this one is wiped when the window closes.
    const copy = Buffer.from(sent);
    void this.deps
      .keep(copy)
      .then(
        (kept) => {
          if (kept && session === this.session) this.set({ ...this.state, kept });
        },
        () => {
          // The user counts on the copy, so a full disk or a missing folder is said.
          if (session === this.session) this.set({ ...this.state, kept: 'failed' });
        },
      )
      .finally(() => wipe(copy));
    await this.send(this.pendingQuestion);
  }

  /**
   * A connection, its key or the choice of it changed. Consent given for the earlier one ends:
   * a request that still waits or runs is stopped, and the next one asks first.
   */
  connectionChanged(keyOf?: string): void {
    if (!this.isOpen || this.choosing || !this.picture) return;
    const provider = screenProvider(this.deps.settings());
    const target = provider ? this.describe(provider, this.deps.lastStatus(provider.id)) : null;
    const holds = !!target && !!provider && keyOf !== provider.id && covers(this.consent, target) && this.consent?.kind === provider.kind;
    const { phase } = this.state;
    if (this.consent && !holds) {
      this.consent = null;
      this.checked = null;
      if (phase !== 'working') this.stop();
    }
    const elsewhere = !target || target.address !== this.state.target?.address || target.providerId !== this.state.target.providerId;
    if (phase === 'review' || phase === 'no-connection') void this.review(this.pendingQuestion, phase === 'review' && elsewhere);
    else if (phase === 'no-vision' && (elsewhere || target.model !== this.state.target?.model)) void this.proceed();
    else if (phase === 'working' && !holds) {
      // Nothing was sent yet: back to the picture, with the new address.
      this.stop();
      this.sends++;
      this.preparing = 0;
      void this.review(this.pendingQuestion, true);
    }
  }

  /** On with the question, or first to the picture when the user has not agreed to this server. */
  private async proceed(): Promise<void> {
    const provider = screenProvider(this.deps.settings());
    if (provider && covers(this.consent, this.describe(provider, this.deps.lastStatus(provider.id)))) await this.send(this.pendingQuestion);
    else await this.review(this.pendingQuestion);
  }

  /** Uses another model of the same server for pictures of the screen, from now on. */
  async useModel(model: string): Promise<void> {
    const target = this.state.target;
    if (this.state.phase !== 'no-vision' || !target || !this.state.choices.includes(model)) return;
    this.choosing = true;
    try {
      this.deps.chooseModel(target.providerId, model);
    } finally {
      this.choosing = false;
    }
    this.threads.answers = [];
    this.threads.explain = [];
    await this.proceed();
  }

  /** Explanations or short answers. An answer already written for this picture is shown again. */
  async setMode(mode: ScreenMode): Promise<void> {
    if (mode === this.state.mode || !this.isOpen) return;
    const { phase } = this.state;
    if (phase === 'answer' || phase === 'working') {
      this.stop();
      // Whatever was being prepared was for the other mode.
      this.sends++;
      this.preparing = 0;
    }
    this.pendingQuestion = '';
    const thread = this.threads[mode];
    const ready = thread[0]?.status === 'done';
    if (!ready) this.threads[mode] = [];
    this.set({ ...this.state, mode, phase: ready ? 'answer' : phase, turns: ready ? thread.map((x) => ({ ...x })) : [] });
    if (!ready && this.picture && (phase === 'answer' || phase === 'working')) await this.send('');
  }

  /** There is an answer to ask about, and none is being written. */
  get canAsk(): boolean {
    return this.state.phase === 'answer' && !this.busy && !!this.picture && this.threads[this.state.mode][0]?.status === 'done';
  }

  /** A question about the same picture. */
  async ask(question: string): Promise<void> {
    const text = question.trim();
    if (!text || !this.canAsk) return;
    await this.send(text);
  }

  /** Tries the last step again: the answer that failed, or the whole thing when there is no picture. */
  async retry(): Promise<void> {
    if (!this.isOpen || this.busy || this.state.phase === 'review') return;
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
    wipe(this.picture);
    this.picture = null;
    this.consent = null;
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
   * Notes where the picture is. What a server has (or may have) stays noted, whatever becomes of
   * later requests to it; other servers that got the picture are listed next to the current one.
   */
  private deliver(status: ScreenDelivery['status'], target: ScreenTarget): void {
    const arrived = (d: ScreenDelivery | null) => d?.status === 'sent' || d?.status === 'maybe';
    const { delivery, earlier } = this.state;
    const known = [...earlier, ...(delivery ? [delivery] : [])];
    const before = known.find((d) => d.address === target.address) ?? null;
    const next = before && (before.status === status || before.status === 'sent' || (before.status === 'maybe' && status !== 'sent')) ? before : { status, address: target.address, network: target.network, at: (this.deps.now ?? Date.now)() };
    this.state = { ...this.state, delivery: next, earlier: known.filter((d) => d.address !== target.address && arrived(d)) };
  }

  /**
   * Every request goes through here, so none skips a check: the connection, the user's consent
   * for its exact address, and whether the model can read pictures at all.
   */
  private async send(question: string, again = false): Promise<void> {
    const session = this.session;
    const mine = ++this.sends;
    const mode = this.state.mode;
    const { t } = this.deps;
    const provider = screenProvider(this.deps.settings());
    this.pendingQuestion = question;
    if (!this.picture || !this.deps.active()) return;
    if (!provider) return this.set({ ...this.state, phase: 'no-connection', target: null });
    if (!covers(this.consent, this.describe(provider, this.deps.lastStatus(provider.id)))) return this.review(question, true);

    // Ask the server which models it has now (LM Studio may have loaded another one).
    let status = this.deps.lastStatus(provider.id);
    const key = `${provider.id}|${provider.baseUrl}`;
    if (this.checked !== key) {
      this.preparing = mine;
      if (!question) this.set({ ...this.state, phase: 'working', target: this.describe(provider, status), message: null });
      else {
        const waiting: ScreenTurn = { id: `screen-${this.deps.newId()}`, question, text: '', reasoning: false, status: 'waiting' };
        this.set({ ...this.state, phase: 'answer', message: null, turns: [...this.threads[mode].map((x) => ({ ...x })), waiting] });
      }
      status = await this.deps.check(provider.id).catch(() => null);
      if (session !== this.session || mine !== this.sends) return;
      this.preparing = 0;
      // Another connection or address by now: everything is looked at again, also the consent.
      if (!sameConnection(provider, screenProvider(this.deps.settings()))) return this.send(question, again);
      this.checked = key;
      if (status && (status.state === 'offline' || status.state === 'unauthorized')) {
        this.checked = null;
        const target = this.describe(provider, status);
        this.deliver('failed', target);
        return this.fail(mode, question, target, status.message ?? t('The server did not answer.'), status.code);
      }
    }
    const target = this.describe(provider, status);
    // The server's list can name another model than before, one that runs somewhere else.
    if (!covers(this.consent, target)) return this.review(question, true);
    const choices = this.choices(status, target.model);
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
    /** It is not in the queue any more. */
    let left = false;
    const result = await this.deps.ask(
      {
        requestId: turn.id,
        providerId: provider.id,
        model: target.model,
        messages: screenMessages({ mode, language: this.deps.language(), picture: pictureUrl(this.picture), ...(question ? { previous, question } : {}) }),
        // The connection's own system prompt is for chats; here it would undo the short form.
        params: { systemPrompt: '' },
        // What was checked above is checked once more where the request leaves (ai/client.ts).
        onlyTo: serverAddress(provider.baseUrl) ?? '',
      },
      (event) => {
        if (event.type === 'started') left = true;
        if (session !== this.session) return;
        if (event.type === 'queued') this.deliver('queued', target);
        else if (event.type === 'started') this.deliver('sending', target);
        else if (event.type === 'received') this.deliver('sent', target);
        else if (event.type === 'delta') {
          this.deliver('sent', target);
          turn.text += event.text;
          turn.status = 'writing';
        } else if (event.type === 'reasoning') {
          this.deliver('sent', target);
          turn.reasoning = true;
        } else return;
        show();
      },
    );
    if (this.running === turn.id) this.running = null;
    if (session !== this.session) return;
    if (result.error?.code === 'server-changed' && !again) {
      thread.splice(thread.indexOf(turn), 1);
      this.checked = null;
      this.deliver('not-sent', target);
      if (mine !== this.sends) return;
      this.set({ ...this.state, turns: thread.map((x) => ({ ...x })) });
      await this.send(question, true);
      return;
    }
    if (left && !result.error?.neverSent) this.deliver('maybe', target);
    // A request that a newer one replaced says nothing about where the newer one is.
    else if (mine === this.sends) this.deliver(result.error ? 'failed' : 'not-sent', target);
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
