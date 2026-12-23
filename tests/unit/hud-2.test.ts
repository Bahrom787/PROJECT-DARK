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
