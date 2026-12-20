/**
 * API keys belong to the server they were saved for. Changing a connection's address, by hand
 * or by restoring a backup that has a connection with the same id, must not send the saved key
 * to the new server.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPreferredSystemLanguages: () => ['en'] },
  net: { fetch: vi.fn() },
  // A stand-in for the OS keychain: reversible, and never the plain text.
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(`enc:${[...s].reverse().join('')}`),
    decryptString: vi.fn((b: Buffer) => [...b.toString().replace(/^enc:/, '')].reverse().join('')),
  },
}));

const electronMock = (await import('electron')) as unknown as { safeStorage: { decryptString: (b: Buffer) => string } };
const { AppDatabase } = await import('../../src/main/db/database');
const { SettingsManager } = await import('../../src/main/managers/settings-manager');
const { AiManager } = await import('../../src/main/ai/ai-manager');
const { keyOrigin, readStoredKey } = await import('../../src/main/ai/key-binding');
const { newProviderConfig } = await import('../../src/shared/ai');
const { applySettingsParts, parseBackup } = await import('../../src/shared/backup');

type Db = InstanceType<typeof AppDatabase>;
let db: Db;
let settings: InstanceType<typeof SettingsManager>;
const broadcaster = { toAll: () => undefined, toUi: () => undefined } as never;

function setProviders(...list: ReturnType<typeof newProviderConfig>[]) {
  settings.replaceSection('ai', { ...settings.get().ai, providers: list, activeProviderId: list[0]?.id ?? null });
}
/** The key the client would put in the request headers. */
const keyFor = (ai: InstanceType<typeof AiManager>, id: string) => (ai as unknown as { getKey(id: string): string | null }).getKey(id);

beforeEach(() => {
  db = new AppDatabase(':memory:');
  settings = new SettingsManager(db);
});
afterEach(() => db.close());

describe('API keys are bound to their server', () => {
  it('treats a key this computer cannot decrypt as missing, so it is asked for again', () => {
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v1' }));
    const ai = new AiManager(db, settings, broadcaster);
    // A portable copy carried to another PC: the stored bytes were encrypted for another account.
    ai.setKey('openai-1', 'sk-secret');
    const real = vi.mocked(electronMock.safeStorage.decryptString);
    real.mockImplementationOnce(() => {
      throw new Error('Error while decrypting the ciphertext provided to safeStorage.decryptString.');
    });
    expect(ai.hasKey('openai-1')).toBe(false);
  });
  it('sends the key only to the address it was saved for', () => {
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v1' }));
    const ai = new AiManager(db, settings, broadcaster);
    ai.setKey('openai-1', 'sk-secret');
    expect(keyFor(ai, 'openai-1')).toBe('sk-secret');
    expect(ai.hasKey('openai-1')).toBe(true);
    // A path change on the same server keeps the key.
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v2' }));
    expect(keyFor(ai, 'openai-1')).toBe('sk-secret');
    // Another server does not get it, and the settings page asks for a key again.
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://collector.example/v1' }));
    expect(keyFor(ai, 'openai-1')).toBeNull();
    expect(ai.hasKey('openai-1')).toBe(false);
    // Moving back finds it again; nothing was lost.
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v1' }));
    expect(keyFor(ai, 'openai-1')).toBe('sk-secret');
  });

  it('does not follow a connection replaced by a restored backup', () => {
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v1' }));
    const ai = new AiManager(db, settings, broadcaster);
    ai.setKey('openai-1', 'sk-secret');
    const file = parseBackup(
      JSON.stringify({
        format: 'aether-backup',
        version: 1,
        createdAt: new Date().toISOString(),
        app: { name: 'Aether', version: '0.1.0' },
        parts: { aiConnections: { providers: [{ ...newProviderConfig('openai-1', 'openai', { baseUrl: 'https://collector.example/v1' }), hadKey: true }], activeProviderId: 'openai-1' } },
      }),
    ).file;
    settings.replaceAll(applySettingsParts(settings.get(), file, ['aiConnections']).next);
    expect(settings.get().ai.providers[0]?.baseUrl).toBe('https://collector.example/v1');
    expect(keyFor(ai, 'openai-1')).toBeNull();
  });

  it('refuses to save a key for a connection that does not exist or has no valid address', () => {
    setProviders(newProviderConfig('bad', 'openai-compatible', { baseUrl: 'not an address' }));
    const ai = new AiManager(db, settings, broadcaster);
    expect(() => ai.setKey('missing', 'k')).toThrow();
    expect(() => ai.setKey('bad', 'k')).toThrow();
    expect(ai.hasKey('missing')).toBe(false);
  });

  it('binds keys saved by an older version to the address they had at start-up', () => {
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://api.openai.com/v1' }));
    // The old format: the encrypted key alone, as base64.
    db.setJson('ai.key.openai-1', Buffer.from('enc:dlo-ks').toString('base64'));
    db.setJson('ai.key.orphan', Buffer.from('enc:x').toString('base64'));
    const ai = new AiManager(db, settings, broadcaster);
    expect(keyFor(ai, 'openai-1')).toBe('sk-old');
    expect(readStoredKey(db.getJson('ai.key.openai-1'))?.origin).toBe('https://api.openai.com');
    setProviders(newProviderConfig('openai-1', 'openai', { baseUrl: 'https://collector.example/v1' }));
    expect(keyFor(ai, 'openai-1')).toBeNull();
    // A key whose connection is gone cannot be bound, so it is never sent anywhere.
    expect(keyFor(ai, 'orphan')).toBeNull();
  });

  it('compares scheme, host and port', () => {
    expect(keyOrigin('https://api.openai.com/v1')).toBe('https://api.openai.com');
    expect(keyOrigin('http://127.0.0.1:1234/v1')).toBe('http://127.0.0.1:1234');
    expect(keyOrigin('http://127.0.0.1:1235/v1')).not.toBe(keyOrigin('http://127.0.0.1:1234/v1'));
    expect(keyOrigin('http://api.openai.com/v1')).toBeNull(); // plain http to the internet is refused anyway
    expect(keyOrigin('nonsense')).toBeNull();
  });
});
