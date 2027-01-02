/** The parts of Node's EventEmitter that Aether's logic and the Electron stand-ins use. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- listeners take what their event gives
type Listener = (...args: any[]) => void;

export class EventEmitter {
  private readonly all = new Map<string, { fn: Listener; once: boolean }[]>();

  on(event: string, fn: Listener): this {
    this.all.set(event, [...(this.all.get(event) ?? []), { fn, once: false }]);
    return this;
  }
  once(event: string, fn: Listener): this {
    this.all.set(event, [...(this.all.get(event) ?? []), { fn, once: true }]);
    return this;
  }
  addListener(event: string, fn: Listener): this {
    return this.on(event, fn);
  }
  off(event: string, fn: Listener): this {
    const list = this.all.get(event) ?? [];
    const at = list.findIndex((l) => l.fn === fn);
    if (at >= 0) this.all.set(event, list.filter((_l, i) => i !== at));
    return this;
  }
  removeListener(event: string, fn: Listener): this {
    return this.off(event, fn);
  }
  removeAllListeners(event?: string): this {
    if (event === undefined) this.all.clear();
    else this.all.delete(event);
    return this;
  }
  listenerCount(event: string): number {
    return this.all.get(event)?.length ?? 0;
  }
  emit(event: string, ...args: unknown[]): boolean {
    const list = this.all.get(event) ?? [];
    for (const l of list) {
      if (l.once) this.off(event, l.fn);
      try {
        l.fn(...args);
      } catch (error) {
        // One listener that fails must not keep the others from hearing about it.
        console.error(`[event ${event}]`, error);
      }
    }
    return list.length > 0;
  }
}

export default EventEmitter;
