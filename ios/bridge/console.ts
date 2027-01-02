/* eslint-disable no-console -- this is the console of a page */
/** Passes on what a page writes to its console. Added to pages only after Dev Studio was opened. */
for (const [name, level] of [['warn', 'warning'], ['error', 'error']] as const) {
  const original = console[name];
  console[name] = (...args: unknown[]) => {
    try {
      const text = args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
      const at = /(https?:[^\s)]+):(\d+):\d+/.exec(new Error().stack?.split('\n').slice(1).join('\n') ?? '');
      document.dispatchEvent(new CustomEvent('aether-console', { detail: JSON.stringify([level, text.slice(0, 4000), at?.[1] ?? location.href, Number(at?.[2] ?? 0)]) }));
    } catch {
      // What cannot be shown must not break the page.
    }
    original.apply(console, args);
  };
}
