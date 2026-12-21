/**
 * Local backup (§28): the file format, secret stripping on writing and reading, rejection of
 * files that are not backups or come from a newer version, and the restore rules (merge by id,
 * nothing removed, settings replaced).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from '../../src/main/db/database';
import { BookmarkManager } from '../../src/main/managers/bookmark-manager';
import {
  BACKUP_PARTS,
  applySettingsParts,
  backupFileName,
  bookmarksForImport,
  connectionsNeedingKey,
  createBackup,
  isSecretFieldName,
  mergeById,
  parseBackup,
  sanitizeServerUrl,
  serializeBackup,
  stripSecretFields,
  summarizeBackup,
  type BackupFile,
  type BackupSources,
} from '../../src/shared/backup';
import { settingsSchema, type Settings } from '../../src/shared/settings';
import { BUILT_IN_THEMES } from '../../src/shared/themes';
import type { BookmarkNode } from '../../src/shared/types';

const theme = (id: string, name: string) => ({ ...structuredClone(BUILT_IN_THEMES[0]!), id, name, builtIn: false });
const provider = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'openai-compatible' as const,
  name,
  baseUrl: 'http://127.0.0.1:1234/v1',
  model: 'local-model',
  ...extra,
});

/** Settings with every list filled, so the tests see the real field names. */
function populated(): Settings {
  return settingsSchema.parse({
    language: 'ru',
    appearance: { themeId: 'mine', accent: '#ff0000', customThemes: [theme('mine', 'Mine'), theme('other', 'Other')] },
    fullscreen: { perSite: { 'mail.example.com': 'immersive' } },
    keybindings: { 'tab.new': 'CmdOrCtrl+Shift+T', 'nav.back': null },
    downloads: { askWhereToSave: true, directory: '/home/someone/Downloads' },
    extensions: { paths: ['/home/someone/ext'] },
    ai: {
      providers: [provider('p1', 'Local', { params: { maxTokens: 512, temperature: 0.3, stop: ['###'] }, timeouts: { firstTokenSec: 60 } }), provider('p2', 'Cloud')],
      activeProviderId: 'p1',
      customModes: [{ id: 'm1', name: 'Reviewer', systemPrompt: 'Be strict.', temperature: 0.1 }],
      defaultMode: 'm1',
    },
    dashboard: { greetingName: 'Prime', notes: 'note', todos: [{ id: 't', text: 'x', done: false }] },
    developer: { enabled: true, projects: [{ id: 'd', name: 'Site', url: 'http://localhost:3000' }] },
    savedThemes: [{ id: 's1', name: 'Saved', appearance: { blur: 10 } }],
  });
}

const node = (n: Partial<BookmarkNode> & Pick<BookmarkNode, 'id'>): BookmarkNode => ({
  parentId: null,
  type: 'bookmark',
  title: '',
  url: null,
  position: 0,
  createdAt: 1_700_000_000_000,
  tags: [],
  favorite: false,
  ...n,
});

const BOOKMARKS: BookmarkNode[] = [
  node({ id: 'bar', type: 'folder', title: 'Bookmarks bar' }),
  node({ id: 'other', type: 'folder', title: 'Other bookmarks', position: 1 }),
  node({ id: 'b1', parentId: 'bar', title: 'Example', url: 'https://example.com/', tags: ['work'], favorite: true }),
  node({ id: 'f1', parentId: 'other', type: 'folder', title: 'Docs' }),
  node({ id: 'b2', parentId: 'f1', title: 'MDN', url: 'https://developer.mozilla.org/' }),
];

function sources(settings = populated(), keys: string[] = ['p1']): BackupSources {
  return {
    settings,
    hasKey: (id) => keys.includes(id),
    spaces: [{ name: 'Work', icon: 'briefcase', color: '#7c9cff', themeId: null, profileName: 'Default', tabs: [{ url: 'https://a.com/', title: 'A', pinned: true }], archived: false }],
    bookmarks: BOOKMARKS,
    appVersion: '1.2.3',
    now: new Date('2026-12-17T10:00:00Z'),
  };
}

describe('backup format', () => {
  it('round-trips every part through the file', () => {
    const file = createBackup(sources(), BACKUP_PARTS);
    const parsed = parseBackup(serializeBackup(file));
    expect(parsed.damagedParts).toEqual([]);
    expect(parsed.droppedItems).toBe(0);
    expect(parsed.ignoredSecretFields).toBe(0);
    expect(parsed.file).toEqual(file);
    expect(file).toMatchObject({ format: 'aether-backup', version: 1, createdAt: '2026-12-17T10:00:00.000Z', app: { version: '1.2.3' } });
    const { parts, counts } = summarizeBackup(parsed.file);
    expect(parts).toEqual([...BACKUP_PARTS]);
    expect(counts).toMatchObject({ themes: 3, shortcuts: 2, aiModes: 1, aiConnections: 2, workspaces: 1, bookmarks: 2 });
  });

  it('writes only the chosen parts', () => {
    const file = createBackup(sources(), ['themes', 'bookmarks']);
    expect(Object.keys(file.parts)).toEqual(['themes', 'bookmarks']);
  });

  it('splits the settings into parts and leaves out local paths and visited sites', () => {
    const file = createBackup(sources(), BACKUP_PARTS);
    const ui = file.parts.settings as Record<string, Record<string, unknown>>;
    expect(ui['appearance']).not.toHaveProperty('customThemes');
    expect(ui['appearance']?.['accent']).toBe('#ff0000');
    expect(ui['fullscreen']).not.toHaveProperty('perSite');
    expect(ui['downloads']).toEqual({ askWhereToSave: true, notify: true });
    expect(ui['ai']).not.toHaveProperty('providers');
    expect(ui['ai']).not.toHaveProperty('customModes');
    expect(ui).not.toHaveProperty('extensions');
    expect(ui).not.toHaveProperty('keybindings');
    expect(file.parts.aiModes).toEqual({ customModes: populated().ai.customModes, defaultMode: 'm1' });
    const text = serializeBackup(file);
    expect(text).not.toContain('/home/someone');
    expect(text).not.toContain('mail.example.com');
  });

  it('suggests a dated file name', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('aether-backup-2026-01-05.json');
  });
});

describe('secrets', () => {
  it('recognises secret-looking names but not the settings that only look alike', () => {
    for (const name of ['apiKey', 'api_key', 'API-KEY', 'x-api-key', 'key', 'token', 'accessToken', 'refresh_token', 'secret', 'clientSecret', 'password', 'Passwd', 'cookie', 'Cookies', 'Authorization', 'authToken', 'privateKey', 'credentials', 'sessionId']) {
      expect(isSecretFieldName(name), name).toBe(true);
    }
    for (const name of ['keybindings', 'hotkey', 'maxTokens', 'firstTokenSec', 'hadKey', 'redactSensitive', 'name', 'baseUrl', 'monkey', 'tab.new', 'bookmarksBar.toggle', 'sidebarVisible', 'pinned', 'passive']) {
      expect(isSecretFieldName(name), name).toBe(false);
    }
  });

  it('keeps every legitimate field of the real settings schema', () => {
    const settings = populated();
    const { value, removed } = stripSecretFields(settings);
    expect(removed).toBe(0);
    expect(value).toEqual(settings);
    const defaults = settingsSchema.parse({});
    expect(stripSecretFields(defaults).removed).toBe(0);
  });

  it('never writes a key, and records only whether one was stored', () => {
    const settings = populated();
    // Fields a future version or a bug might add next to a connection.
    Object.assign(settings.ai.providers[0]!, { apiKey: 'sk-SECRET-1', headers: { Authorization: 'Bearer SECRET-2' } });
    settings.ai.providers[1]!.baseUrl = 'https://user:SECRET-3@api.example.com/v1?api_key=SECRET-4&region=eu';
    const text = serializeBackup(createBackup(sources(settings, ['p1']), BACKUP_PARTS));
    for (const secret of ['SECRET-1', 'SECRET-2', 'SECRET-3', 'SECRET-4']) expect(text).not.toContain(secret);
    const file = JSON.parse(text) as BackupFile;
    expect(file.parts.aiConnections?.providers.map((p) => [p.id, p.hadKey])).toEqual([
      ['p1', true],
      ['p2', false],
    ]);
    expect(file.parts.aiConnections?.providers[1]?.baseUrl).toBe('https://api.example.com/v1?region=eu');
    expect(file.parts.aiConnections?.providers[0]?.params.maxTokens).toBe(512);
    expect(file.parts.aiConnections?.providers[0]?.timeouts.firstTokenSec).toBe(60);
  });

  it('drops secret-looking fields from a file that has them', () => {
    const file = createBackup(sources(), BACKUP_PARTS) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    file['parts']['aiConnections']['providers'][0]['apiKey'] = 'sk-INJECTED-1';
    file['parts']['aiConnections']['providers'][0]['params']['token'] = 'INJECTED-2';
    file['parts']['settings']['search']['password'] = 'INJECTED-3';
    file['parts']['bookmarks']['items'][0]['cookie'] = 'INJECTED-4';
    file['parts']['aiConnections']['providers'][1]['baseUrl'] = 'https://u:INJECTED-5@api.example.com/?token=INJECTED-6';
    file['secret'] = 'INJECTED-7';
    const parsed = parseBackup(JSON.stringify(file));
    const text = JSON.stringify(parsed.file);
    for (let n = 1; n <= 7; n++) expect(text).not.toContain(`INJECTED-${n}`);
    expect(parsed.ignoredSecretFields).toBe(5);
    expect(parsed.file.parts.aiConnections?.providers).toHaveLength(2);
    // Interface settings still restore, without the extra field.
    const { next } = applySettingsParts(settingsSchema.parse({}), parsed.file, ['settings', 'aiConnections']);
    expect(JSON.stringify(next)).not.toContain('INJECTED');
  });

  it('leaves server addresses without credentials alone', () => {
    expect(sanitizeServerUrl('http://localhost:1234')).toBe('http://localhost:1234');
    expect(sanitizeServerUrl('')).toBe('');
    expect(sanitizeServerUrl('https://a.example/v1?key=x')).toBe('https://a.example/v1');
  });
});

describe('reading a file', () => {
  const good = () => JSON.parse(serializeBackup(createBackup(sources(), BACKUP_PARTS))) as Record<string, unknown>;

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow('This file is not an Aether backup.');
    expect(() => parseBackup('[]')).toThrow('This file is not an Aether backup.');
    expect(() => parseBackup(JSON.stringify({ ...good(), format: 'aether-appearance' }))).toThrow('This file is not an Aether backup.');
    expect(() => parseBackup(JSON.stringify({ ...good(), version: 0 }))).toThrow('This file is not an Aether backup.');
    expect(() => parseBackup(JSON.stringify({ ...good(), version: '1' }))).toThrow('This file is not an Aether backup.');
  });

  it('rejects a newer version', () => {
    expect(() => parseBackup(JSON.stringify({ ...good(), version: 2 }))).toThrow('newer version of Aether');
  });

  it('rejects files that are too large or too deeply nested', () => {
    expect(() => parseBackup(' '.repeat(25 * 1024 * 1024 + 1))).toThrow('too large');
    let deep: unknown = {};
    for (let n = 0; n < 200; n++) deep = { a: deep };
    expect(() => parseBackup(JSON.stringify({ ...good(), parts: { settings: deep } }))).toThrow('damaged');
  });

  it('skips broken parts and broken items but keeps the rest', () => {
    const raw = good();
    const parts = raw['parts'] as Record<string, unknown>;
    parts['themes'] = { customThemes: [theme('ok', 'OK'), { id: 'Bad Id!', name: 'x' }], savedThemes: 'nope' };
    parts['shortcuts'] = { keybindings: { 'tab.new': 'Alt+N', 'no.such.command': 'Alt+X', 'nav.back': 42 } };
    parts['workspaces'] = 'not an object';
    parts['bookmarks'] = { items: [{ type: 'bookmark', title: 'JS', url: 'javascript:alert(1)' }, { type: 'bookmark', title: 'Ok', url: 'https://ok.example/' }] };
    parts['settings'] = { language: 'xx', layout: { sidebarSide: 'right' } };
    const parsed = parseBackup(JSON.stringify(raw));
    expect(parsed.damagedParts).toEqual(['workspaces']);
    expect(parsed.file.parts.themes?.customThemes.map((t) => t.id)).toEqual(['ok']);
    expect(parsed.file.parts.themes?.savedThemes).toEqual([]);
    expect(parsed.file.parts.shortcuts?.keybindings).toEqual({ 'tab.new': 'Alt+N' });
    expect(parsed.file.parts.bookmarks?.items.map((b) => b.url)).toEqual(['https://ok.example/']);
    expect(parsed.file.parts.settings).toEqual({ layout: { sidebarSide: 'right' } });
    expect(parsed.droppedItems).toBe(5);
  });

  it('lists connections whose key has to be entered again', () => {
    const file = createBackup(sources(populated(), ['p1', 'p2']), ['aiConnections']);
    expect(connectionsNeedingKey(file, () => false)).toEqual(['Local', 'Cloud']);
    expect(connectionsNeedingKey(file, (id) => id === 'p1')).toEqual(['Cloud']);
  });
});

describe('restoring', () => {
  it('merges by id: adds new items, updates same-id items, keeps local-only items', () => {
    const local = [
      { id: 'a', v: 1 },
      { id: 'b', v: 1 },
      { id: 'c', v: 1 },
    ];
    const { list, count } = mergeById(local, [{ id: 'b', v: 2 }, { id: 'c', v: 1 }, { id: 'd', v: 1 }, { id: 'builtin', v: 1 }, { id: 'e', v: 1 }], 4, new Set(['builtin']));
    expect(list).toEqual([
      { id: 'a', v: 1 },
      { id: 'b', v: 2 },
      { id: 'c', v: 1 },
      { id: 'd', v: 1 },
    ]);
    expect(count).toEqual({ added: 1, updated: 1, unchanged: 1, skipped: 2 });
  });

  it('merges themes, modes and connections without removing anything here', () => {
    const backup = createBackup(sources(), BACKUP_PARTS);
    const here = settingsSchema.parse({
      appearance: { customThemes: [theme('mine', 'Mine (local)'), theme('local-only', 'Local only')] },
      ai: {
        providers: [provider('p1', 'Local here'), provider('p9', 'Only here')],
        activeProviderId: 'p9',
        customModes: [{ id: 'm9', name: 'Mine', systemPrompt: 'x', temperature: null }],
      },
    });
    const { next, report } = applySettingsParts(here, backup, ['themes', 'aiModes', 'aiConnections']);
    expect(next.appearance.customThemes.map((t) => [t.id, t.name])).toEqual([
      ['mine', 'Mine'],
      ['local-only', 'Local only'],
      ['other', 'Other'],
    ]);
    expect(next.savedThemes.map((t) => t.id)).toEqual(['s1']);
    expect(next.ai.providers.map((p) => [p.id, p.name])).toEqual([
      ['p1', 'Local'],
      ['p9', 'Only here'],
      ['p2', 'Cloud'],
    ]);
    expect(next.ai.providers[0]).not.toHaveProperty('hadKey');
    expect(next.ai.activeProviderId).toBe('p9'); // the choice made here stays
    expect(next.ai.customModes.map((m) => m.id)).toEqual(['m9', 'm1']);
    expect(next.ai.defaultMode).toBe('m1');
    expect(report.themes).toEqual({ added: 2, updated: 1, unchanged: 0, skipped: 0 });
    expect(report.aiConnections).toEqual({ added: 1, updated: 1, unchanged: 0, skipped: 0 });
    // Parts that were not chosen are untouched.
    expect(next.language).toBe(here.language);
    expect(next.keybindings).toEqual(here.keybindings);
  });

  it('uses the backup’s active connection only when none is chosen here', () => {
    const backup = createBackup(sources(), ['aiConnections']);
    const { next } = applySettingsParts(settingsSchema.parse({}), backup, ['aiConnections']);
    expect(next.ai.activeProviderId).toBe('p1');
  });

  it('skips themes and modes that would replace built-in ones', () => {
    const builtIn = BUILT_IN_THEMES[0]!.id;
    const backup = createBackup(sources(settingsSchema.parse({ appearance: { customThemes: [theme(builtIn, 'Hijack')] }, ai: { customModes: [{ id: 'general', name: 'Hijack', systemPrompt: 'x' }] } })), ['themes', 'aiModes']);
    const { next, report } = applySettingsParts(settingsSchema.parse({}), backup, ['themes', 'aiModes']);
    expect(next.appearance.customThemes).toEqual([]);
    expect(next.ai.customModes).toEqual([]);
    expect(report.themes?.skipped).toBe(1);
    expect(report.aiModes?.skipped).toBe(1);
  });

  it('replaces interface settings and shortcuts, but not the parts they do not carry', () => {
    const backup = createBackup(sources(), ['settings', 'shortcuts']);
    const here = settingsSchema.parse({
      language: 'uz',
      keybindings: { 'tab.close': 'Alt+W' },
      appearance: { customThemes: [theme('local-only', 'Local only')] },
      fullscreen: { perSite: { 'here.example': 'pure' } },
      downloads: { directory: '/here' },
      ai: { providers: [provider('p9', 'Only here')], activeProviderId: 'p9' },
    });
    const { next, report } = applySettingsParts(here, backup, ['settings', 'shortcuts']);
    expect(next.language).toBe('ru');
    expect(next.appearance.accent).toBe('#ff0000');
    expect(next.dashboard.greetingName).toBe('Prime');
    expect(next.keybindings).toEqual({ 'tab.new': 'CmdOrCtrl+Shift+T', 'nav.back': null });
    expect(next.appearance.customThemes.map((t) => t.id)).toEqual(['local-only']);
    expect(next.fullscreen.perSite).toEqual({ 'here.example': 'pure' });
    expect(next.downloads.directory).toBe('/here');
    expect(next.ai.providers.map((p) => p.id)).toEqual(['p9']);
    expect(next.ai.activeProviderId).toBe('p9');
    expect(report.settingsSections).toBeGreaterThan(5);
    expect(report.shortcuts).toBe(2);
  });

  it('ignores theme lists smuggled into the interface settings part', () => {
    const backup = createBackup(sources(), ['settings']);
    (backup.parts.settings!['appearance'] as Record<string, unknown>)['customThemes'] = [theme('smuggled', 'Smuggled')];
    const parsed = parseBackup(serializeBackup(backup));
    const here = settingsSchema.parse({ appearance: { customThemes: [theme('local-only', 'Local only')] } });
    const { next } = applySettingsParts(here, parsed.file, ['settings']);
    expect(next.appearance.customThemes.map((t) => t.id)).toEqual(['local-only']);
  });
});

describe('restoring bookmarks', () => {
  let db: AppDatabase;
  beforeEach(() => {
    db = new AppDatabase(':memory:');
  });
  afterEach(() => db.close());

  it('adds them into a new folder with favourites and tags, keeping existing bookmarks', () => {
    const bookmarks = new BookmarkManager(db);
    const existing = bookmarks.add({ parentId: 'bar', type: 'bookmark', title: 'Mine', url: 'https://mine.example/' });
    const file = parseBackup(serializeBackup(createBackup(sources(), ['bookmarks']))).file;
    const items = bookmarksForImport(file.parts.bookmarks!.items, (root) => (root === 'bar' ? 'Bar' : 'Other'));
    expect(items.map((i) => i.title)).toEqual(['Bar', 'Other']);
    const { folderId, added } = bookmarks.importItems(items, 'Restored', 'default');
    expect(added).toBe(2);
    const all = bookmarks.list('default');
    expect(all.find((b) => b.id === existing)).toBeTruthy();
    const example = all.find((b) => b.url === 'https://example.com/');
    expect(example).toMatchObject({ favorite: true, tags: ['work'] });
    const bar = all.find((b) => b.id === example!.parentId);
    expect(bar).toMatchObject({ title: 'Bar', parentId: folderId });
    expect(all.find((b) => b.title === 'Docs')?.type).toBe('folder');
  });

  it('leaves out an empty top folder', () => {
    const file = createBackup({ ...sources(), bookmarks: BOOKMARKS.filter((b) => b.id !== 'b1') }, ['bookmarks']);
    expect(bookmarksForImport(file.parts.bookmarks!.items, (r) => r).map((i) => i.title)).toEqual(['other']);
  });
});
