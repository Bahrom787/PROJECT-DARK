import { describe, expect, it, vi } from 'vitest';
import { sameAccelerator } from '../../src/shared/commands';
import { chromeVisibility, edgeWatchConfig } from '../../src/shared/fullscreen';
import { BUILT_IN_THEMES, findTheme, themeAppearance } from '../../src/shared/themes';
import { parseForecast, parsePlaces, weatherText } from '../../src/shared/weather';
import { GROUP_COLORS } from '../../src/shared/groups';

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }));
const { BrowserModel, cleanWorkspace } = await import('../../src/main/model');

describe('shortcuts', () => {
  it('sees "Ctrl+K" and "CmdOrCtrl+K" as the same keys outside macOS, and apart on macOS', () => {
    expect(sameAccelerator('Ctrl+K', 'CmdOrCtrl+K', 'win32')).toBe(true);
    expect(sameAccelerator('Ctrl+K', 'CmdOrCtrl+K', 'darwin')).toBe(false);
    expect(sameAccelerator('Cmd+K', 'CmdOrCtrl+K', 'darwin')).toBe(true);
    expect(sameAccelerator('Shift+Ctrl+K', 'Ctrl+Shift+K', 'linux')).toBe(true);
    expect(sameAccelerator(null, 'Ctrl+K', 'linux')).toBe(false);
  });
});

describe('fullscreen', () => {
  const prefs = { sidebarVisible: true, bookmarksBarVisible: false, verticalTabs: true, panelOpacity: 0.6 };
  it('Immersive reveals the sidebar from its own side', () => {
    expect(edgeWatchConfig('immersive', null, 4, 200, 'right').edges).toEqual(['top', 'right']);
    expect(edgeWatchConfig('immersive', null, 4, 200).edges).toEqual(['top', 'left']);
  });
  it('uses the global panel opacity for floating panels in Immersive and Pure', () => {
    expect(chromeVisibility('immersive', prefs, null, true).opacity).toBe(0.6);
    expect(chromeVisibility('pure', prefs, null, true).opacity).toBe(0.6);
    expect(chromeVisibility('standard', prefs, null, false).opacity).toBe(1);
  });
});

describe('themes', () => {
  it('picking a theme brings its own glass and corners', () => {
    const theme = findTheme('liquid-glass', []);
    expect(themeAppearance(theme)).toEqual({ themeId: 'liquid-glass', transparency: 0.63, blur: theme.glass.blur, radius: theme.radius });
    for (const t of BUILT_IN_THEMES) {
      const a = themeAppearance(t);
      expect(a.transparency).toBeGreaterThanOrEqual(0);
      expect(a.transparency).toBeLessThanOrEqual(1);
    }
  });
});

describe('workspaces', () => {
  it('keeps valid per-workspace choices and drops broken ones from a saved session', () => {
    const base = new BrowserModel().workspaces[0]!;
    expect(cleanWorkspace({ ...base, aiProviderId: 'lm', aiMode: 'coding', startPage: 'https://example.com/', tabLayout: 'top' })).toMatchObject({
      aiProviderId: 'lm',
      aiMode: 'coding',
      startPage: 'https://example.com/',
      tabLayout: 'top',
    });
    const broken = cleanWorkspace({ ...base, aiProviderId: 5 as never, startPage: 'javascript:alert(1)', tabLayout: 'diagonal' as never });
    expect(broken).toMatchObject({ aiProviderId: null, startPage: null, tabLayout: null });
  });
  it('group colours are seven named colours', () => {
    expect(GROUP_COLORS).toHaveLength(7);
    expect(new Set(GROUP_COLORS.map((c) => c.value)).size).toBe(7);
  });
});

describe('weather', () => {
  it('reads places from Open-Meteo geocoding and skips broken rows', () => {
    const places = parsePlaces({
      results: [
        { name: 'Tashkent', admin1: 'Tashkent', country: 'Uzbekistan', latitude: 41.26, longitude: 69.21 },
        { name: 'Nowhere', latitude: 'x', longitude: 1 },
        { name: 'Bad', latitude: 200, longitude: 1 },
      ],
    });
    expect(places).toEqual([{ name: 'Tashkent', detail: 'Tashkent, Uzbekistan', latitude: 41.26, longitude: 69.21 }]);
    expect(parsePlaces({})).toEqual([]);
  });
  it('reads the current weather and today’s range', () => {
    const report = parseForecast(
      { current: { time: '2026-12-19T17:00', temperature_2m: 3.4, apparent_temperature: 0.9, weather_code: 3, wind_speed_10m: 7.2 }, daily: { temperature_2m_max: [6.1], temperature_2m_min: [-1.2] } },
      'Tashkent',
      'celsius',
    );
    expect(report).toEqual({ place: 'Tashkent', temperature: 3.4, apparent: 0.9, code: 3, windKmh: 7.2, today: { max: 6.1, min: -1.2 }, time: '2026-12-19T17:00', units: 'celsius' });
    expect(parseForecast({ current: {} }, 'X', 'celsius')).toBeNull();
    expect(weatherText(3)).toBe('Overcast');
    expect(weatherText(63)).toBe('Rain');
    expect(weatherText(1234)).toBe('Unknown weather');
  });
});
