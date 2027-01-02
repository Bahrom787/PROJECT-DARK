/**
 * Runs in every page in a world of its own: pages share the document with it, but not its
 * variables or its way to the app. It passes on the messages of Aether's own pages, and tells
 * the app what WKWebView does not: the page's icons, what plays, and what is under a finger.
 */
interface Native {
  webkit: { messageHandlers: { aether: { postMessage: (message: unknown) => void } } };
}
const native = (message: Record<string, unknown>) => (window as unknown as Native).webkit.messageHandlers.aether.postMessage(JSON.stringify(message));
const isTop = window.top === window;
const own = location.protocol === 'aether:';
const host = globalThis as unknown as Record<string, unknown>;

// ---------------- Aether's own pages ----------------
if (own && isTop) {
  // The app checks the address of the asking frame again for each message.
  document.addEventListener('aether-out', (e) => native({ type: 'bridge', message: (e as CustomEvent<string>).detail }));
  host['aetherIn'] = (json: string) => void document.dispatchEvent(new CustomEvent('aether-in', { detail: json }));
}

// ---------------- icons ----------------
if (isTop && !own) {
  let last = '';
  const icons = () => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon" i], link[rel="apple-touch-icon" i]')];
    // A small sharp one is enough; the touch icon is the last resort.
    const list = links.filter((l) => l.href && l.rel.toLowerCase() !== 'mask-icon').sort((a, b) => Number(/apple/i.test(a.rel)) - Number(/apple/i.test(b.rel))).map((l) => l.href.slice(0, 100_000));
    if (!list.length && /^https?:/.test(location.protocol)) list.push(`${location.origin}/favicon.ico`);
    const key = list[0] ?? '';
    if (key === last) return;
    last = key;
    native({ type: 'favicon', icons: list.slice(0, 4) });
  };
  const watch = () => {
    icons();
    if (document.head) new MutationObserver(icons).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'rel'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true });
  else watch();
}

// ---------------- sound and video ----------------
if (!own) {
  const frame = Math.random().toString(36).slice(2);
  const playing = new Set<HTMLMediaElement>();
  let sent = '';
  const report = () => {
    for (const m of playing) if (m.paused || m.ended || !m.isConnected) playing.delete(m);
    const state = { playing: playing.size > 0, audible: [...playing].some((m) => !m.muted && m.volume > 0) };
    const key = JSON.stringify(state);
    if (key === sent) return;
    sent = key;
    native({ type: 'media', frame, ...state });
  };
  for (const name of ['playing', 'pause', 'ended', 'emptied', 'volumechange']) {
    document.addEventListener(
      name,
      (e) => {
        const media = e.target;
        if (!(media instanceof HTMLMediaElement)) return;
        if (name === 'playing') {
          if (host['aetherMuted']) media.muted = true;
          playing.add(media);
        }
        report();
      },
      true,
    );
  }
  host['aetherMute'] = (on: boolean) => {
    host['aetherMuted'] = on;
    for (const m of document.querySelectorAll<HTMLMediaElement>('video, audio')) m.muted = on;
    report();
  };
}

// ---------------- what is under the finger ----------------
if (!own) {
  let touched: Record<string, unknown> = {};
  document.addEventListener(
    'touchstart',
    (e) => {
      const at = e.composedPath()[0] as Element | undefined;
      const t = e.touches[0];
      if (!at || !t || !(at instanceof Element)) return;
      const link = at.closest<HTMLAnchorElement>('a[href]');
      const media = at.closest<HTMLMediaElement | HTMLImageElement>('img, video, audio') ?? null;
      touched = {
        x: Math.round(t.clientX),
        y: Math.round(t.clientY),
        linkURL: link ? String(link.href) : '',
        linkText: link ? link.innerText.trim().slice(0, 500) : '',
        mediaType: media ? media.tagName.toLowerCase().replace('img', 'image') : 'none',
        srcURL: media ? String(media.currentSrc || media.src || '').slice(0, 100_000) : '',
      };
    },
    { capture: true, passive: true },
  );
  host['aetherTouched'] = () => {
    const selection = String(window.getSelection() ?? '');
    return JSON.stringify({ x: 0, y: 0, linkURL: '', linkText: '', mediaType: 'none', srcURL: '', ...touched, selectionText: selection.slice(0, 200_000), pageURL: location.href });
  };
}

// ---------------- errors, for Dev Studio ----------------
if (!own && isTop) {
  let count = 0;
  const say = (level: string, message: unknown, source: unknown, line: unknown) => {
    // A page that fails all the time must not keep the app busy.
    if (count++ < 300) native({ type: 'console', level, message: String(message).slice(0, 4000), source: String(source ?? '').slice(0, 500), line: Number(line) || 0 });
  };
  window.addEventListener('error', (e) => (e.message ? say('error', e.message, e.filename, e.lineno) : e.target instanceof Element ? say('error', `Failed to load: ${(e.target as HTMLImageElement).src || (e.target as HTMLLinkElement).href || e.target.tagName}`, location.href, 0) : undefined), true);
  window.addEventListener('unhandledrejection', (e) => say('error', `Unhandled rejection: ${String(e.reason)}`, location.href, 0));
  document.addEventListener('securitypolicyviolation', (e) => say('error', `Blocked by the page's content policy: ${e.blockedURI} (${e.violatedDirective})`, e.sourceFile, e.lineNumber));
  // Sent by ./console.ts, which is only in the page while Dev Studio is in use.
  document.addEventListener('aether-console', (e) => {
    const [level, message, source, line] = JSON.parse((e as CustomEvent<string>).detail) as unknown[];
    if (level === 'warning' || level === 'error') say(level, message, source, line);
  });
}
