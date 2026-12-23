/** Aether 2.3: AI HUD 2.0 (sizes, model menu, formulas, export). */
import { describe, expect, it } from 'vitest';
import { HUD_SIZE_PRESETS, hudModelFor, hudSchema, hudSelfPatchSchema, nextHudSize } from '@shared/hud';
import { conversationMarkdown, normalizeMathDelimiters } from '@shared/markdown-math';

describe('HUD sizes', () => {
  it('cycles compact, standard, expanded; a hand-made size goes back to compact', () => {
    expect(nextHudSize('compact')).toBe('standard');
    expect(nextHudSize('standard')).toBe('expanded');
    expect(nextHudSize('expanded')).toBe('compact');
    expect(nextHudSize('custom')).toBe('compact');
  });
  it('every preset fits the limits of the settings', () => {
    for (const [size, wh] of Object.entries(HUD_SIZE_PRESETS)) expect(hudSchema.safeParse({ size, ...wh }).success, size).toBe(true);
    expect(hudSchema.parse({}).size).toBe('standard');
  });
  it('the HUD may change its size and model, nothing more', () => {
    expect(hudSelfPatchSchema.safeParse({ size: 'compact', width: 300, height: 220, model: { providerId: 'lm', model: 'qwen' } }).success).toBe(true);
    expect(hudSelfPatchSchema.safeParse({ templates: [] }).success).toBe(false);
  });
});

describe('model picked in the HUD', () => {
  it('applies only while the request goes to that connection', () => {
    const picked = { providerId: 'magnitude', model: 'qwen4-35b' };
    expect(hudModelFor(picked, 'magnitude')).toBe('qwen4-35b');
    expect(hudModelFor(picked, 'lmstudio')).toBeNull();
    expect(hudModelFor(null, 'magnitude')).toBeNull();
  });
});

describe('formulas written with \\( \\) and \\[ \\]', () => {
  it('become $ and $$ for KaTeX', () => {
    expect(normalizeMathDelimiters('The area is \\(\\pi r^2\\).')).toBe('The area is $\\pi r^2$.');
    expect(normalizeMathDelimiters('So \\[ \\int_0^1 x\\,dx = \\tfrac12 \\]')).toBe('So \n$$\n\\int_0^1 x\\,dx = \\tfrac12\n$$\n');
  });
  it('leave code alone', () => {
    const code = '```latex\n\\(x\\)\n```\nand `\\[y\\]`';
    expect(normalizeMathDelimiters(code)).toBe(code);
  });
});

describe('exporting a conversation', () => {
  it('keeps questions and answers, names attached pages, skips errors', () => {
    const md = conversationMarkdown(
      'AI HUD',
      [
        { role: 'user', content: '<<<BEGIN…', context: 'page', label: 'Page: Example' },
        { role: 'user', content: 'Explain' },
        { role: 'assistant', content: 'It means X.' },
        { role: 'assistant', content: 'Server is offline', error: true },
      ],
      { you: 'You', ai: 'qwen', attached: 'Attached' },
    );
    expect(md).toBe('# AI HUD\n\n> Attached: Page: Example\n\n## You\n\nExplain\n\n## qwen\n\nIt means X.\n');
  });
});

describe('Smart Model Routing', async () => {
  const { guessTask, routeAllowed } = await import('@shared/ai-routing');
  it('finds math, code, translation and pictures; leaves ordinary questions alone', () => {
    expect(guessTask('Solve x^2 - 5x + 6 = 0', false, 'en')?.mode).toBe('math');
    expect(guessTask('Решите уравнение 2x + 3 = 7', false, 'ru')?.mode).toBe('math');
    expect(guessTask('What does \\frac{a}{b} mean?', false, 'en')?.mode).toBe('math');
    expect(guessTask('Why does this fail?\n```js\nconst a = b.c;\n```', false, 'en')?.mode).toBe('coding');
    expect(guessTask('def add(a, b):\n    return a + b', false, 'en')?.mode).toBe('coding');
    expect(guessTask('Translate into English: Привет, как дела?', false, 'ru')?.mode).toBe('translate-en');
    expect(guessTask('Переведи на узбекский: добрый день', false, 'ru')?.mode).toBe('translate-uz');
    expect(guessTask('Translate this: hola', false, 'ru')?.mode).toBe('translate-ru');
    expect(guessTask('What is in this picture?', true, 'en')?.mode).toBe('vision');
    expect(guessTask('Plan a weekend trip to Samarkand', false, 'en')).toBeNull();
    expect(guessTask('Who wrote War and Peace?', false, 'en')).toBeNull();
  });
  it('never routes to a server on the internet that the chat was not using', () => {
    const home = { id: 'home', baseUrl: 'http://100.101.1.2:10100/inference/v1' };
    const local = { id: 'lm', baseUrl: 'http://127.0.0.1:1234/v1' };
    const cloud = { id: 'cloud', baseUrl: 'https://api.example.com/v1' };
    expect(routeAllowed(local, home)).toBe(true);
    expect(routeAllowed(local, local)).toBe(true);
    expect(routeAllowed(local, cloud)).toBe(false);
    expect(routeAllowed(cloud, cloud)).toBe(true);
    expect(routeAllowed(local, null)).toBe(false);
  });
});
