/**
 * AI Benchmark: the same short tasks, with the same settings, sent to each chosen connection.
 * Every task has a known answer that is checked automatically, so a fast model that answers
 * wrongly does not look good. Speeds come from the requests themselves (Aether's measurement,
 * and the server's own when it reports one). Nothing here is a fixed or invented figure.
 */
import { msg } from './i18n';
import type { AiRequestStats } from './ai';

export type BenchmarkCategory = 'algebra' | 'geometry' | 'logic' | 'coding' | 'reading' | 'vision';

export const BENCHMARK_CATEGORIES: { id: BenchmarkCategory; name: string }[] = [
  { id: 'algebra', name: msg('Algebra') },
  { id: 'geometry', name: msg('Geometry') },
  { id: 'logic', name: msg('Logic') },
  { id: 'coding', name: msg('Programming') },
  { id: 'reading', name: msg('Reading comprehension') },
  { id: 'vision', name: msg('Images (Vision)') },
];

type Check = { numbers: number[]; tolerance?: number } | { words: RegExp };

export interface BenchmarkTask {
  id: string;
  category: BenchmarkCategory;
  prompt: string;
  /** Shown next to the result, so the user can judge the check too. */
  expected: string;
  check: Check;
  image?: string;
}

/** A 16×16 red square (PNG), for the Vision task. */
const RED_SQUARE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGO4IyJCEmIY1TCqYfhqAAACcQQQFwFJQgAAAABJRU5ErkJggg==';

export const BENCHMARK_TASKS: readonly BenchmarkTask[] = [
  { id: 'algebra-linear', category: 'algebra', prompt: 'Solve for x: 3x + 7 = 22.', expected: 'x = 5', check: { numbers: [5] } },
  { id: 'algebra-quadratic', category: 'algebra', prompt: 'Solve x^2 - 5x + 6 = 0. Give all real roots.', expected: 'x = 2, x = 3', check: { numbers: [2, 3] } },
  { id: 'algebra-log', category: 'algebra', prompt: 'Solve log_2(x - 1) = 3.', expected: 'x = 9', check: { numbers: [9] } },
  { id: 'geometry-hypotenuse', category: 'geometry', prompt: 'A right triangle has legs 6 and 8. How long is the hypotenuse?', expected: '10', check: { numbers: [10] } },
  { id: 'geometry-circle', category: 'geometry', prompt: 'What is the area of a circle with radius 3? Give the number rounded to two decimal places.', expected: '28.27', check: { numbers: [28.27], tolerance: 0.011 } },
  {
    id: 'logic-syllogism',
    category: 'logic',
    prompt: 'All bloops are razzies and all razzies are lazzies. Are all bloops definitely lazzies? Answer yes or no.',
    expected: 'yes',
    check: { words: /^(yes|да|ha)\b/i },
  },
  { id: 'logic-order', category: 'logic', prompt: 'Anna is older than Ben. Ben is older than Clara. Who is the youngest? Answer with the name only.', expected: 'Clara', check: { words: /\bclara\b/i } },
  { id: 'coding-python', category: 'coding', prompt: 'What does this Python code print? Reply with the output only.\n\nprint(sum(i * i for i in range(4)))', expected: '14', check: { numbers: [14] } },
  {
    id: 'coding-js',
    category: 'coding',
    prompt: 'What does this JavaScript print? Reply with the output only.\n\nconsole.log([1, 2, 3].map((x) => x * 2).filter((x) => x > 2).length)',
    expected: '2',
    check: { numbers: [2] },
  },
  {
    id: 'reading-hours',
    category: 'reading',
    prompt: 'Text: "The library opens at 9:00 and closes at 17:00 on weekdays. On Saturdays it closes three hours earlier, and on Sundays it is closed."\n\nQuestion: At what hour does the library close on Saturdays? Give the time in 24-hour format.',
    expected: '14:00',
    check: { numbers: [14], tolerance: 0 },
  },
  {
    id: 'reading-count',
    category: 'reading',
    prompt: 'Text: "Mira bought four apples, gave one to Tom, then bought three more and ate two."\n\nQuestion: How many apples does Mira have now? Give the number only.',
    expected: '4',
    check: { numbers: [4] },
  },
  { id: 'vision-colour', category: 'vision', prompt: 'What single colour fills this image? Answer with one word.', expected: 'red', check: { words: /\b(red|красн\w*|qizil)\b/i }, image: RED_SQUARE },
];

/** Every benchmark request carries the same instructions and settings. */
export const BENCHMARK_SYSTEM_PROMPT = 'Solve the task. Keep any working short. End with one line of the form "Answer: <final answer>".';
/**
 * Every value a connection may set for itself is fixed here, so two connections (for example
 * Magnitude and LM Studio with the same model) answer under exactly the same settings: null means
 * "not sent", which leaves the server's own default, and the connection's own system prompt,
 * top P, top K, repeat penalty, stop words, seed and reasoning effort are left out.
 */
export const BENCHMARK_PARAMS = {
  temperature: 0,
  maxTokens: 1024,
  topP: null,
  topK: null,
  repeatPenalty: null,
  seed: null,
  stop: [],
  reasoningEffort: null,
  systemPrompt: '',
} as const;

/** The part of an answer that is checked: the "Answer:" line, or else the last line. */
export function finalAnswer(text: string): string {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  const marked = [...lines].reverse().find((l) => /^\**\s*(final\s+)?answer\s*[:：]/i.test(l));
  const line = marked ?? lines[lines.length - 1] ?? '';
  return line
    .replace(/^\**\s*(final\s+)?answer\s*[:：]\s*/i, '')
    .replace(/\\boxed\{([^}]*)\}/g, '$1')
    .replace(/[*$`]/g, '')
    .trim();
}

/** Numbers written in an answer (also "x = -2", "3,5" as a decimal comma, "1/2"). */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/-?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?/g)) {
    const raw = m[0].replace(/\s/g, '');
    if (raw.includes('/')) {
      const [a, b] = raw.split('/').map((x) => Number(x.replace(',', '.')));
      if (b) out.push((a as number) / b);
    } else out.push(Number(raw.replace(',', '.')));
  }
  return out.filter(Number.isFinite);
}

export function checkAnswer(task: BenchmarkTask, answerText: string): boolean {
  const answer = finalAnswer(answerText);
  if ('words' in task.check) return task.check.words.test(answer);
  const found = numbersIn(answer);
  const tol = task.check.tolerance ?? 1e-6;
  // The first numbers of the answer must be exactly the expected ones (in any order), so
  // "2 or 5" fails for 2, while a short reason after the answer ("x = 9, since 2^3 = 8") passes.
  const expected = task.check.numbers;
  const all = [...new Set(found.map((n) => Math.round(n * 1e6) / 1e6))];
  // Offering alternatives ("5 or 7") is not an answer.
  if (all.length > expected.length && /\b(or|или|yoki)\b/i.test(answer)) return false;
  const unique = all.slice(0, expected.length);
  const match = (a: number, b: number) => Math.abs(a - b) <= tol;
  return unique.length === expected.length && expected.every((n) => unique.some((f) => match(f, n))) && unique.every((f) => expected.some((n) => match(f, n)));
}

export interface BenchmarkResult {
  taskId: string;
  category: BenchmarkCategory;
  providerId: string;
  providerName: string;
  model: string;
  /** null when the task was not run (for example Vision on a model without image input). */
  correct: boolean | null;
  answer: string;
  skipped?: string;
  error?: string;
  stats?: AiRequestStats;
}

export interface BenchmarkRun {
  id: string;
  startedAt: number;
  finishedAt?: number;
  categories: BenchmarkCategory[];
  results: BenchmarkResult[];
  cancelled?: boolean;
}

export interface BenchmarkSummary {
  providerId: string;
  providerName: string;
  model: string;
  correct: number;
  answered: number;
  /** Aether's measurement, averaged over answered tasks. */
  tokensPerSecond?: number;
  /** The server's own figures, when it reported them. */
  promptTokensPerSecond?: number;
  serverTokensPerSecond?: number;
  ttftMs?: number;
}

const avg = (values: (number | undefined)[]) => {
  const list = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : undefined;
};

export function summarize(run: BenchmarkRun): BenchmarkSummary[] {
  const groups = new Map<string, BenchmarkResult[]>();
  for (const r of run.results) {
    const key = `${r.providerId}|${r.model}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].map((list) => {
    const first = list[0] as BenchmarkResult;
    const answered = list.filter((r) => r.correct !== null);
    const stats = answered.map((r) => r.stats).filter((s): s is AiRequestStats => !!s && s.outcome === 'done');
    const summary: BenchmarkSummary = {
      providerId: first.providerId,
      providerName: first.providerName,
      model: first.model,
      correct: answered.filter((r) => r.correct).length,
      answered: answered.length,
    };
    const fields: [keyof BenchmarkSummary, number | undefined][] = [
      ['tokensPerSecond', avg(stats.map((s) => s.tokensPerSecond))],
      ['promptTokensPerSecond', avg(stats.map((s) => s.promptTokensPerSecond))],
      ['serverTokensPerSecond', avg(stats.map((s) => s.serverTokensPerSecond))],
      ['ttftMs', avg(stats.map((s) => s.ttftMs))],
    ];
    for (const [k, v] of fields) if (v !== undefined) (summary as unknown as Record<string, number>)[k] = v;
    return summary;
  });
}
