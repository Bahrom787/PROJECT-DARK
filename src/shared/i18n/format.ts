/**
 * Numbers and dates in the interface language.
 *
 * Chromium ships a reduced set of ICU locales and has no Uzbek data, so `toLocaleDateString('uz')`
 * in Electron falls back to raw forms such as "M12 17, Thu". These helpers use Intl wherever the
 * runtime has the locale and format Uzbek (Latin) themselves when it does not: day-month names,
 * "2026-yil", 24-hour time, decimal comma and a space between thousands.
 */
import type { Locale } from './index';

const PROBES: Partial<Record<string, { month: string; decimal: string }>> = { ru: { month: 'декабрь', decimal: '1,5' }, uz: { month: 'dekabr', decimal: '1,5' } };
const supported = new Map<string, boolean>();
function hasLocale(locale: string): boolean {
  let ok = supported.get(locale);
  if (ok === undefined) {
    // supportedLocalesOf() is not enough: Chromium reports Uzbek as supported and still formats
    // it with root data. Check that a month name and a decimal come out in the language itself.
    const probe = PROBES[locale];
    ok = probe ? new Date(2020, 11, 1).toLocaleDateString(locale, { month: 'long' }) === probe.month && (1.5).toLocaleString(locale) === probe.decimal : true;
    supported.set(locale, ok);
  }
  return ok;
}

/** For tests: format as if the runtime had no data for the locale. */
let forceFallback = false;
export function forceLocaleFallbackForTests(on: boolean): void {
  forceFallback = on;
}
const useIntl = (locale: Locale) => locale === 'en' || (!forceFallback && hasLocale(locale));

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  if (useIntl(locale)) return value.toLocaleString(locale, options);
  // Uzbek writes numbers like Russian: 1 234,5
  return value.toLocaleString('ru', options);
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const UZ_WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const UZ_WEEKDAYS_SHORT = ['yak', 'dush', 'sesh', 'chor', 'pay', 'jum', 'shan'];
const UZ_WEEKDAYS_NARROW = ['Y', 'D', 'S', 'C', 'P', 'J', 'S'];

const pad = (n: number) => String(n).padStart(2, '0');

function uzbekDate(d: Date, o: Intl.DateTimeFormatOptions): string {
  const parts: string[] = [];
  const day = o.day ? (o.day === '2-digit' ? pad(d.getDate()) : String(d.getDate())) : '';
  const year = o.year ? (o.year === '2-digit' ? pad(d.getFullYear() % 100) : String(d.getFullYear())) : '';
  let date = '';
  if (o.month === 'long' || o.month === 'short' || o.month === 'narrow') {
    const name = (o.month === 'long' ? UZ_MONTHS : UZ_MONTHS_SHORT)[d.getMonth()]!;
    const dm = day ? `${day}-${name}` : name;
    date = year ? `${year}-yil ${dm}` : dm;
  } else if (o.month) {
    const m = o.month === '2-digit' || day ? pad(d.getMonth() + 1) : String(d.getMonth() + 1);
    date = [day ? pad(d.getDate()) : '', m, year].filter(Boolean).join('.');
  } else if (day || year) {
    date = [day, year].filter(Boolean).join('.');
  }
  if (o.weekday) {
    const names = o.weekday === 'long' ? UZ_WEEKDAYS : o.weekday === 'short' ? UZ_WEEKDAYS_SHORT : UZ_WEEKDAYS_NARROW;
    parts.push(names[d.getDay()]!);
  }
  if (date) parts.push(date);
  const head = parts.join(', ');
  let time = '';
  if (o.hour !== undefined) {
    time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (o.second !== undefined) time += `:${pad(d.getSeconds())}`;
  } else if (o.minute !== undefined) {
    time = pad(d.getMinutes());
  } else if (o.second !== undefined) {
    time = pad(d.getSeconds());
  }
  return [head, time].filter(Boolean).join(' ');
}

const DATE_ONLY: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric' };
const TIME_ONLY: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

/** A date, a time, or both, in the interface language. Defaults to a numeric date. */
export function formatDate(date: Date | number, locale: Locale, options: Intl.DateTimeFormatOptions = DATE_ONLY): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  if (useIntl(locale)) return d.toLocaleString(locale, options);
  return uzbekDate(d, options);
}

export const formatTime = (date: Date | number, locale: Locale, options: Intl.DateTimeFormatOptions = TIME_ONLY) => formatDate(date, locale, options);
export const formatDateTime = (date: Date | number, locale: Locale) => formatDate(date, locale, { ...DATE_ONLY, ...TIME_ONLY });
