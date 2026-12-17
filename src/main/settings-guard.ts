/**
 * What internal pages may not change through the generic settings channels. The extension
 * list and the download folder decide which code the browser loads and where downloaded
 * files land on disk, so only the main process changes them: extensions through the ext:*
 * channels after the user picks a folder in a native dialog, the download folder only back
 * to the default. A page that is tricked into writing settings cannot load an extension from
 * an arbitrary folder or send downloads into a startup folder.
 */
import type { Settings, SettingsPatch } from '@shared/settings';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The browser UI (never a page) may still choose a download folder. */
export interface GuardOptions {
  allowDownloadFolder?: boolean;
}

function checkDownloads(current: Settings, value: unknown, options: GuardOptions): void {
  if (options.allowDownloadFolder || !isObject(value) || !('directory' in value)) return;
  const directory = value['directory'];
  if (directory === null || directory === current.downloads.directory) return;
  throw new Error('The download folder can only be reset to the default from a page.');
}

/** Throws when a renderer's settings:update patch touches a protected field. */
export function checkRendererSettingsPatch(current: Settings, patch: SettingsPatch, options: GuardOptions = {}): void {
  if (!isObject(patch)) return;
  if ('extensions' in patch && patch.extensions !== undefined) throw new Error('Extensions are managed by the browser, not through settings.');
  checkDownloads(current, patch.downloads, options);
}

/** Throws when a renderer's settings:replaceSection call touches a protected field. */
export function checkRendererSectionReplace(current: Settings, key: string, value: unknown, options: GuardOptions = {}): void {
  if (key === 'extensions') throw new Error('Extensions are managed by the browser, not through settings.');
  if (key === 'downloads') {
    // A replaced section without the field would fall back to the default, which is allowed.
    checkDownloads(current, value, options);
  }
}
