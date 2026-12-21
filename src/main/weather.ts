/**
 * Weather for the start page from Open-Meteo, fetched by the main process so the page itself
 * has no network access. Answers are kept for 15 minutes; only the place the user picked is sent.
 */
import { app, net } from 'electron';
import { parseForecast, parsePlaces, type WeatherPlace, type WeatherReport } from '@shared/weather';

const CACHE_MS = 15 * 60_000;

/** Open-Meteo's own hosts; tests of a development build may point both at a stand-in server. */
function bases(): { geo: string; forecast: string } {
  const test = !app.isPackaged ? process.env['AETHER_TEST_WEATHER_URL'] : undefined;
  if (test && /^http:\/\/127\.0\.0\.1:\d+$/.test(test)) return { geo: test, forecast: test };
  return { geo: 'https://geocoding-api.open-meteo.com', forecast: 'https://api.open-meteo.com' };
}

async function getJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await net.fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`The weather service answered ${response.status}.`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export class WeatherService {
  private cache = new Map<string, { at: number; report: WeatherReport }>();

  async search(query: string, language: string): Promise<WeatherPlace[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const url = `${bases().geo}/v1/search?name=${encodeURIComponent(q)}&count=6&format=json&language=${encodeURIComponent(language)}`;
    return parsePlaces(await getJson(url));
  }

  async forecast(place: WeatherPlace, units: WeatherReport['units']): Promise<WeatherReport> {
    const key = `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)},${units}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.report;
    const params = new URLSearchParams({
      latitude: place.latitude.toFixed(4),
      longitude: place.longitude.toFixed(4),
      current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
      daily: 'temperature_2m_max,temperature_2m_min',
      forecast_days: '1',
      timezone: 'auto',
      temperature_unit: units,
      wind_speed_unit: 'kmh',
    });
    const report = parseForecast(await getJson(`${bases().forecast}/v1/forecast?${params.toString()}`), place.name, units);
    if (!report) throw new Error('The weather service sent no current weather.');
    this.cache.set(key, { at: Date.now(), report });
    return report;
  }
}
