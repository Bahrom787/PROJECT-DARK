import { describe, expect, it } from 'vitest';
import { BUILT_IN_MODES, findMode, resolveModeRequest } from '../../src/shared/ai-modes';
import { isAllowedImageDataUrl, splitDataUrl } from '../../src/shared/ai-images';
import { buildChatRequest, parseCompletion } from '../../src/main/ai/providers';
import { settingsSchema } from '../../src/shared/settings';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const providers = [{ id: 'lm' }, { id: 'mag' }];

describe('modes for 2.0', () => {
  it('has Fast, Balanced, Deep thinking, Math, Coding and Vision', () => {
    expect(['fast', 'general', 'deep', 'math', 'coding', 'vision'].every((id) => BUILT_IN_MODES.some((m) => m.id === id))).toBe(true);
  });
  it('uses the mode’s own connection, model and values', () => {
    const r = resolveModeRequest(findMode('fast'), 'lm', providers, { providerId: 'mag', model: 'qwen3-4b', params: { maxTokens: 256, topK: null } });
    expect(r).toEqual({ providerId: 'mag', model: 'qwen3-4b', params: { temperature: 0.3, maxTokens: 256 } });
  });
  it('falls back to the chat’s connection when the mode’s was removed, and drops its model', () => {
    const r = resolveModeRequest(findMode('deep'), 'lm', providers, { providerId: 'gone', model: 'big', params: {} });
    expect(r).toEqual({ providerId: 'lm', params: {} });
  });
  it('applies a model set without a connection to the chat’s connection', () => {
    expect(resolveModeRequest(findMode('math'), 'lm', providers, { providerId: null, model: 'qwen3-30b', params: {} })).toMatchObject({ providerId: 'lm', model: 'qwen3-30b' });
  });
  it('keeps old settings valid and fills the new fields', () => {
    const s = settingsSchema.parse({ ai: { providers: [{ id: 'a', kind: 'magnitude', name: 'M', baseUrl: 'http://127.0.0.1:10100/inference/v1' }] } });
    expect(s.ai.modeSettings).toEqual({});
    expect(s.ai.providers[0]?.params).toMatchObject({ topK: null, reasoningEffort: null, stream: null });
  });
});

describe('images', () => {
  it('accepts only base64 PNG, JPEG, WebP and GIF data URLs', () => {
    expect(isAllowedImageDataUrl(PNG)).toBe(true);
    expect(isAllowedImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isAllowedImageDataUrl('https://example.com/a.png')).toBe(false);
    expect(isAllowedImageDataUrl('data:image/png;base64,abc"><script>')).toBe(false);
    expect(splitDataUrl(PNG)).toEqual({ mimeType: 'image/png', data: 'iVBORw0KGgo=' });
  });
  it('builds image parts for each API', () => {
    const msgs = [{ role: 'user' as const, content: 'What is this?', images: [PNG, 'data:image/svg+xml;base64,x'] }];
    const openai = JSON.parse(buildChatRequest('lmstudio', 'http://127.0.0.1:1234/v1', null, 'm', msgs).body!) as { messages: { content: unknown }[] };
    expect(openai.messages[0]!.content).toEqual([
      { type: 'text', text: 'What is this?' },
      { type: 'image_url', image_url: { url: PNG } },
    ]);
    const anthropic = JSON.parse(buildChatRequest('anthropic', 'https://api.anthropic.com', 'k', 'm', msgs).body!) as { messages: { content: unknown[] }[] };
    expect(anthropic.messages[0]!.content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } });
    const gemini = JSON.parse(buildChatRequest('gemini', 'https://generativelanguage.googleapis.com', 'k', 'm', msgs).body!) as { contents: { parts: unknown[] }[] };
    expect(gemini.contents[0]!.parts).toEqual([{ inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } }, { text: 'What is this?' }]);
  });
});

describe('answers without streaming', () => {
  it('asks for the whole answer and reads it', () => {
    const body = JSON.parse(buildChatRequest('magnitude', 'http://127.0.0.1:10100/inference/v1', null, 'm', [{ role: 'user', content: 'x' }], { params: { stream: false }, includeUsage: true }).body!) as Record<string, unknown>;
    expect(body['stream']).toBe(false);
    expect(body['stream_options']).toBeUndefined();
    const part = parseCompletion(JSON.stringify({ choices: [{ message: { content: '42', reasoning_content: 'hm' }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 1 }, timings: { predicted_per_second: 30 } }));
    expect(part).toEqual({ text: '42', reasoning: 'hm', usage: { promptTokens: 5, completionTokens: 1 }, finishReason: 'stop', timings: { predictedPerSecond: 30 } });
    expect(parseCompletion('{"error":"x"}')).toBeNull();
  });
});
