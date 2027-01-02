/**
 * Runs in the page's own world. On Aether's pages it makes window.aether, the same bridge the
 * desktop's preload makes (src/preload/bridge.ts); on every other page it leaves at once. The
 * messages go through ./host.ts, which lives in a world of its own that pages cannot reach.
 */
import { HUD_CHANNELS, HUD_EVENTS, INTERNAL_CHANNELS, INTERNAL_EVENTS, PANEL_CHANNELS, PANEL_EVENTS, SCREEN_CHANNELS, SCREEN_EVENTS, UI_CHANNELS, UI_EVENTS, type AetherBridge } from '@shared/ipc';
import { bridgeKindFor } from '@shared/url';

const KINDS: Record<string, [readonly string[], readonly string[]]> = {
  ui: [UI_CHANNELS, UI_EVENTS],
  internal: [INTERNAL_CHANNELS, INTERNAL_EVENTS],
  panel: [PANEL_CHANNELS, PANEL_EVENTS],
  hud: [HUD_CHANNELS, HUD_EVENTS],
  screen: [SCREEN_CHANNELS, SCREEN_EVENTS],
};

function expose(kind: string): void {
  const [channels, events] = KINDS[kind]!;
  const waiting = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  let next = 1;
  const tell = (message: unknown) => document.dispatchEvent(new CustomEvent('aether-out', { detail: JSON.stringify(message) }));
  document.addEventListener('aether-in', (e) => {
    const m = JSON.parse((e as CustomEvent<string>).detail) as { call?: string; result?: string; error?: string; channel?: string; payload?: string };
    if (m.call) {
      const entry = waiting.get(m.call);
      waiting.delete(m.call);
      if (m.error !== undefined) entry?.reject(new Error(m.error));
      else entry?.resolve(JSON.parse(m.result ?? 'null'));
      return;
    }
    const payload = JSON.parse(m.payload ?? 'null') as unknown;
    for (const listener of [...(listeners.get(m.channel ?? '') ?? [])]) listener(payload);
  });
  const listen = (channel: string, listener: (payload: unknown) => void) => {
    const set = listeners.get(channel) ?? new Set();
    listeners.set(channel, set);
    set.add(listener);
    return () => void set.delete(listener);
  };
  const bridge = {
    invoke(channel: string, ...args: unknown[]) {
      if (!channels.includes(channel)) return Promise.reject(new Error(`Channel not allowed: ${channel}`));
      if (kind === 'ui' && channel === 'views:overlay') {
        // The interface lies above the pages here, so they need not be hidden: it only takes the touches.
        tell({ cover: args[0] === true });
        return Promise.resolve(null);
      }
      return new Promise((resolve, reject) => {
        const call = String(next++);
        waiting.set(call, { resolve, reject });
        tell({ call, channel: `aether:${channel}`, args: JSON.stringify(args.map((a) => a ?? null)) });
      });
    },
    on(event: string, listener: (payload: unknown) => void) {
      if (!events.includes(event)) throw new Error(`Event not allowed: ${event}`);
      return listen(`aether-event:${event}`, listener);
    },
    platform: 'ios',
  };
  Object.defineProperty(window, 'aether', { value: Object.freeze(bridge as unknown as AetherBridge) });
  if (kind === 'ui') Object.defineProperty(window, 'aetherPhone', { value: Object.freeze({ post: (name: string, args: unknown = {}) => tell({ phone: name, args }), on: (listener: (m: unknown) => void) => listen('phone', listener) }) });
}

/** Copying, which WebKit offers only to pages it calls secure. */
function copying(): void {
  const writeText = (text: string) => {
    document.dispatchEvent(new CustomEvent('aether-out', { detail: JSON.stringify({ copy: String(text) }) }));
    return Promise.resolve();
  };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
}

if (location.protocol === 'aether:' && window.top === window) {
  const kind = location.hostname === 'ui' ? 'ui' : bridgeKindFor(location.href);
  copying();
  if (kind) expose(kind);
}
