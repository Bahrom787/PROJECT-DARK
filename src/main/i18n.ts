/** The interface language in the main process: menus, dialogs, notifications and error text. */
import { app } from 'electron';
import { resolveLocale, translator, type Translator } from '@shared/i18n';
import type { Settings } from '@shared/settings';

export function mainTranslator(settings: Pick<Settings, 'language'>): Translator {
  return translator(resolveLocale(settings.language, app.getPreferredSystemLanguages()));
}
