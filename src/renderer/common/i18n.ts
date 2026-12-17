/**
 * The interface language in renderers. useT() returns t() and tp() for the language chosen in
 * Settings, or the system's language when the choice is "auto". See src/shared/i18n.
 */
import { useEffect, useMemo } from 'react';
import { resolveLocale, translator, type Translator } from '@shared/i18n';
import { useCore } from './store';

export function useLocale() {
  const language = useCore((s) => s.settings?.language);
  const system = useCore((s) => s.snapshot?.window.systemLanguages?.join(','));
  return resolveLocale(language, system ? system.split(',') : navigator.languages);
}

export function useT(): Translator {
  const locale = useLocale();
  return useMemo(() => translator(locale), [locale]);
}

/** Keeps <html lang> in step with the interface language, for screen readers and hyphenation. */
export function useDocumentLanguage(): void {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
