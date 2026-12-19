import { describe, expect, it } from 'vitest';
import { BENCHMARK_TASKS, checkAnswer, finalAnswer, numbersIn, summarize, type BenchmarkRun } from '../../src/shared/ai-benchmark';

const task = (id: string) => BENCHMARK_TASKS.find((t) => t.id === id)!;

describe('benchmark answer checks', () => {
  it('reads the "Answer:" line, or the last line', () => {
    expect(finalAnswer('Subtract 7: 3x = 15\nAnswer: x = 5')).toBe('x = 5');
    expect(finalAnswer('<think>hmm 7</think>\n**Answer:** $\\boxed{9}$')).toBe('9');
    expect(finalAnswer('so it is\n14')).toBe('14');
  });
  it('accepts the right numbers and rejects hedged or wrong ones', () => {
    expect(checkAnswer(task('algebra-linear'), 'Answer: x = 5')).toBe(true);
    expect(checkAnswer(task('algebra-linear'), 'Answer: 5 or 7')).toBe(false);
    expect(checkAnswer(task('algebra-quadratic'), 'Answer: x = 3, x = 2')).toBe(true);
    expect(checkAnswer(task('algebra-quadratic'), 'Answer: x = 2')).toBe(false);
    expect(checkAnswer(task('algebra-log'), 'Answer: x = 9, since 2^3 = 8')).toBe(true);
    expect(checkAnswer(task('geometry-circle'), 'Answer: 28.27')).toBe(true);
    expect(checkAnswer(task('geometry-circle'), 'Answer: 28,27')).toBe(true);
    expect(checkAnswer(task('geometry-circle'), 'Answer: 28.3')).toBe(false);
    expect(checkAnswer(task('reading-hours'), 'Answer: 14:00')).toBe(true);
    expect(checkAnswer(task('reading-hours'), 'Answer: 17:00')).toBe(false);
    expect(checkAnswer(task('logic-syllogism'), 'Answer: Yes')).toBe(true);
    expect(checkAnswer(task('logic-syllogism'), 'Answer: No')).toBe(false);
    expect(checkAnswer(task('logic-order'), 'Answer: Clara')).toBe(true);
    expect(checkAnswer(task('vision-colour'), 'Answer: Red')).toBe(true);
    expect(numbersIn('x = -1/2')).toEqual([-0.5]);
  });
  it('sums up accuracy and speeds per connection without inventing figures', () => {
    const stats = (tps?: number) => ({ requestId: 'r', providerId: 'a', model: 'm', startedAt: 0, totalMs: 1, outcome: 'done' as const, ...(tps ? { tokensPerSecond: tps } : {}) });
    const run: BenchmarkRun = {
      id: 'x',
      startedAt: 0,
      categories: ['algebra'],
      results: [
        { taskId: 'algebra-linear', category: 'algebra', providerId: 'a', providerName: 'LM', model: 'm', correct: true, answer: '5', stats: stats(10) },
        { taskId: 'algebra-log', category: 'algebra', providerId: 'a', providerName: 'LM', model: 'm', correct: false, answer: '8', stats: stats(20) },
        { taskId: 'vision-colour', category: 'vision', providerId: 'a', providerName: 'LM', model: 'm', correct: null, answer: '', skipped: 'no-image-input' },
      ],
    };
    const [s] = summarize(run);
    expect(s).toMatchObject({ correct: 1, answered: 2, tokensPerSecond: 15 });
    expect(s?.serverTokensPerSecond).toBeUndefined();
  });
});
