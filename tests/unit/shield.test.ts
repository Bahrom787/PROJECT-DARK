import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { compileList, parseCustomRules, RuleSet, siteOf } from '../../src/shared/shield-rules';
import { downloadCategory } from '../../src/shared/downloads';
import { systemShortcutConflict } from '../../src/shared/system-shortcuts';
import { defaultSettings, type Settings } from '../../src/shared/settings';

const pages = new Map<number, string>();
vi.mock('electron', () => ({
  net: { fetch: vi.fn() },
  webContents: { fromId: (id: number) => (pages.has(id) ? { isDestroyed: () => false, getURL: () => pages.get(id) } : undefined) },
}));
const { ShieldManager } = await import('../../src/main/shield/shield-manager');

describe('filter lists', () => {
  it('keeps only whole-domain rules and counts the rest', () => {
    const list = compileList(['[Adblock Plus 2.0]', '! Version: 202612200101', '||ads.example.com^', '||track.example.net^$third-party', '@@||good.example.com^', '||example.org/ads/*', '##.banner', '||x.example^$script', '||bad..domain^'].join('\n'));
    expect(list.block).toEqual(['ads.example.com']);
    expect(list.blockThirdParty).toEqual(['track.example.net']);
    expect(list.allow).toEqual(['good.example.com']);
    expect(list.skipped).toBe(4);
    expect(list.version).toBe('202612200101');
  });

  it('matches subdomains, third-party rules and exceptions', () => {
    const rules = new RuleSet();
    rules.add({ block: ['ads.example.com', 'tracker.io'], blockThirdParty: ['cdn-track.net'], allow: ['safe.tracker.io'] }, 'ads');
    expect(rules.match('x.ads.example.com', 'news.site')).toEqual({ category: 'ads', domain: 'ads.example.com' });
    expect(rules.match('example.com', 'news.site')).toBeNull();
    expect(rules.match('safe.tracker.io', 'news.site')).toBeNull();
    expect(rules.match('a.cdn-track.net', 'news.site')?.domain).toBe('cdn-track.net');
    // First party: the site itself is not blocked by a third-party rule.
    expect(rules.match('a.cdn-track.net', 'www.cdn-track.net')).toBeNull();
  });

  it('tells sites apart', () => {
    expect(siteOf('news.bbc.co.uk')).toBe('bbc.co.uk');
    expect(siteOf('a.b.example.com')).toBe('example.com');
    expect(siteOf('127.0.0.1')).toBe('127.0.0.1');
  });

  it('reads the user’s own rules and points at bad lines', () => {
    const { list, invalid } = parseCustomRules('ads.example.com\n||t.example.net^\n@@cdn.example.com\n! comment\nnot a domain\n');
    expect(list.block).toEqual(['ads.example.com', 't.example.net']);
    expect(list.allow).toEqual(['cdn.example.com']);
    expect(invalid).toEqual([5]);
  });

  it('the bundled data is EasyList and EasyPrivacy and has many rules', async () => {
    const data = JSON.parse((await import('../../src/main/shield/filters.json?raw')).default);
    expect(data.builtFrom.repository).toBe('https://github.com/easylist/easylist');
    expect(data.lists.ads.block.length).toBeGreaterThan(10_000);
    expect(data.lists.trackers.block.length + data.lists.trackers.blockThirdParty.length).toBeGreaterThan(3_000);
    expect(data.lists.ads.block).toContain('g.doubleclick.net');
    expect(data.lists.trackers.block).toContain('googletagmanager.com');
  });
});

class FakeSettings extends EventEmitter {
  value: Settings = defaultSettings();
  get() {
    return this.value;
  }
}
const db = () => {
  const kv = new Map<string, unknown>();
  return { getJson: (k: string) => (kv.get(k) as never) ?? null, setJson: (k: string, v: unknown) => void kv.set(k, v), run: (_sql: string, k: string) => void kv.delete(k) };
};

describe('ShieldManager', () => {
  const setup = async () => {
    const settings = new FakeSettings();
    const counts: Record<number, number>[] = [];
    const shield = new ShieldManager(db() as never, settings as never, (c) => counts.push(c));
    await shield.load();
    return { shield, settings, counts };
  };
  const req = (url: string, wc = 1, resourceType = 'script') => ({ url, webContentsId: wc, resourceType: resourceType as never });

  it('blocks listed servers on web pages only', async () => {
    const { shield } = await setup();
    pages.set(1, 'https://news.example.org/article');
    expect(shield.decide(req('https://securepubads.g.doubleclick.net/tag/js/gpt.js'))).toBe(true);
    expect(shield.decide(req('https://www.googletagmanager.com/gtm.js'))).toBe(true);
    expect(shield.decide(req('https://news.example.org/app.js'))).toBe(false);
    const info = shield.tabInfo(1, 'https://news.example.org/article');
    expect(info).toMatchObject({ host: 'news.example.org', ads: 1, trackers: 1 });
    expect(info.recent[1]).toMatchObject({ host: 'securepubads.g.doubleclick.net', domain: 'g.doubleclick.net', type: 'script', category: 'ads' });
    // Never the page itself, never Aether's own pages, never local servers.
    expect(shield.decide(req('https://doubleclick.net/', 1, 'mainFrame'))).toBe(false);
    pages.set(2, 'aether://newtab/');
    expect(shield.decide(req('https://doubleclick.net/x.js', 2))).toBe(false);
    expect(shield.decide(req('http://127.0.0.1:8080/ads.js'))).toBe(false);
    // A new page starts its count again.
    expect(shield.tabInfo(1, 'https://doubleclick.net/').ads).toBe(0);
  });

  it('blocks what a page asks for before the tab reports the address of the page', async () => {
    const { shield, settings } = await setup();
    const ad = (referrer: string) => ({ ...req('https://ad.g.doubleclick.net/x', 4), referrer });
    for (const before of ['', 'aether://newtab/', 'https://earlier.example.net/']) {
      pages.set(4, before);
      shield.decide(req('https://news.example.org/article', 4, 'mainFrame'));
      expect(shield.decide(ad('https://news.example.org/')), before).toBe(true);
    }
    expect(shield.tabInfo(4, 'https://news.example.org/article').ads).toBe(1);
    // The new page's own site setting counts, not that of the page before it.
    settings.value = { ...settings.value, shield: { ...settings.value.shield, sites: { 'news.example.org': 'off' } } };
    expect(shield.decide(ad('https://news.example.org/'))).toBe(false);
    // One of Aether's own pages stays out of it.
    pages.set(4, 'aether://newtab/');
    expect(shield.decide(ad(''))).toBe(false);
  });

  it('follows the switches, site settings and own rules', async () => {
    const { shield, settings } = await setup();
    pages.set(3, 'https://shop.example.com/');
    const ad = req('https://ad.g.doubleclick.net/x', 3);
    settings.value = { ...settings.value, shield: { ...settings.value.shield, sites: { 'example.com': 'off' } } };
    expect(shield.decide(ad)).toBe(false);
    settings.value = { ...settings.value, shield: { ...settings.value.shield, sites: { 'shop.example.com': 'trackers' } } };
    expect(shield.decide(ad)).toBe(false);
    settings.value = { ...settings.value, shield: { ...settings.value.shield, sites: {}, enabled: false } };
    expect(shield.decide(ad)).toBe(false);
    const previous = settings.value;
    settings.value = { ...settings.value, shield: { ...settings.value.shield, enabled: true, customRules: 'cdn.mysite.example\n@@g.doubleclick.net' } };
    settings.emit('change', settings.value, previous);
    await new Promise((r) => setTimeout(r, 0));
    expect(shield.decide(req('https://img.cdn.mysite.example/a.png', 3, 'image'))).toBe(true);
    expect(shield.decide(ad)).toBe(false);
  });

  it('refuses a download that is not a filter list', async () => {
    const { shield } = await setup();
    const fake = vi.fn(async () => new Response('<html>blocked</html>', { status: 200 }));
    await expect(shield.updateLists(fake as never)).rejects.toThrow(/not a filter list/);
    const tiny = vi.fn(async () => new Response('[Adblock Plus 2.0]\n||a.example^\n', { status: 200 }));
    await expect(shield.updateLists(tiny as never)).rejects.toThrow(/too few/);
    expect(shield.status().source).toBe('bundled');
  });
});

describe('downloads and shortcuts', () => {
  it('sorts downloads into categories, programs first', () => {
    expect(downloadCategory('report.PDF')).toBe('documents');
    expect(downloadCategory('photo.jpeg')).toBe('images');
    expect(downloadCategory('setup.exe')).toBe('programs');
    expect(downloadCategory('archive.tar.gz')).toBe('archives');
    expect(downloadCategory('noext')).toBe('other');
  });

  it('warns about keys the system keeps', () => {
    expect(systemShortcutConflict('Alt+F4', 'win32')).toBe('closes the window');
    expect(systemShortcutConflict('Alt+Space', 'win32')).toBe('opens the window menu');
    expect(systemShortcutConflict('CmdOrCtrl+Q', 'darwin')).toBe('quits the app');
    expect(systemShortcutConflict('Super+E', 'linux')).toBe('the Windows key is used by the system');
    expect(systemShortcutConflict('Ctrl+Shift+G', 'win32')).toBeNull();
    expect(systemShortcutConflict('Ctrl+Alt+Right', 'linux')).toBe('may move to another desktop');
  });
});
