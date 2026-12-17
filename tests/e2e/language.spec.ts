/**
 * Interface language (stage 8): the choice in Settings reaches the browser window, the internal
 * pages and messages from the main process at once, and "Match the system" goes back to the system language
 * (English on the test machine).
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, tabPage, type Launched } from './helpers';

let ctx: Launched;

test.beforeAll(async () => {
  ctx = await launch();
});

test.afterAll(async () => {
  await ctx?.close();
});

type Bridge = { invoke: (channel: string, ...args: unknown[]) => Promise<unknown> };
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  return (await ctx.ui.evaluate(
    async ([c, a]) => (globalThis as unknown as { aether: Bridge }).aether.invoke(c as string, ...(a as unknown[])),
    [channel, args] as const,
  )) as T;
}

let settings: Page;
/** An error made in the main process, as the Settings page sees it. */
const mainError = () =>
  settings.evaluate(() => (globalThis as unknown as { aether: Bridge }).aether.invoke('spaces:import', '{}').then(() => '', (e: Error) => e.message));

test('choosing a language in Settings translates the window, the pages and main-process messages', async () => {
  // The test machine's system language is English, so "Match the system" gives English.
  await expect(ctx.ui.locator('html')).toHaveAttribute('lang', 'en');
  await expect(ctx.ui.getByRole('button', { name: 'New tab' }).first()).toBeVisible();

  await call('tab:create', { url: 'aether://settings/', activate: true });
  settings = await tabPage(ctx.app, 'aether://settings');
  await settings.getByLabel('Interface language', { exact: true }).selectOption('ru');

  await expect.poll(async () => (await call<{ language: string }>('settings:get')).language).toBe('ru');
  await expect(ctx.ui.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(ctx.ui.getByRole('button', { name: 'Новая вкладка' }).first()).toBeVisible();
  await expect(settings.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(settings.getByLabel('Язык интерфейса', { exact: true })).toHaveValue('ru');
  expect(await mainError()).toContain('Этот файл не является экспортом пространств Aether.');

  await call('settings:update', { language: 'uz' });
  await expect(ctx.ui.getByRole('button', { name: 'Yangi varaq' }).first()).toBeVisible();
  await expect(settings.getByLabel('Interfeys tili', { exact: true })).toHaveValue('uz');
  expect(await mainError()).toContain('Bu fayl Aether ish maydonlari eksporti emas.');

  await settings.getByLabel('Interfeys tili', { exact: true }).selectOption('auto');
  await expect(ctx.ui.locator('html')).toHaveAttribute('lang', 'en');
  await expect(ctx.ui.getByRole('button', { name: 'New tab' }).first()).toBeVisible();
  expect(await mainError()).toContain('That file is not an Aether spaces export.');
});
