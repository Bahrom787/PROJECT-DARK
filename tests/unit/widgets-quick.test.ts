import { describe, expect, it } from 'vitest';
import { clockParts, hour12Setting, validZone, zoneCity } from '../../src/shared/clock';
import { pinnableUrl, quickLabel, sameSite } from '../../src/shared/quick-access';
import { DEFAULT_PANEL_ITEMS, formatStopwatch, moveItem } from '../../src/shared/widget-panel';
import { contourCss } from '../../src/shared/contours';
import { defaultSettings, parseSettingsLenient } from '../../src/shared/settings';

describe('clock', () => {
  const at = new Date(Date.UTC(2026, 11, 20, 9, 5, 7));
  it('shows the time of the chosen zone, in 12 or 24 hours', () => {
    expect(clockParts(at, 'en-GB', 'Asia/Tashkent', false).hm).toBe('14:05');
    expect(clockParts(at, 'en-US', 'Asia/Tashkent', true)).toMatchObject({ hm: '2:05', dayPeriod: 'PM', hours: 14, seconds: 7 });
    expect(clockParts(at, 'en-GB', 'UTC', false).hours).toBe(9);
  });
  it('falls back to the computer for an unknown zone', () => {
    expect(validZone('Mars/Olympus')).toBeUndefined();
    expect(validZone('Europe/London')).toBe('Europe/London');
    expect(() => clockParts(at, 'en', 'Mars/Olympus', undefined)).not.toThrow();
  });
  it('names', () => {
    expect(zoneCity('America/Los_Angeles')).toBe('Los Angeles');
    expect(hour12Setting('auto')).toBeUndefined();
    expect(hour12Setting('12')).toBe(true);
  });
  it('settings keep defaults and refuse bad zones', () => {
    const s = defaultSettings();
    expect(s.dashboard.clock.face).toBe('digital');
    expect(s.widgetPanel.clock.seconds).toBe(true);
    const bad = parseSettingsLenient({ ...s, widgetPanel: { ...s.widgetPanel, clock: { ...s.widgetPanel.clock, timeZone: '<script>' } } });
    expect(bad.widgetPanel.clock.timeZone).toBeNull();
  });
});

describe('widget panel', () => {
  it('lists every widget, VRAM hidden until asked for', () => {
    expect(DEFAULT_PANEL_ITEMS.map((i) => i.type)).toEqual(['clock', 'calendar', 'pomodoro', 'stopwatch', 'note', 'todo', 'weather', 'cpu', 'ram', 'vram', 'ai', 'aiSpeed']);
    expect(DEFAULT_PANEL_ITEMS.find((i) => i.type === 'vram')?.hidden).toBe(true);
  });
  it('moves items and formats the stopwatch', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(formatStopwatch(62_340)).toBe('1:02.3');
    expect(formatStopwatch(3_723_000)).toBe('1:02:03');
  });
});

describe('quick access', () => {
  it('pins only web addresses', () => {
    expect(pinnableUrl('github.com')).toBe('https://github.com/');
    expect(pinnableUrl('http://127.0.0.1:3000/app')).toBe('http://127.0.0.1:3000/app');
    expect(pinnableUrl('javascript:alert(1)')).toBeNull();
    expect(pinnableUrl('file:///etc/passwd')).toBeNull();
    expect(pinnableUrl('https://user:pw@example.com/')).toBeNull();
    expect(pinnableUrl('')).toBeNull();
  });
  it('finds an open tab of a pinned site', () => {
    expect(sameSite('https://mail.google.com/mail/u/0/#inbox', 'https://mail.google.com/')).toBe(true);
    expect(sameSite('https://www.desmos.com/calculator/abc', 'https://www.desmos.com/calculator')).toBe(true);
    expect(sameSite('https://www.desmos.com/geometry', 'https://www.desmos.com/calculator')).toBe(false);
    expect(sameSite('https://evil.example/?u=https://mail.google.com/', 'https://mail.google.com/')).toBe(false);
  });
  it('labels', () => {
    expect(quickLabel({ icon: null, title: 'notion' })).toBe('N');
    expect(quickLabel({ icon: '🎵', title: 'Music' })).toBe('🎵');
    expect(defaultSettings().quickAccess.items).toEqual([]);
  });
});

describe('contour style sheet', () => {
  it('waits for a flag per element and keeps the focus ring of the address bar', () => {
    const css = contourCss();
    expect(css).toContain('html[data-c-activetab] [data-contour="activeTab"]');
    expect(css).toContain('[data-contour="address"]:not(:focus-within)');
    expect(css.indexOf('[data-contour="tab"]')).toBeLessThan(css.indexOf('[data-contour="activeTab"]'));
  });
});
