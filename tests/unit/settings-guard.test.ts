import { describe, expect, it } from 'vitest';
import { defaultSettings } from '@shared/settings';
import { checkRendererSectionReplace, checkRendererSettingsPatch } from '../../src/main/settings-guard';

describe('settings writes from renderers', () => {
  const current = defaultSettings();

  it('refuses a patch that adds an extension folder or turns one back on', () => {
    expect(() => checkRendererSettingsPatch(current, { extensions: { paths: ['/tmp/evil'] } })).toThrow();
    expect(() => checkRendererSettingsPatch(current, { extensions: { disabled: [] } })).toThrow();
    expect(() => checkRendererSectionReplace(current, 'extensions', { paths: ['/tmp/evil'], disabled: [], pinned: [] })).toThrow();
    // Not even the browser UI writes the extension list through settings.
    expect(() => checkRendererSettingsPatch(current, { extensions: { paths: ['/tmp/evil'] } }, { allowDownloadFolder: true })).toThrow();
  });

  it('lets a page reset the download folder but not point it somewhere else', () => {
    const custom = { ...current, downloads: { ...current.downloads, directory: '/home/me/Files' } };
    expect(() => checkRendererSettingsPatch(custom, { downloads: { directory: null } })).not.toThrow();
    expect(() => checkRendererSettingsPatch(custom, { downloads: { directory: '/home/me/Files', askWhereToSave: true } })).not.toThrow();
    expect(() => checkRendererSettingsPatch(custom, { downloads: { askWhereToSave: true } })).not.toThrow();
    expect(() => checkRendererSettingsPatch(custom, { downloads: { directory: '/home/me/.config/autostart' } })).toThrow();
    expect(() => checkRendererSectionReplace(custom, 'downloads', { askWhereToSave: false, directory: 'C:\\Users\\me\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup' })).toThrow();
    expect(() => checkRendererSectionReplace(custom, 'downloads', { askWhereToSave: false, directory: null })).not.toThrow();
  });

  it('lets the browser UI choose a download folder', () => {
    expect(() => checkRendererSettingsPatch(current, { downloads: { directory: '/tmp/dl' } }, { allowDownloadFolder: true })).not.toThrow();
  });

  it('leaves every other section alone', () => {
    expect(() => checkRendererSettingsPatch(current, { appearance: { accent: '#ff0000' } } as never)).not.toThrow();
    expect(() => checkRendererSectionReplace(current, 'reader', current.reader)).not.toThrow();
  });
});
