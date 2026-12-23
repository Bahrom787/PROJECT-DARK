/**
 * Keeps quick settings changes from a page in order and from overwriting each other (Aether 2.3).
 *
 * A slider sends a change on every step, and a page can send a patch and replace a section a few
 * milliseconds apart. Before 2.3 every change went to the main process on its own and the page
 * showed the reply of each one; a page that built its next change from what it rendered last
 * could then send back an older value. Here:
 *
 * - one change at a time goes to the main process, in the order they were made;
 * - changes made while one is on its way are merged into the next one (later values win);
 * - the page sees its own changes at once (on top of the latest settings from the main process),
 *   so a control never jumps back to an older value while the user drags it;
 * - settings that arrive from elsewhere (another window, a mode switch) are shown with the
 *   changes still waiting applied on top, so neither side is lost.
 */
import { deepMerge, type SettingsPatch } from './settings';

export type QueuedOp<S> = { kind: 'patch'; patch: SettingsPatch } | { kind: 'replace'; key: keyof S & string; value: unknown };

interface Entry<S> {
  op: QueuedOp<S>;
  waiters: { resolve: () => void; reject: (e: unknown) => void }[];
}

export interface SettingsQueueDeps<S> {
  /** Sends one change to the main process; resolves to the settings it saved. */
  send: (op: QueuedOp<S>) => Promise<S>;
  /** Applies one change locally; throws when the result would be invalid. */
  apply: (settings: S, op: QueuedOp<S>) => S;
  /** What the page shows. */
  publish: (settings: S) => void;
}

export class SettingsQueue<S> {
  /** The latest settings the main process confirmed or broadcast. */
  private base: S | null = null;
  private inFlight: Entry<S> | null = null;
  private queue: Entry<S>[] = [];

  constructor(private readonly deps: SettingsQueueDeps<S>) {}

  /** Settings from the main process (a broadcast or the first read). */
  received(settings: S): void {
    this.base = settings;
    this.deps.publish(this.view());
  }

  /** True while changes made here have not been saved yet. */
  get busy(): boolean {
    return this.inFlight !== null || this.queue.length > 0;
  }

  patch(patch: SettingsPatch): Promise<void> {
    return this.push({ kind: 'patch', patch });
  }

  replace(key: keyof S & string, value: unknown): Promise<void> {
    return this.push({ kind: 'replace', key, value });
  }

  private push(op: QueuedOp<S>): Promise<void> {
    // An invalid change is refused here, before it can hold up or spoil the ones after it.
    if (this.base !== null) {
      try {
        this.deps.apply(this.view(), op);
      } catch (e) {
        return Promise.reject(e);
      }
    }
    return new Promise<void>((resolve, reject) => {
      const last = this.queue[this.queue.length - 1];
      if (last && last.op.kind === 'patch' && op.kind === 'patch') {
        last.op = { kind: 'patch', patch: mergePatches(last.op.patch, op.patch) };
        last.waiters.push({ resolve, reject });
      } else if (last && last.op.kind === 'replace' && op.kind === 'replace' && last.op.key === op.key) {
        last.op = op;
        last.waiters.push({ resolve, reject });
      } else {
        this.queue.push({ op, waiters: [{ resolve, reject }] });
      }
      if (this.base !== null) this.deps.publish(this.view());
      this.next();
    });
  }

  /** The base with every change not yet saved applied on top. */
  private view(): S {
    let s = this.base as S;
    for (const entry of [...(this.inFlight ? [this.inFlight] : []), ...this.queue]) {
      try {
        s = this.deps.apply(s, entry.op);
      } catch {
        // A change that no longer fits (the base changed under it) is shown as the base has it.
      }
    }
    return s;
  }

  private next(): void {
    if (this.inFlight || this.queue.length === 0) return;
    const entry = this.queue.shift()!;
    this.inFlight = entry;
    this.deps.send(entry.op).then(
      (saved) => {
        this.inFlight = null;
        this.base = saved;
        this.deps.publish(this.view());
        for (const w of entry.waiters) w.resolve();
        this.next();
      },
      (error: unknown) => {
        this.inFlight = null;
        if (this.base !== null) this.deps.publish(this.view());
        for (const w of entry.waiters) w.reject(error);
        this.next();
      },
    );
  }
}

/** Two patches as one: later values win, nested objects merge, arrays are replaced. */
export function mergePatches(a: SettingsPatch, b: SettingsPatch): SettingsPatch {
  return deepMerge(a, b);
}
