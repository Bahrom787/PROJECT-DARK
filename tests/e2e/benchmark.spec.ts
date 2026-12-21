/**
 * Aether 2.1: Benchmark Center in the real app. The run opens real tabs and times real frames,
 * so the test checks that every step produced a figure, that the tabs it opened are gone and
 * that the theme and mode it changed are back.
 */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tabPage } from './helpers';

const userData = mkdtempSync(join(tmpdir(), 'aether-bench-'));
let app: ElectronApplication;
let ui: Page;

test.beforeAll(async () => {
  app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, AETHER_E2E: '1' } });
  ui = await app.firstWindow();
  await ui.waitForLoadState('domcontentloaded');
});

test.afterAll(async () => {
  await app?.close().catch(() => undefined);
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ui.evaluate(async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])), [channel, args] as const)) as T;
}
type Settings = { browserModes: unknown; appearance: unknown; performance: unknown };

test('runs every step, compares the modes and puts the settings back', async () => {
  test.setTimeout(240_000);
  // A second workspace with a tab, so the workspace switch is measured too.
  const ws = await call<string>('workspace:create', { name: 'Second' });
  await call('tab:create', { url: 'aether://newtab', workspaceId: ws, activate: false });
  const before = await call<Settings>('settings:get');
  const address = ui.getByRole('textbox', { name: /address/i });
  await address.click();
  await address.fill('aether://performance/');
  await address.press('Enter');
  const page = await tabPage(app, 'aether://performance');
  const center = page.getByTestId('bench-center');
  await center.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('bench-compare')).toBeChecked();
  const tabsBefore = (await call<{ tabs: unknown[] }>('state:get')).tabs.length;
  await page.getByTestId('bench-run').click();
  await expect(page.getByTestId('bench-progress')).toBeVisible();
  await expect(page.getByTestId('bench-run')).toBeVisible({ timeout: 200_000 });
  const values = await page.getByTestId('bench-value').allTextContents();
  // Start-up, tab open, first paint, memory ×3, workspace switch, frames, theme.
  expect(values).toHaveLength(9);
  for (const value of values) expect(value).not.toBe('—');
  await expect(page.getByTestId('bench-modes').locator('tbody tr')).toHaveCount(3);
  const runs = (await page.evaluate(async () => (globalThis as unknown as { aether: Bridge }).aether.invoke('bench:list'))) as { notes: string[]; cancelled?: boolean }[];
  expect(runs).toHaveLength(1);
  expect(runs[0]!.cancelled).toBeUndefined();
  expect(runs[0]!.notes).toEqual([]);
  const after = await call<Settings>('settings:get');
  expect(after.appearance).toEqual(before.appearance);
  expect(after.performance).toEqual(before.performance);
  expect(after.browserModes).toEqual(before.browserModes);
  const tabsAfter = (await call<{ tabs: unknown[] }>('state:get')).tabs;
  expect(tabsAfter.length).toBe(tabsBefore);
});
