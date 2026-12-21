import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getAppMetrics: () => [] } }));
const { sleepThresholdMinutes, tabsToSleep } = await import('../../src/main/managers/performance-manager');

const tab = (id: string, minutesAgo: number, extra: Partial<Parameters<typeof tabsToSleep>[0][number]> = {}) => ({
  id,
  lastActiveAt: Date.now() - minutesAgo * 60_000,
  visible: false,
  audible: false,
  downloading: false,
  devtools: false,
  sleeping: false,
  pinned: false,
  ...extra,
});

describe('sleeping tabs', () => {
  it('uses the mode default unless the user set a time', () => {
    expect(sleepThresholdMinutes({ mode: 'eco', sleepAfterMinutes: null, hardwareAcceleration: true, heavyEffects: true, effectsQuality: 'auto' as const, pauseBackgroundAnimations: true, energySaver: 'off' as const })).toBe(10);
    expect(sleepThresholdMinutes({ mode: 'eco', sleepAfterMinutes: 45, hardwareAcceleration: true, heavyEffects: true, effectsQuality: 'auto' as const, pauseBackgroundAnimations: true, energySaver: 'off' as const })).toBe(45);
    expect(sleepThresholdMinutes({ mode: 'performance', sleepAfterMinutes: null, hardwareAcceleration: true, heavyEffects: true, effectsQuality: 'auto' as const, pauseBackgroundAnimations: true, energySaver: 'off' as const })).toBe(0);
  });
  it('only sleeps idle background tabs that lose nothing', () => {
    const now = Date.now();
    const ids = tabsToSleep(
      [
        tab('idle', 60),
        tab('recent', 5),
        tab('visible', 60, { visible: true }),
        tab('muted-video', 60, { mediaPlaying: true }),
        tab('music', 60, { audible: true }),
        tab('download', 60, { downloading: true }),
        tab('devtools', 60, { devtools: true }),
        tab('asleep', 60, { sleeping: true }),
      ],
      30,
      now,
    );
    expect(ids).toEqual(['idle']);
  });
  it('never sleeps tabs in performance mode', () => {
    expect(tabsToSleep([tab('idle', 600)], 0, Date.now())).toEqual([]);
  });
});

const { resolveEffects, shaderBudget, effectiveBlur, animatedBackgrounds, capturesTabPreviews } = await import('../../src/shared/performance');
const { canSleep } = await import('../../src/main/managers/performance-manager');

describe('effects quality', () => {
  const perf = (over: Record<string, unknown> = {}) =>
    ({ mode: 'balanced', sleepAfterMinutes: null, hardwareAcceleration: true, heavyEffects: true, effectsQuality: 'auto', pauseBackgroundAnimations: true, ...over }) as Parameters<
      typeof resolveEffects
    >[0];
  const env = { onBattery: false, reducedTransparency: false, reducedMotion: false };

  it('follows the mode, battery and system settings under auto', () => {
    expect(resolveEffects(perf(), env).quality).toBe('high');
    expect(resolveEffects(perf(), { ...env, onBattery: true }).quality).toBe('medium');
    expect(resolveEffects(perf({ mode: 'eco' }), env)).toEqual({ quality: 'low', reason: 'Eco mode' });
    expect(resolveEffects(perf({ mode: 'performance' }), { ...env, onBattery: true }).quality).toBe('high');
    // Without graphics acceleration the shader would load the processor, in every mode.
    expect(resolveEffects(perf({ mode: 'performance' }), { ...env, softwareGraphics: true })).toEqual({ quality: 'low', reason: 'no graphics acceleration for animation' });
    expect(resolveEffects(perf({ effectsQuality: 'high' }), { ...env, softwareGraphics: true }).quality).toBe('high');
    expect(resolveEffects(perf({ mode: 'performance' }), { ...env, reducedTransparency: true }).quality).toBe('low');
  });

  it('keeps the older heavy effects switch and lets a chosen quality win', () => {
    expect(resolveEffects(perf({ heavyEffects: false }), env).quality).toBe('low');
    expect(resolveEffects(perf({ heavyEffects: false, effectsQuality: 'high' }), env)).toEqual({ quality: 'high', reason: '' });
    expect(resolveEffects(perf({ mode: 'eco', effectsQuality: 'off' }), env).quality).toBe('off');
  });

  it('scales the work done for each quality', () => {
    expect(shaderBudget('high')).toEqual({ fps: 30, scale: 0.5 });
    expect(shaderBudget('medium')).toEqual({ fps: 15, scale: 0.35 });
    expect(shaderBudget('low')).toBeNull();
    expect(shaderBudget('off')).toBeNull();
    expect(effectiveBlur('high', 32)).toBe(32);
    expect(effectiveBlur('low', 32)).toBe(12);
    expect(effectiveBlur('off', 32)).toBe(0);
    expect(animatedBackgrounds('medium', false)).toBe(true);
    expect(animatedBackgrounds('high', true)).toBe(false);
    expect(animatedBackgrounds('low', false)).toBe(false);
    expect(capturesTabPreviews(perf({ mode: 'eco' }))).toBe(false);
    expect(capturesTabPreviews(perf())).toBe(true);
  });

  it('never puts a tab to sleep that would lose something, even when asked to sleep everything', () => {
    expect(canSleep(tab('a', 0))).toBe(true);
    expect(canSleep(tab('b', 0, { visible: true }))).toBe(false);
    expect(canSleep(tab('c', 0, { mediaPlaying: true }))).toBe(false);
    expect(canSleep(tab('d', 0, { downloading: true }))).toBe(false);
    expect(canSleep(tab('e', 0, { sleeping: true }))).toBe(false);
  });
});

describe('Energy Saver and Battery Saver', () => {
  const perf = (over: Record<string, unknown> = {}) =>
    ({ mode: 'balanced', sleepAfterMinutes: null, hardwareAcceleration: true, heavyEffects: true, effectsQuality: 'auto', pauseBackgroundAnimations: true, energySaver: 'off', ...over }) as Parameters<
      typeof resolveEffects
    >[0];
  const env = { onBattery: false, reducedTransparency: false, reducedMotion: false };

  it('lowers effects, stops tab pictures and shortens sleeping while it is on', () => {
    expect(resolveEffects(perf({ energySaver: 'always', effectsQuality: 'high' }), env)).toEqual({ quality: 'low', reason: 'Energy Saver' });
    expect(resolveEffects(perf({ energySaver: 'always', effectsQuality: 'off' }), env).quality).toBe('off');
    expect(capturesTabPreviews(perf({ energySaver: 'always' }))).toBe(false);
    expect(sleepThresholdMinutes(perf({ energySaver: 'always' }))).toBe(10);
    expect(sleepThresholdMinutes(perf({ energySaver: 'always', mode: 'performance' }))).toBe(10);
    // "Never" chosen by the user stays never.
    expect(sleepThresholdMinutes(perf({ energySaver: 'always', sleepAfterMinutes: 0 }))).toBe(0);
    expect(sleepThresholdMinutes(perf({ energySaver: 'always', sleepAfterMinutes: 5 }))).toBe(5);
  });

  it('Battery Saver is on only while the computer runs on battery', () => {
    expect(resolveEffects(perf({ energySaver: 'battery' }), env).quality).toBe('high');
    expect(resolveEffects(perf({ energySaver: 'battery' }), { ...env, onBattery: true })).toEqual({ quality: 'low', reason: 'Battery Saver' });
    expect(sleepThresholdMinutes(perf({ energySaver: 'battery' }), false)).toBe(30);
    expect(sleepThresholdMinutes(perf({ energySaver: 'battery' }), true)).toBe(10);
    expect(capturesTabPreviews(perf({ energySaver: 'battery' }), true)).toBe(false);
  });
});
