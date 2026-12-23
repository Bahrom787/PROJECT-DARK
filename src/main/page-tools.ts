/**
 * Developer Mode helpers. Everything here works through public Electron/Chromium APIs on the
 * tab's own WebContents: scripts run in an isolated world (the page cannot see or tamper with
 * them) and nothing weakens the page's security settings.
 */
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
/** Largest PDF that is read, in bytes (pdf-text.ts loads PDF.js only when a PDF is read). */
const MAX_PDF_BYTES = 30 * 1024 * 1024;
import { app, nativeImage, type WebContents } from 'electron';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { A11yIssue, MediaAction, MediaInfo, PageInfo, PageMeta, PagePerformance, PaletteColor, VisualDiff } from '@shared/types';
import { diffBitmaps, type Bitmap } from './visual-diff';
import { readLimited } from './read-limited';
import { readerScript, type ExtractResult } from './reader-extract';
import type { TabManager } from './managers/tab-manager';
import type { SessionManager } from './managers/session-manager';
import { hostOf } from '@shared/url';
import { translator, type Translator } from '@shared/i18n';

const ISOLATED_WORLD = 1001;
let readerSource: string | undefined;

async function runIsolated<T>(wc: WebContents, code: string): Promise<T> {
  return (await wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code }], false)) as T;
}

/** Picks the page's main player: the one playing, else the longest. Shared by both scripts. */
const PICK_MEDIA = `
  const els = [...document.querySelectorAll('video, audio')];
  const media = els.find((e) => !e.paused && !e.ended) || els.slice().sort((a, b) => (Number.isFinite(b.duration) ? b.duration : 0) - (Number.isFinite(a.duration) ? a.duration : 0))[0] || null;
`;

const MEDIA_INFO_SCRIPT = `(() => {
  ${PICK_MEDIA}
  if (!media) return null;
  const ms = navigator.mediaSession;
  const md = ms && ms.metadata;
  const art = md && md.artwork && md.artwork.length ? String(md.artwork[md.artwork.length - 1].src || '') : '';
  return {
    title: String((md && md.title) || document.title || ''),
    artist: md && md.artist ? String(md.artist) : null,
    album: md && md.album ? String(md.album) : null,
    artwork: art.startsWith('https://') ? art : null,
    playing: !media.paused && !media.ended,
    hasVideo: media.tagName === 'VIDEO',
    volume: media.volume,
    currentTime: media.currentTime,
    duration: Number.isFinite(media.duration) ? media.duration : null,
    canPip: media.tagName === 'VIDEO' && !!document.pictureInPictureEnabled && !media.disablePictureInPicture,
    inPip: !!document.pictureInPictureElement,
    sessionState: ms ? ms.playbackState : 'none',
  };
})()`;

function mediaControlScript(action: string, value: number): string {
  return `(async () => {
    ${PICK_MEDIA}
    if (!media) return false;
    const action = ${JSON.stringify(action)};
    const value = ${JSON.stringify(value)};
    if (action === 'play') await media.play();
    else if (action === 'pause') media.pause();
    else if (action === 'seek') media.currentTime = Math.max(0, Math.min(value, Number.isFinite(media.duration) ? media.duration : value));
    else if (action === 'volume') media.volume = Math.max(0, Math.min(1, value));
    else if (action === 'pip') {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (media.tagName === 'VIDEO' && document.pictureInPictureEnabled && !media.disablePictureInPicture) await media.requestPictureInPicture();
      else return false;
    }
    return true;
  })()`;
}

const PAGE_META_SCRIPT = `(() => {
  const meta = (name) => document.querySelector('meta[name="' + name + '"]')?.getAttribute('content') ?? null;
  const nav = performance.getEntriesByType('navigation')[0];
  const timing = nav ? {
    dns: Math.round(nav.domainLookupEnd - nav.domainLookupStart),
    connect: Math.round(nav.connectEnd - nav.connectStart),
    ttfb: Math.round(nav.responseStart - nav.requestStart),
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
    load: Math.round(nav.loadEventEnd),
    transferSize: nav.transferSize,
  } : null;
  const cut = (v, n) => (v == null ? null : String(v).slice(0, n));
  const social = [];
  document.querySelectorAll('meta[property^="og:"], meta[property^="article:"], meta[name^="twitter:"], meta[property^="twitter:"]').forEach((m) => {
    if (social.length < 40) social.push({ key: cut(m.getAttribute('property') || m.getAttribute('name'), 80), value: cut(m.getAttribute('content') || '', 500) });
  });
  const href = (sel) => { const el = document.querySelector(sel); return el ? cut(el.href, 500) : null; };
  const icons = [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].slice(0, 8).map((l) => cut(l.href, 500));
  return {
    description: cut(meta('description'), 1000), generator: cut(meta('generator'), 200), viewport: cut(meta('viewport'), 300), lang: document.documentElement.lang || null, timing,
    robots: cut(meta('robots'), 200), themeColor: cut(meta('theme-color'), 50), author: cut(meta('author'), 200), keywords: cut(meta('keywords'), 500),
    canonical: href('link[rel="canonical"]'), manifest: href('link[rel="manifest"]'), icons, social,
  };
})()`;

/** The colours a page actually uses, from computed styles of visible elements. */
export const PALETTE_SCRIPT = `(() => {
  const counts = new Map();
  const hex = (c) => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat);
    if (p.length < 3 || (p[3] !== undefined && p[3] < 0.1)) return null;
    return '#' + p.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  };
  const add = (c, use) => { const h = hex(c); if (!h) return; const e = counts.get(h) || { color: h, count: 0, uses: [] }; e.count++; if (!e.uses.includes(use)) e.uses.push(use); counts.set(h, e); };
  let n = 0;
  for (const el of document.querySelectorAll('body, body *')) {
    if (n++ > 3000) break;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    if ([...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) add(s.color, 'text');
    add(s.backgroundColor, 'background');
    if (parseFloat(s.borderTopWidth) > 0) add(s.borderTopColor, 'border');
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 24);
})()`;

/** Core Web Vitals and resource totals the page has already recorded; nothing is reloaded. */
export const PERF_SCRIPT = `new Promise((resolve) => {
  const result = { lcp: null, cls: 0, fcp: null, domNodes: document.getElementsByTagName('*').length, heapUsed: null, resources: {} };
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  if (paint) result.fcp = Math.round(paint.startTime);
  if (performance.memory) result.heapUsed = performance.memory.usedJSHeapSize;
  for (const r of performance.getEntriesByType('resource')) {
    const k = r.initiatorType || 'other';
    const e = result.resources[k] || (result.resources[k] = { count: 0, bytes: 0, slowest: 0 });
    e.count++; e.bytes += r.transferSize || 0; e.slowest = Math.max(e.slowest, Math.round(r.duration));
  }
  try {
    new PerformanceObserver((list) => { const last = list.getEntries().at(-1); if (last) result.lcp = Math.round(last.startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) result.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  } catch {}
  setTimeout(() => { result.cls = Math.round(result.cls * 1000) / 1000; resolve(result); }, 250);
})`;

/** A small set of WCAG-inspired checks that need no third-party library. */
export const A11Y_SCRIPT = `(() => {
  const issues = [];
  const sel = (el) => {
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 4) {
      let part = node.tagName.toLowerCase();
      if (node.classList.length) part += '.' + [...node.classList].slice(0, 2).map((c) => CSS.escape(c)).join('.');
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ');
  };
  const push = (rule, severity, message, el) => { if (issues.length < 200) issues.push({ rule, severity, message, selector: el ? sel(el) : 'document' }); };
  if (!document.documentElement.lang) push('html-lang', 'error', 'The <html> element has no lang attribute.', document.documentElement);
  if (!document.title.trim()) push('document-title', 'error', 'The page has no <title>.', null);
  document.querySelectorAll('img').forEach((img) => { if (!img.hasAttribute('alt')) push('image-alt', 'error', 'Image without an alt attribute.', img); });
  const named = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title') || el.textContent || '').trim().length > 0 || el.querySelector('img[alt]:not([alt=""]), svg[aria-label]');
  document.querySelectorAll('button, [role="button"], a[href]').forEach((el) => { if (!named(el)) push(el.tagName === 'A' ? 'link-name' : 'button-name', 'error', 'Interactive element without an accessible name.', el); });
  document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea').forEach((el) => {
    const labelled = el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title');
    if (!labelled) push('label', 'error', 'Form field without a label.', el);
  });
  let last = 0;
  document.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => {
    const level = Number(h.tagName[1]);
    if (last && level > last + 1) push('heading-order', 'warning', 'Heading level skipped (h' + last + ' to h' + level + ').', h);
    last = level;
  });
  if (document.querySelectorAll('h1').length === 0) push('page-has-heading-one', 'warning', 'The page has no <h1>.', null);
  const ids = new Map();
  document.querySelectorAll('[id]').forEach((el) => ids.set(el.id, (ids.get(el.id) || 0) + 1));
  for (const [id, count] of ids) if (count > 1) push('duplicate-id', 'warning', 'The id "' + id + '" is used ' + count + ' times.', document.getElementById(id));
  const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map((x) => parseFloat(x)); return p.length >= 3 && (p[3] === undefined || p[3] > 0.9) ? p : null; };
  const bgOf = (el) => { let n = el; while (n) { const c = parse(getComputedStyle(n).backgroundColor); if (c) return c; n = n.parentElement; } return [255, 255, 255]; };
  let checked = 0;
  for (const el of document.querySelectorAll('p, span, a, li, td, button, label, h1, h2, h3, h4')) {
    if (checked > 400) break;
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    checked++;
    const fg = parse(style.color); if (!fg) continue;
    const bg = bgOf(el);
    const l1 = lum(fg[0], fg[1], fg[2]), l2 = lum(bg[0], bg[1], bg[2]);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) push('color-contrast', 'warning', 'Low text contrast (' + ratio.toFixed(2) + ':1).', el);
  }
  return issues;
})()`;

/**
 * The audit runs inside the page in English; its messages are put into the interface
 * language here, by rule, with the page's own values (ids, levels, ratios) kept as they are.
 */
export function localizeA11yIssue(issue: A11yIssue, { t, tp }: Pick<Translator, 't' | 'tp'>): A11yIssue {
  const m = issue.message;
  let message: string | null = null;
  switch (issue.rule) {
    case 'html-lang':
      message = t('The <html> element has no lang attribute.');
      break;
    case 'document-title':
      message = t('The page has no <title>.');
      break;
    case 'image-alt':
      message = t('Image without an alt attribute.');
      break;
    case 'link-name':
    case 'button-name':
      message = t('Interactive element without an accessible name.');
      break;
    case 'label':
      message = t('Form field without a label.');
      break;
    case 'page-has-heading-one':
      message = t('The page has no <h1>.');
      break;
    case 'heading-order': {
      const x = /\(h(\d) to h(\d)\)\.$/.exec(m);
      if (x) message = t('Heading level skipped (h{from} to h{to}).', { from: x[1] ?? '', to: x[2] ?? '' });
      break;
    }
    case 'duplicate-id': {
      const x = /^The id "([\s\S]*)" is used (\d+) times\.$/.exec(m);
      if (x) message = tp(Number(x[2]), 'The id "{id}" is used {n} time.', 'The id "{id}" is used {n} times.', { id: x[1] ?? '' });
      break;
    }
    case 'color-contrast': {
      const x = /\(([\d.]+):1\)\.$/.exec(m);
      if (x) message = t('Low text contrast ({ratio}:1).', { ratio: x[1] ?? '' });
      break;
    }
  }
  return message === null ? issue : { ...issue, message };
}

/** Zoom that makes a width×height screen fit in the tab's area (never enlarges). */
export function fitZoom(width: number, height: number, bounds: { width: number; height: number } | undefined): number {
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return 1;
  return Math.max(0.1, Math.min(1, bounds.width / width, bounds.height / height));
}

const EMPTY_META: PageMeta = {
  description: null,
  generator: null,
  viewport: null,
  lang: null,
  robots: null,
  themeColor: null,
  author: null,
  keywords: null,
  canonical: null,
  manifest: null,
  icons: [],
  social: [],
};

export class PageTools {
  private cssKeys = new Map<string, Set<string>>();
  /** One remembered screenshot per tab for the visual comparison; dropped when the tab closes. */
  private baselines = new Map<string, Bitmap>();

  constructor(
    private readonly tabs: TabManager,
    private readonly sessions: SessionManager,
    /** The interface language at the moment, for messages shown to the user. */
    private readonly tr: () => Translator = () => translator('en'),
  ) {
    tabs.on('placed', (tabId, bounds) => this.refit(tabId, bounds));
    tabs.on('closed', (tabId) => this.forget(tabId));
  }

  private wc(tabId: string): WebContents {
    const wc = this.tabs.webContentsOf(tabId);
    if (!wc) {
      const { t } = this.tr();
      throw new Error(t('The tab is not loaded.'));
    }
    return wc;
  }

  async pageInfo(tabId: string): Promise<PageInfo> {
    const wc = this.wc(tabId);
    const tab = this.tabs.model.getTab(tabId);
    const url = wc.getURL();
    let meta: PageMeta & { timing: Record<string, number> | null } = { ...EMPTY_META, timing: null };
    if (/^https?:|^file:/.test(url)) meta = await runIsolated<typeof meta>(wc, PAGE_META_SCRIPT).catch(() => meta);
    const cookies = /^https?:/.test(url) ? await wc.session.cookies.get({ url }).catch(() => []) : [];
    return {
      url,
      title: wc.getTitle(),
      security: tab?.security ?? 'internal',
      certificate: url.startsWith('https://') ? this.sessions.certificateFor(hostOf(url), tab?.profileId ?? 'default') : null,
      cookies: cookies.length,
      zoom: wc.getZoomFactor(),
      timing: meta.timing,
      meta: {
        description: meta.description,
        generator: meta.generator,
        lang: meta.lang,
        viewport: meta.viewport,
        robots: meta.robots,
        themeColor: meta.themeColor,
        author: meta.author,
        keywords: meta.keywords,
        canonical: meta.canonical,
        manifest: meta.manifest,
        icons: meta.icons,
        social: meta.social,
      },
    };
  }

  async palette(tabId: string): Promise<PaletteColor[]> {
    const wc = this.wc(tabId);
    if (!/^https?:|^file:/.test(wc.getURL())) return [];
    return runIsolated<PaletteColor[]>(wc, PALETTE_SCRIPT);
  }

  async performance(tabId: string): Promise<PagePerformance | null> {
    const wc = this.wc(tabId);
    if (!/^https?:|^file:/.test(wc.getURL())) return null;
    return runIsolated<PagePerformance>(wc, PERF_SCRIPT);
  }

  /** Remembers what the visible area looks like now, for a later comparison. */
  async baseline(tabId: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
    const image = await this.wc(tabId).capturePage();
    if (image.isEmpty()) return null;
    const size = image.getSize();
    this.baselines.set(tabId, { width: size.width, height: size.height, data: new Uint8Array(image.toBitmap()) });
    return { dataUrl: image.resize({ width: Math.min(480, size.width) }).toDataURL(), width: size.width, height: size.height };
  }

  /** Compares the visible area with the remembered one. */
  async compare(tabId: string): Promise<VisualDiff | null> {
    const before = this.baselines.get(tabId);
    if (!before) return null;
    const image = await this.wc(tabId).capturePage();
    if (image.isEmpty()) return null;
    const size = image.getSize();
    const result = diffBitmaps(before, { width: size.width, height: size.height, data: new Uint8Array(image.toBitmap()) });
    const diffImage = nativeImage.createFromBitmap(Buffer.from(result.diff.data), { width: result.width, height: result.height });
    return {
      changedPixels: result.changedPixels,
      changedRatio: result.changedRatio,
      sizeChanged: result.sizeChanged,
      width: result.width,
      height: result.height,
      diffDataUrl: diffImage.resize({ width: Math.min(960, result.width) }).toDataURL(),
      currentDataUrl: image.resize({ width: Math.min(480, size.width) }).toDataURL(),
    };
  }

  forget(tabId: string): void {
    this.baselines.delete(tabId);
    this.cssKeys.delete(tabId);
  }

  async a11y(tabId: string): Promise<A11yIssue[]> {
    const wc = this.wc(tabId);
    if (!/^https?:|^file:/.test(wc.getURL())) return [];
    const issues = await runIsolated<A11yIssue[]>(wc, A11Y_SCRIPT);
    const tr = this.tr();
    return issues.map((issue) => localizeA11yIssue(issue, tr));
  }

  async insertCss(tabId: string, css: string): Promise<string> {
    if (css.length > 500_000) {
      const { t } = this.tr();
      throw new Error(t('The stylesheet is too large.'));
    }
    const key = await this.wc(tabId).insertCSS(css, { cssOrigin: 'author' });
    const set = this.cssKeys.get(tabId) ?? new Set<string>();
    set.add(key);
    this.cssKeys.set(tabId, set);
    return key;
  }

  async removeCss(tabId: string, key: string): Promise<void> {
    if (!this.cssKeys.get(tabId)?.has(key)) return;
    await this.wc(tabId).removeInsertedCSS(key);
    this.cssKeys.get(tabId)?.delete(key);
  }

  emulate(tabId: string, config: { width: number; height: number; scale: number; mobile: boolean; fit?: boolean } | null): void {
    const wc = this.wc(tabId);
    const tab = this.tabs.model.getTab(tabId);
    if (!config) {
      wc.disableDeviceEmulation();
      if (tab) tab.emulation = null;
      return;
    }
    const width = Math.round(Math.min(4000, Math.max(200, config.width)));
    const height = Math.round(Math.min(4000, Math.max(200, config.height)));
    const scale = Math.min(4, Math.max(1, config.scale));
    const bounds = this.tabs.views.get(tabId)?.getBounds();
    const zoom = config.fit ? fitZoom(width, height, bounds) : 1;
    wc.enableDeviceEmulation({
      screenPosition: config.mobile ? 'mobile' : 'desktop',
      screenSize: { width, height },
      viewPosition: { x: 0, y: 0 },
      deviceScaleFactor: scale,
      viewSize: { width, height },
      scale: zoom,
    });
    if (tab) tab.emulation = { width, height, scale, mobile: config.mobile, ...(config.fit ? { fit: true, zoom } : {}) };
  }

  /** Keeps a fitted emulation fitted when the tab's area changes size. */
  private refit(tabId: string, bounds: { width: number; height: number }): void {
    const tab = this.tabs.model.getTab(tabId);
    const e = tab?.emulation;
    if (!e?.fit || Math.abs(fitZoom(e.width, e.height, bounds) - (e.zoom ?? 1)) < 0.01) return;
    try {
      this.emulate(tabId, e);
    } catch {
      // The tab went away in the meantime.
    }
  }

  /** Returns a PNG data URL of the visible area (used by the color picker). */
  async capture(tabId: string): Promise<string | null> {
    const image = await this.wc(tabId).capturePage();
    return image.isEmpty() ? null : image.toDataURL();
  }

  /**
   * The text the user selected on the page, read in an isolated world when the user asks the
   * HUD to use it. A selection inside a text field counts too, except in password fields. The
   * selection, the focused element and the scroll position are left as they are.
   */
  async selectionText(tabId: string, maxChars: number): Promise<{ title: string; url: string; text: string; truncated: boolean }> {
    const wc = this.wc(tabId);
    const url = wc.getURL();
    if (!/^https?:|^file:/.test(url)) return { title: wc.getTitle(), url, text: '', truncated: false };
    const text = await runIsolated<string>(
      wc,
      `(() => {
        const el = document.activeElement;
        if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|url|email|tel)$/i.test(el.type || 'text')))) {
          const a = el.selectionStart, b = el.selectionEnd;
          if (typeof a === 'number' && typeof b === 'number' && b > a) return String(el.value).slice(a, b);
        }
        const sel = window.getSelection();
        return sel ? String(sel) : '';
      })()`,
    ).catch(() => '');
    const clean = String(text ?? '').replace(/\n{3,}/g, '\n\n').trim();
    return { title: wc.getTitle(), url, text: clean.slice(0, maxChars), truncated: clean.length > maxChars };
  }

  /**
   * A PNG of part of the visible page (view pixels), or of all of it, for a model that accepts
   * pictures. Only on the user's request in the HUD; nothing is captured in the background.
   */
  async captureRegion(tabId: string, region: { x: number; y: number; width: number; height: number } | null): Promise<string | null> {
    const wc = this.wc(tabId);
    const image = region ? await wc.capturePage(region) : await wc.capturePage();
    if (image.isEmpty()) return null;
    const size = image.getSize();
    // Large pictures cost the model many tokens; 1600 pixels keeps formulas and tables readable.
    const scaled = size.width > 1600 ? image.resize({ width: 1600, quality: 'best' }) : image;
    return scaled.toDataURL();
  }

  /** A small, low-quality JPEG of a part of the page, used only as the HUD's blurred backdrop. */
  async backdrop(tabId: string, region: { x: number; y: number; width: number; height: number }): Promise<string | null> {
    const wc = this.wc(tabId);
    const image = await wc.capturePage(region);
    if (image.isEmpty()) return null;
    return image.resize({ width: Math.max(16, Math.round(region.width / 4)), quality: 'good' }).toDataURL();
  }

  /**
   * A small JPEG of the visible part of a tab, for the hover preview. Kept in memory only.
   * Chromium may return an empty image for a page that is not on screen; that gives null.
   */
  async thumbnail(tabId: string): Promise<string | null> {
    const wc = this.wc(tabId);
    const image = await wc.capturePage();
    if (image.isEmpty()) return null;
    return image.resize({ width: 320, quality: 'good' }).toJPEG(70).toString('base64');
  }

  /** The text of a page for "search the text of open tabs"; web pages only. */
  async searchableText(tabId: string, maxChars: number): Promise<string> {
    const wc = this.wc(tabId);
    if (!/^https?:/.test(wc.getURL())) return '';
    const text = await runIsolated<string>(wc, `(document.body ? document.body.innerText : '').slice(0, ${Math.floor(maxChars)})`);
    return typeof text === 'string' ? text : '';
  }

  async screenshot(tabId: string, fullPage: boolean): Promise<{ path: string; dataUrl: string } | null> {
    const wc = this.wc(tabId);
    let png: Buffer;
    if (fullPage) {
      png = await this.fullPageScreenshot(wc);
    } else {
      const image = await wc.capturePage();
      if (image.isEmpty()) return null;
      png = image.toPNG();
    }
    const dir = join(app.getPath('pictures'), 'Aether Screenshots');
    await mkdir(dir, { recursive: true });
    const name = `${(hostOf(wc.getURL()) || 'page').replace(/[^a-z0-9.-]/gi, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    const path = join(dir, name);
    await writeFile(path, png);
    const thumb = nativeImage.createFromBuffer(png);
    return { path, dataUrl: thumb.isEmpty() ? '' : thumb.resize({ width: 480 }).toDataURL() };
  }

  /** Uses the DevTools protocol on the tab itself (the same API Chromium's own screenshot command uses). */
  private async fullPageScreenshot(wc: WebContents): Promise<Buffer> {
    const dbg = wc.debugger;
    const attachedHere = !dbg.isAttached();
    if (attachedHere) dbg.attach('1.3');
    try {
      const metrics = (await dbg.sendCommand('Page.getLayoutMetrics')) as { cssContentSize?: { width: number; height: number }; contentSize: { width: number; height: number } };
      const size = metrics.cssContentSize ?? metrics.contentSize;
      const result = (await dbg.sendCommand('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: Math.ceil(size.width), height: Math.min(Math.ceil(size.height), 16384), scale: 1 },
      })) as { data: string };
      return Buffer.from(result.data, 'base64');
    } finally {
      if (attachedHere && dbg.isAttached()) dbg.detach();
    }
  }

  /** Reads the visible text of the page. Only called on an explicit user action. */
  /** What the tab's main player is doing (main frame only). */
  async mediaInfo(tabId: string): Promise<Omit<MediaInfo, 'tabId' | 'site'> | null> {
    const wc = this.wc(tabId);
    return runIsolated<Omit<MediaInfo, 'tabId' | 'site'> | null>(wc, MEDIA_INFO_SCRIPT).catch(() => null);
  }

  /**
   * Acts on the tab's main player as if the user pressed its own control: the call counts as a
   * user gesture (needed for play and picture-in-picture) because the user clicked in Aether.
   * Pages that turn picture-in-picture off keep it off.
   */
  async mediaControl(tabId: string, action: MediaAction, value: number): Promise<boolean> {
    const wc = this.wc(tabId);
    return (await wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: mediaControlScript(action, value) }], true)) as boolean;
  }

  /** Finds the page's main article for reader mode (see reader-extract.ts). */
  async article(tabId: string): Promise<{ url: string; result: ExtractResult }> {
    const wc = this.wc(tabId);
    const url = wc.getURL();
    if (!/^https?:/.test(url)) return { url, result: { found: false, looksLikeArticle: false, noArchive: false } };
    readerSource ??= readerScript();
    const result = await runIsolated<ExtractResult | null>(wc, readerSource);
    return { url, result: result ?? { found: false, looksLikeArticle: false, noArchive: false } };
  }

  async pageText(tabId: string, maxChars: number): Promise<{ title: string; url: string; text: string; truncated: boolean; contentType: string }> {
    const wc = this.wc(tabId);
    const url = wc.getURL();
    if (!/^https?:|^file:/.test(url)) return { title: wc.getTitle(), url, text: '', truncated: false, contentType: '' };
    const result = await runIsolated<{ text: string; contentType: string }>(
      wc,
      `({ text: (document.body ? document.body.innerText : document.documentElement.textContent || ''), contentType: document.contentType })`,
    );
    // A PDF shows in Chromium's viewer, which has no readable page text: read the file itself.
    if (result.contentType === 'application/pdf' || (!result.text.trim() && /\.pdf(?:$|[?#])/i.test(url))) {
      const pdf = await this.pdfTextOf(wc, url, maxChars);
      if (pdf) return { title: wc.getTitle(), url, text: pdf.text, truncated: pdf.truncated, contentType: 'application/pdf' };
    }
    const text = result.text.replace(/\n{3,}/g, '\n\n').trim();
    return { title: wc.getTitle(), url, text: text.slice(0, maxChars), truncated: text.length > maxChars, contentType: result.contentType };
  }

  /** Fetches the PDF again in the tab's own session (same cookies) and reads its text. */
  private async pdfTextOf(wc: WebContents, url: string, maxChars: number): Promise<{ text: string; truncated: boolean } | null> {
    try {
      let bytes: Uint8Array;
      if (url.startsWith('file:')) {
        const path = fileURLToPath(url);
        if ((await stat(path)).size > MAX_PDF_BYTES) return null;
        bytes = new Uint8Array(await readFile(path));
      } else {
        const response = await wc.session.fetch(url, { credentials: 'include' } as RequestInit);
        if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_PDF_BYTES) return null;
        // Read with a running count: a server that sends no length cannot fill the memory.
        const limited = await readLimited(response, MAX_PDF_BYTES);
        if (!limited) return null;
        bytes = limited;
      }
      // PDF.js is about 40 MB of memory once loaded, so it loads with the first PDF, not at start.
      const { pdfText } = await import('./pdf-text');
      return await pdfText(bytes, maxChars);
    } catch {
      return null;
    }
  }
}

