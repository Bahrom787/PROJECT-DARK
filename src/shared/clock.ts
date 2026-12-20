/**
 * Clock faces and their settings, shared by the new tab page and the widget panel.
 * Time zones are IANA names checked with Intl; an unknown one falls back to the computer's.
 */
import { z } from 'zod';
import { msg } from './i18n';

export const CLOCK_FACES = ['analog', 'digital', 'flip', 'oled', 'glass', 'neon', 'world', 'focus'] as const;
export type ClockFace = (typeof CLOCK_FACES)[number];

export const CLOCK_FACE_LABELS: Record<ClockFace, string> = {
  analog: msg('Analog Classic'),
  digital: msg('Digital Minimal'),
  flip: msg('Flip Clock'),
  oled: msg('OLED Clock'),
  glass: msg('Glass Clock'),
  neon: msg('Neon Clock'),
  world: msg('World Clock'),
  focus: msg('Focus Clock'),
};

const zone = z.string().min(1).max(64).regex(/^[A-Za-z0-9_+\-/]+$/);

export const clockSchema = z
  .object({
    face: z.enum(CLOCK_FACES).default('digital'),
    /** 'auto' follows the interface language. */
    hours: z.enum(['auto', '12', '24']).default('auto'),
    seconds: z.boolean().default(true),
    /** Size relative to the widget (0.6 to 1.6). */
    size: z.number().min(0.6).max(1.6).default(1),
    /** null: the theme's text colour (the accent for Neon). */
    color: z.string().max(64).regex(/^#[0-9a-fA-F]{3,8}$/).nullable().default(null),
    font: z.enum(['inter', 'mono', 'serif', 'system']).default('inter'),
    /** null: the computer's time zone. */
    timeZone: zone.nullable().default(null),
    /** World Clock: the second city's zone. */
    secondZone: zone.default('Europe/London'),
    align: z.enum(['center', 'left', 'right']).default('center'),
    opacity: z.number().min(0.3).max(1).default(1),
    animations: z.boolean().default(true),
  })
  .default({ face: 'digital', hours: 'auto', seconds: true, size: 1, color: null, font: 'inter', timeZone: null, secondZone: 'Europe/London', align: 'center', opacity: 1, animations: true });
export type ClockSettings = z.infer<typeof clockSchema>;

/** Zones offered in the lists; any valid IANA name can be stored. */
export const COMMON_ZONES = [
  'Asia/Tashkent',
  'Asia/Samarkand',
  'Europe/Moscow',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Istanbul',
  'Asia/Dubai',
  'Asia/Almaty',
  'Asia/Kolkata',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'UTC',
] as const;

export function validZone(name: string | null | undefined): string | undefined {
  if (!name) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return name;
  } catch {
    return undefined;
  }
}

export interface ClockParts {
  hours: number;
  minutes: number;
  seconds: number;
  /** "14:05" or "2:05", without seconds. */
  hm: string;
  /** "PM" style mark in 12-hour time, else "". */
  dayPeriod: string;
  date: string;
}

/** The time in a zone, split for drawing. `hour12` undefined follows the locale. */
export function clockParts(date: Date, locale: string, zoneName: string | null | undefined, hour12: boolean | undefined): ClockParts {
  const timeZone = validZone(zoneName);
  const parts = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12, timeZone }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const h24 = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(date));
  const hourText = get('hour');
  return {
    hours: h24,
    minutes: Number(get('minute')),
    seconds: Number(get('second')),
    hm: `${hourText}:${get('minute')}`,
    dayPeriod: get('dayPeriod'),
    date: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(date),
  };
}

export function hour12Setting(hours: ClockSettings['hours']): boolean | undefined {
  return hours === 'auto' ? undefined : hours === '12';
}

/** A short city name from a zone: "Asia/Tashkent" → "Tashkent". */
export function zoneCity(zoneName: string): string {
  const last = zoneName.split('/').pop() ?? zoneName;
  return last.replace(/_/g, ' ');
}
