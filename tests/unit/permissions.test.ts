/**
 * Site permission decisions as the session handlers see them: which requests are refused
 * outright, which are asked about, and that a remembered answer is used next time.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ desktopCapturer: { getSources: vi.fn(async () => []) } }));

const { AppDatabase } = await import('../../src/main/db/database');
const { PermissionStore } = await import('../../src/main/managers/permission-store');
const { PermissionManager, externalSchemeBlocked } = await import('../../src/main/managers/permission-manager');

type RequestHandler = (contents: unknown, permission: string, callback: (granted: boolean) => void, details: Record<string, unknown>) => void;
type CheckHandler = (contents: unknown, permission: string, origin: string) => boolean;

let db: InstanceType<typeof AppDatabase>;
let store: InstanceType<typeof PermissionStore>;
let prompts: { id: string; permission: string; origin: string }[];
let manager: InstanceType<typeof PermissionManager>;
let request: RequestHandler;
let check: CheckHandler;

beforeEach(() => {
  db = new AppDatabase(':memory:');
  store = new PermissionStore(db);
  prompts = [];
  const broadcaster = { toUi: (event: string, payload: { id: string; permission: string; origin: string }) => event === 'permission:prompt' && prompts.push(payload) };
  manager = new PermissionManager(store, broadcaster as never, () => 'tab-1');
  const session = {
    setPermissionRequestHandler: (h: RequestHandler) => (request = h),
    setPermissionCheckHandler: (h: CheckHandler) => (check = h),
    setDisplayMediaRequestHandler: () => undefined,
  };
  manager.install(session as never, 'default');
});
afterEach(() => db.close());

/** Runs a request and returns its answer, or 'asked' while a prompt is waiting. */
async function ask(permission: string, details: Record<string, unknown>): Promise<boolean | 'asked'> {
  let answer: boolean | null = null;
  request(null, permission, (granted) => (answer = granted), { requestingUrl: 'https://site.example/page', ...details });
  for (let i = 0; i < 5 && answer === null; i++) await Promise.resolve();
  return answer ?? 'asked';
}

describe('opening other applications from a page', () => {
  it('never hands dangerous schemes to the system, even when the user would allow it', async () => {
    for (const url of ['ms-msdt:/id PCWDiagnostic /skip force', 'search-ms:query=x&crumb=location:\\\\evil\\share', 'file:///C:/Windows/System32/calc.exe', 'shell:startup', 'vbscript:msgbox', 'ms-officecmd:{}', 'ms-appinstaller:?source=https://x/a.appx']) {
      expect(await ask('openExternal', { externalURL: url }), url).toBe(false);
    }
    expect(prompts).toHaveLength(0);
    expect(externalSchemeBlocked('MS-MSDT:x')).toBe(true);
    expect(externalSchemeBlocked('zoommtg://zoom.us/join')).toBe(false);
    expect(externalSchemeBlocked('not a url')).toBe(true);
  });

  it('asks about other schemes and remembers the answer for that scheme only', async () => {
    expect(await ask('openExternal', { externalURL: 'zoommtg://zoom.us/join?confno=1' })).toBe('asked');
    const prompt = prompts[0]!;
    expect(prompt.permission).toBe('openExternal:zoommtg');
    manager.respond(prompt.id, 'allow', true);
    // Remembered: the next zoommtg link opens without asking, another scheme is still asked about.
    expect(await ask('openExternal', { externalURL: 'zoommtg://zoom.us/join?confno=2' })).toBe(true);
    expect(await ask('openExternal', { externalURL: 'slack://open' })).toBe('asked');
    expect(prompts).toHaveLength(2);
  });
});

describe('device and screen permissions', () => {
  it('asks before telling a site about every screen and where it is', async () => {
    expect(check(null, 'window-management', 'https://site.example')).toBe(false);
    expect(await ask('window-management', {})).toBe('asked');
    manager.respond(prompts[0]!.id, 'allow', true);
    expect(check(null, 'window-management', 'https://site.example')).toBe(true);
  });

  it('still allows harmless requests the user can leave with Esc', async () => {
    expect(await ask('fullscreen', {})).toBe(true);
    expect(check(null, 'fullscreen', 'https://site.example')).toBe(true);
  });

  it('keeps camera and microphone answers per site and per profile', async () => {
    expect(await ask('media', { mediaTypes: ['video'] })).toBe('asked');
    manager.respond(prompts[0]!.id, 'allow', true);
    expect(store.get('https://site.example', 'media:video', 'default')).toBe('allow');
    expect(store.get('https://site.example', 'media:video', 'other')).toBe('ask');
    expect(await ask('media', { mediaTypes: ['video'], requestingUrl: 'https://other.example/' })).toBe('asked');
    // Insecure sites are refused without a prompt.
    expect(await ask('media', { mediaTypes: ['audio'], requestingUrl: 'http://plain.example/' })).toBe(false);
  });
});

describe('screen sharing (2.3 audit)', () => {
  it('is asked every time, even when the user ticked "remember"', async () => {
    store.set('https://site.example', 'display-capture', 'allow', 'default');
    expect(await ask('display-capture', {})).toBe('asked');
    manager.respond(prompts[0]!.id, 'allow', true);
    expect(store.get('https://site.example', 'display-capture', 'default')).toBe('allow');
    expect(await ask('display-capture', {})).toBe('asked');
  });

  it('a page given the microphone counts as in a call until it navigates', async () => {
    const handlers: Record<string, (d: { isMainFrame: boolean; isSameDocument: boolean }) => void> = {};
    const contents = { id: 42, isDestroyed: () => false, getURL: () => 'https://site.example/', on: (e: string, h: never) => (handlers[e] = h), once: () => undefined };
    let answer: boolean | null = null;
    request(contents, 'media', (g) => (answer = g), { requestingUrl: 'https://site.example/', mediaTypes: ['audio'] });
    await Promise.resolve();
    manager.respond(prompts[prompts.length - 1]!.id, 'allow', false);
    for (let i = 0; i < 5 && answer === null; i++) await Promise.resolve();
    expect(answer).toBe(true);
    expect(manager.captures.has(42)).toBe(true);
    handlers['did-start-navigation']!({ isMainFrame: true, isSameDocument: true });
    expect(manager.captures.has(42)).toBe(true);
    handlers['did-start-navigation']!({ isMainFrame: true, isSameDocument: false });
    expect(manager.captures.has(42)).toBe(false);
  });
});
