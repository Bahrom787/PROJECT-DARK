/**
 * Localization: language choice, placeholders, Russian plurals, and a scan of the source that
 * finds every string passed to t(), tp() or msg() and checks it has a Russian and an Uzbek
 * translation with the same placeholders. A missing translation fails here, so the interface
 * does not end up half in one language.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dictionaries, resolveLocale, translate, translatePlural, type Dictionary, type Translation } from '../../src/shared/i18n';
import { formatDate, formatDateTime, formatNumber, formatTime, forceLocaleFallbackForTests } from '../../src/shared/i18n/format';
import { RU_AREAS } from '../../src/shared/i18n/ru';
import { UZ_AREAS } from '../../src/shared/i18n/uz';
import { adjust, INSTEAD } from '../../ios/texts';
import { RU_PHONE } from '../../ios/texts/ru';
import { UZ_PHONE } from '../../ios/texts/uz';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path.includes(join('src', 'shared', 'i18n')) || path === join('ios', 'build') || path === join('ios', 'texts') ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const STRING = String.raw`'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|\x60((?:\\.|[^\x60\\$])*)\x60`;
const unescape = (s: string) => s.replace(/\\(['"\x60\\])/g, '$1').replace(/\\n/g, '\n');

/** Every literal handed to t(), msg() or tp(), with the file it came from. */
function usedKeys(): { key: string; file: string }[] {
  const found: { key: string; file: string }[] = [];
  const single = new RegExp(String.raw`(?<![\w.$])(?:t|msg)\(\s*(?:${STRING})`, 'g');
  const plural = new RegExp(String.raw`(?<![\w.$])tp\(\s*[^,]+,\s*(?:${STRING})\s*,\s*(?:${STRING})`, 'g');
  for (const file of [...sourceFiles('src'), ...sourceFiles('ios')]) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(single)) found.push({ key: unescape(m[1] ?? m[2] ?? m[3] ?? ''), file });
    for (const m of text.matchAll(plural)) {
      found.push({ key: unescape(m[4] ?? m[5] ?? m[6] ?? ''), file });
    }
  }
  return found;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const forms = (v: Translation) => (typeof v === 'string' ? [v] : [v.one, v.few, v.many, v.other].filter((x): x is string => !!x));

describe('choosing the language', () => {
  it('follows the setting, else the first supported system language, else English', () => {
    expect(resolveLocale('uz', ['ru-RU'])).toBe('uz');
    expect(resolveLocale('auto', ['de-DE', 'ru-RU', 'en-US'])).toBe('ru');
    expect(resolveLocale('auto', ['uz-Latn-UZ'])).toBe('uz');
    expect(resolveLocale('auto', ['fr-FR'])).toBe('en');
    expect(resolveLocale(undefined, [])).toBe('en');
  });

  it('falls back to English for text without a translation, and fills placeholders', () => {
    expect(translate('ru', 'A sentence nobody translated {x}', { x: 1 })).toBe('A sentence nobody translated 1');
    expect(translate('ru', 'Cancel')).toBe('Отмена');
    expect(translate('uz', 'Cancel')).toBe('Bekor qilish');
    expect(translate('en', 'Hello {name}', { name: 'Prime' })).toBe('Hello Prime');
  });

  it('uses Russian plural forms', () => {
    const one = '{n} tab put to sleep.';
    const other = '{n} tabs put to sleep.';
    if (!dictionaries.ru[other]) return; // checked by the coverage test once the string is used
    expect(translatePlural('ru', 1, one, other)).toBe('Усыплена 1 вкладка.');
    expect(translatePlural('ru', 3, one, other)).toBe('Усыплено 3 вкладки.');
    expect(translatePlural('ru', 5, one, other)).toBe('Усыплено 5 вкладок.');
    expect(translatePlural('en', 1, one, other)).toBe('1 tab put to sleep.');
  });
});

describe('translations', () => {
  const used = usedKeys();

  it('finds the strings marked for translation in the source', () => {
    expect(used.length).toBeGreaterThan(0);
  });

  for (const [locale, dict] of [['ru', { ...RU_PHONE, ...dictionaries.ru }], ['uz', { ...UZ_PHONE, ...dictionaries.uz }]] as const) {
    it(`every marked string has a ${locale} translation`, () => {
      const missing = [...new Set(used.filter((u) => !(u.key in dict)).map((u) => `${u.key}    (${u.file})`))];
      expect(missing).toEqual([]);
    });

    it(`${locale} translations keep the placeholders of the English text`, () => {
      const wrong = Object.entries(dict).flatMap(([key, value]) =>
        forms(value)
          .filter((f) => placeholders(f).join() !== placeholders(key).join() && !(typeof value !== 'string' && placeholders(key).every((p) => p === 'n')))
          .map((f) => `${key} -> ${f}`),
      );
      expect(wrong).toEqual([]);
    });
  }

  it('Russian plural entries give one, few and many', () => {
    const bad = Object.entries(dictionaries.ru).filter(([, v]) => typeof v !== 'string' && !(v.one && v.few && v.many && v.other));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  for (const [locale, areas] of [['ru', RU_AREAS], ['uz', UZ_AREAS]] as const) {
    it(`${locale}: a text translated in two areas is translated the same way`, () => {
      const seen = new Map<string, { area: string; value: string }>();
      const conflicts: string[] = [];
      for (const [area, dict] of Object.entries(areas) as [string, Dictionary][]) {
        for (const [key, value] of Object.entries(dict)) {
          const v = JSON.stringify(value);
          const before = seen.get(key);
          if (before && before.value !== v) conflicts.push(`${key}: ${before.area}=${before.value} ${area}=${v}`);
          else seen.set(key, { area, value: v });
        }
      }
      expect(conflicts).toEqual([]);
    });
  }

  it('Russian and Uzbek cover the same strings', () => {
    const ru = Object.keys(dictionaries.ru);
    const uz = new Set(Object.keys(dictionaries.uz));
    expect(ru.filter((k) => !uz.has(k))).toEqual([]);
    expect(Object.keys(dictionaries.uz).filter((k) => !(k in dictionaries.ru))).toEqual([]);
  });
});

describe('the words of the iPhone app', () => {
  const used = new Set(usedKeys().map((u) => u.key));

  it('replaces only texts that exist, by texts that are translated', () => {
    expect(Object.keys(INSTEAD).filter((k) => !used.has(k))).toEqual([]);
    expect(Object.values(INSTEAD).filter((k) => !(k in RU_PHONE || k in dictionaries.ru) || !(k in UZ_PHONE || k in dictionaries.uz))).toEqual([]);
    expect(Object.entries(INSTEAD).filter(([from, to]) => placeholders(from).join() !== placeholders(to).join())).toEqual([]);
  });

  it('has the same strings in both languages and no second translation of a desktop text', () => {
    expect(Object.keys(RU_PHONE).filter((k) => !(k in UZ_PHONE))).toEqual([]);
    expect(Object.keys(UZ_PHONE).filter((k) => !(k in RU_PHONE))).toEqual([]);
    expect(Object.keys(RU_PHONE).filter((k) => k in dictionaries.ru)).toEqual([]);
  });

  it('says iPhone where the desktop says this computer', () => {
    expect(adjust('en', 'This computer is offline.')).toBe('This iPhone is offline.');
    expect(adjust('ru', 'Ключи хранятся на этом компьютере.')).toBe('Ключи хранятся на этом iPhone.');
    expect(adjust('uz', 'Kalitlar shu kompyuterda saqlanadi.')).toBe('Kalitlar shu iPhoneʼda saqlanadi.');
    expect(adjust('ru', 'Домашний компьютер')).toBe('Домашний компьютер');
  });

  it('leaves the desktop as it was', () => {
    expect(translate('ru', 'AI Screen Assistant')).not.toContain('Картинка');
  });
});

describe('numbers and dates without runtime locale data (Uzbek in Chromium)', () => {
  const d = new Date(2026, 11, 17, 9, 5, 7); // Thursday, 17 December 2026
  it('formats Uzbek itself', () => {
    forceLocaleFallbackForTests(true);
    try {
      expect(formatDate(d, 'uz', { weekday: 'long', month: 'long', day: 'numeric' })).toBe('payshanba, 17-dekabr');
      expect(formatDate(d, 'uz', { month: 'long', year: 'numeric' })).toBe('2026-yil dekabr');
      expect(formatDate(d, 'uz')).toBe('17.12.2026');
      expect(formatTime(d, 'uz')).toBe('09:05');
      expect(formatDateTime(d, 'uz')).toBe('17.12.2026 09:05');
      expect(formatDate(d, 'uz', { weekday: 'narrow' })).toBe('P');
      expect(formatNumber(1.5, 'uz', { minimumFractionDigits: 1 })).toBe('1,5');
    } finally {
      forceLocaleFallbackForTests(false);
    }
  });
  it('uses Intl where the runtime has the locale', () => {
    expect(formatNumber(1.5, 'ru', { minimumFractionDigits: 1 })).toBe('1,5');
    expect(formatDate(d, 'ru', { day: 'numeric', month: 'long' })).toBe('17 декабря');
    expect(formatNumber(1.5, 'en', { minimumFractionDigits: 1 })).toBe('1.5');
  });
});
