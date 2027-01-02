/**
 * Localization: English, Russian and Uzbek (Latin script).
 *
 * The English text is the key, so a string that has no translation yet falls back to English
 * instead of showing a key. Translations live in ru/*.ts and uz/*.ts, one file per area of the
 * browser, merged here. `tests/unit/i18n.test.ts` checks that every string passed to t(), tp()
 * or msg() in the source has a Russian and an Uzbek translation with the same placeholders.
 *
 *   t('Close tab')                          plain text
 *   t('Opened {count} tabs', { count: 3 })   placeholders in braces
 *   tp(n, '{n} tab', '{n} tabs')             plurals: Russian picks one/few/many itself
 *   msg('Balanced')                          marks text in a constant for translation;
 *                                            translate it where it is shown with t(label)
 */
import { RU } from './ru';
import { UZ } from './uz';

export const LOCALES = ['en', 'ru', 'uz'] as const;
export type Locale = (typeof LOCALES)[number];
export type LanguageSetting = 'auto' | Locale;

export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', ru: 'Русский', uz: 'Oʻzbekcha' };

/** A plural entry: Russian uses one / few / many, Uzbek and English one / other. */
export type PluralForms = { one: string; few?: string; many?: string; other: string };
export type Translation = string | PluralForms;
export type Dictionary = Record<string, Translation>;

const DICTIONARIES: Record<Exclude<Locale, 'en'>, Dictionary> = { ru: RU, uz: UZ };

/** Picks the interface language: the user's choice, else the first supported system language. */
export function resolveLocale(setting: LanguageSetting | undefined, systemLanguages: readonly string[]): Locale {
  if (setting && setting !== 'auto') return setting;
  for (const tag of systemLanguages) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base === 'ru' || base === 'uz' || base === 'en') return base;
  }
  return 'en';
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
}

/** Marks text for translation without translating it (for constants defined outside a render). */
export function msg<T extends string>(text: T): T {
  return text;
}

/** Words of the iPhone app (ios/texts): its own strings, and its wording for some of the desktop's. */
export interface PhoneTexts {
  /** A desktop text and the one shown on a phone. */
  instead: Record<string, string>;
  ru: Dictionary;
  uz: Dictionary;
  /** Small changes to every text, such as "this computer". */
  adjust: (locale: Locale, text: string) => string;
}
let phone: PhoneTexts | null = null;
export function setPhoneTexts(texts: PhoneTexts): void {
  phone = texts;
}

export function translate(locale: Locale, text: string, vars?: Vars): string {
  const key = phone?.instead[text] ?? text;
  const entry = locale === 'en' ? key : (DICTIONARIES[locale][key] ?? phone?.[locale][key]);
  const value = typeof entry === 'string' ? entry : entry ? entry.other : key;
  return fill(phone ? phone.adjust(locale, value) : value, vars);
}

export function translatePlural(locale: Locale, count: number, one: string, other: string, vars?: Vars): string {
  const all = { n: count, ...vars };
  if (locale === 'en') return fill(count === 1 ? one : other, all);
  const entry = DICTIONARIES[locale][other] ?? DICTIONARIES[locale][one] ?? phone?.[locale][other];
  if (!entry) return fill(count === 1 ? one : other, all);
  if (typeof entry === 'string') return fill(entry, all);
  const rule = new Intl.PluralRules(locale).select(count) as keyof PluralForms;
  return fill(entry[rule] ?? entry.other, all);
}

export interface Translator {
  locale: Locale;
  t: (text: string, vars?: Vars) => string;
  tp: (count: number, one: string, other: string, vars?: Vars) => string;
}

export function translator(locale: Locale): Translator {
  return {
    locale,
    t: (text, vars) => translate(locale, text, vars),
    tp: (count, one, other, vars) => translatePlural(locale, count, one, other, vars),
  };
}

/** For tests: the raw dictionaries. */
export const dictionaries = DICTIONARIES;
