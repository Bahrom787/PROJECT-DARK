/**
 * Settings → Sync on a machine with no system keyring (this test machine): Aether refuses to
 * turn sync on, because it would have to keep the sync key unprotected. The full exchange
 * between two computers is tested in tests/unit/sync.test.ts against a real folder; on Windows
 * and macOS the system protects the key (see docs/SYNC.md for the check on your computers).
 */
import { expect, test } from '@playwright/test';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;
type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };

test.beforeAll(async () => {
  ctx = await launch();
});
test.afterAll(async () => {
  await ctx?.close();
});

test('sync is refused where the key cannot be protected, and its channels are not open to the browser window', async () => {
  const protectedHere = await ctx.app.evaluate(({ safeStorage }) => safeStorage.isEncryptionAvailable());
  test.skip(protectedHere, 'This machine has a system keyring; the refusal cannot be shown here.');
  await ctx.ui.evaluate(async () => (globalThis as unknown as { aether: Bridge }).aether.invoke('tab:create', { url: 'aether://settings/#sync', activate: true }));
  const page = await tabPage(ctx.app, 'aether://settings');
  await expect(page.getByText('This computer cannot keep the sync key safely, so sync cannot be turned on.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeDisabled();
  // A page cannot pass its own folder: sync:setup uses only the folder picked in the dialog.
  const direct = await page.evaluate(async () => {
    try {
      await (globalThis as unknown as { aether: Bridge }).aether.invoke('sync:setup', 'a long passphrase', 'X');
      return 'ok';
    } catch (e) {
      return String(e);
    }
  });
  expect(direct).toContain('Choose a folder.');
  // The browser window itself has no access to sync.
  await expect(ctx.ui.evaluate(async () => (globalThis as unknown as { aether: Bridge }).aether.invoke('sync:status'))).rejects.toThrow();
});
