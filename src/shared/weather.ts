/**
 * The start page's weather widget. Data comes from Open-Meteo (open-meteo.com; data under
 * CC BY 4.0, shown with its credit), asked for only while the widget is on the start page and
 * only for the place the user typed: Aether never reads the computer's location for it.
 */
import { msg } from './i18n';

export interface WeatherPlace {
  name: string;
  /** Region and country, for telling places with one name apart. */
  detail: string;
  latitude: number;
  longitude: number;
}

export interface WeatherReport {
  place: string;
  /** °C or °F, as asked. */
  temperature: number;
  apparent: number | null;
  code: number;
  windKmh: number | null;
  today: { max: number; min: number } | null;
  /** When Open-Meteo measured it (ISO time in the place's own zone). */
  time: string;
  units: 'celsius' | 'fahrenheit';
}

/** WMO weather codes as Open-Meteo returns them, in words. */
export function weatherText(code: number): string {
  if (code === 0) return msg('Clear sky');
  if (code === 1) return msg('Mainly clear');
  if (code === 2) return msg('Partly cloudy');
  if (code === 3) return msg('Overcast');
  if (code === 45 || code === 48) return msg('Fog');
  if (code >= 51 && code <= 57) return msg('Drizzle');
  if (code >= 61 && code <= 67) return msg('Rain');
  if (code >= 71 && code <= 77) return msg('Snow');
  if (code >= 80 && code <= 82) return msg('Rain showers');
  if (code === 85 || code === 86) return msg('Snow showers');
  if (code >= 95 && code <= 99) return msg('Thunderstorm');
  return msg('Unknown weather');
}

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown, max = 120): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** Reads Open-Meteo's geocoding answer; anything in another shape is left out. */
export function parsePlaces(body: unknown): WeatherPlace[] {
  const results = (body as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const out: WeatherPlace[] = [];
  for (const r of results.slice(0, 8)) {
    const row = r as Record<string, unknown>;
    const latitude = finite(row['latitude']);
    const longitude = finite(row['longitude']);
    const name = text(row['name'], 80);
    if (latitude === null || longitude === null || !name || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    out.push({ name, detail: [text(row['admin1'], 80), text(row['country'], 80)].filter(Boolean).join(', '), latitude, longitude });
  }
  return out;
}

/** Reads Open-Meteo's forecast answer, or null when it holds no current temperature. */
export function parseForecast(body: unknown, place: string, units: WeatherReport['units']): WeatherReport | null {
  const b = body as { current?: Record<string, unknown>; daily?: Record<string, unknown> };
  const temperature = finite(b?.current?.['temperature_2m']);
  if (temperature === null) return null;
  const max = Array.isArray(b.daily?.['temperature_2m_max']) ? finite((b.daily['temperature_2m_max'] as unknown[])[0]) : null;
  const min = Array.isArray(b.daily?.['temperature_2m_min']) ? finite((b.daily['temperature_2m_min'] as unknown[])[0]) : null;
  return {
    place: place.slice(0, 80),
    temperature,
    apparent: finite(b.current?.['apparent_temperature']),
    code: finite(b.current?.['weather_code']) ?? -1,
    windKmh: finite(b.current?.['wind_speed_10m']),
    today: max !== null && min !== null ? { max, min } : null,
    time: text(b.current?.['time'], 32),
    units,
  };
}
