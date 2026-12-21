/**
 * AI Math Tutor: topics, the six ways to ask, the instructions sent with each, and reading
 * the machine-checkable lines ("Task:", "Check:", "Answer:") back out of an answer, so the
 * engine (engine.ts) can verify the model's result instead of trusting it.
 */
import { msg } from '../i18n';

export const MATH_TOPICS = [
  { id: 'algebra', name: msg('Algebra') },
  { id: 'geometry', name: msg('Geometry') },
  { id: 'trigonometry', name: msg('Trigonometry') },
  { id: 'equations', name: msg('Equations') },
  { id: 'inequalities', name: msg('Inequalities') },
  { id: 'systems', name: msg('Systems of equations') },
  { id: 'irrational', name: msg('Irrational equations') },
  { id: 'logarithms', name: msg('Logarithms') },
  { id: 'functions', name: msg('Functions') },
  { id: 'derivatives', name: msg('Derivatives') },
  { id: 'progressions', name: msg('Progressions') },
  { id: 'probability', name: msg('Probability') },
  { id: 'sat', name: msg('SAT Math') },
] as const;
export type MathTopic = (typeof MATH_TOPICS)[number]['id'];

export const MATH_ACTIONS = [
  { id: 'hint', name: msg('Hint') },
  { id: 'explain', name: msg('Explain the topic') },
  { id: 'solve', name: msg('Solve step by step') },
  { id: 'check', name: msg('Check my solution') },
  { id: 'similar', name: msg('Give a similar problem') },
  { id: 'answer', name: msg('Show the answer') },
] as const;
export type MathAction = (typeof MATH_ACTIONS)[number]['id'];

const LINES =
  'At the very end add two plain-text lines (no LaTeX, no Markdown) for an automatic check: "Check: <the equation or inequality you solved, written with x, ^, sqrt(), log(a, base), <=, >=>" and "Answer: <the values separated by commas, or intervals such as (-inf; 2] U (3; +inf)>". If the task is not an equation or inequality in one unknown, write "Check: none".';

/** Instructions for each way of asking. The mode's own system prompt (Math) comes first. */
export function tutorInstruction(action: MathAction, topic: MathTopic, language: string, hasImage: boolean): string {
  const lang = `Write in ${language}.`;
  const image = hasImage ? 'The task is in the attached photo. First write the task exactly as you read it, on one line starting "Task:". If part of it is unreadable, say so instead of guessing. ' : '';
  const topicName = MATH_TOPICS.find((t) => t.id === topic)?.id ?? topic;
  switch (action) {
    case 'hint':
      return `${image}Give one short hint for the next step only. Do not solve the task and do not give the answer. ${lang}`;
    case 'explain':
      return `Explain the topic "${topicName}" for a grade 10–11 student in simple words: the idea, the rule or formula, a short worked example, and the most common mistake. If a task is given, use it as the example. ${lang}`;
    case 'solve':
      return `${image}Solve step by step. State the domain (where every expression is defined) before solving when it matters, use the method of intervals for inequalities, check every root by substitution and reject roots outside the domain. Mention another way to solve it in one or two sentences if there is one. ${LINES} ${lang}`;
    case 'check':
      return `${image}The student's solution follows the task. Check it line by line. Point to the first mistake, explain why it is wrong in simple words, and show the correct step. Do not rewrite the whole solution unless the student asks. If the solution is correct, say so. ${LINES} ${lang}`;
    case 'similar':
      return `${image}Write one new practice problem of the same type and difficulty, with different numbers. Do not solve it. Put its answer on the last line starting "Answer:". ${lang}`;
    case 'answer':
      return `${image}Give only the final answer, without the solution. ${LINES} ${lang}`;
  }
}

export interface TutorLines {
  task?: string;
  check?: string;
  answers: string[];
}

/** Splits an "Answer:" value into values or intervals ("x = 2, x = 3", "(−∞; 2] ∪ (3; +∞)"). */
export function splitAnswer(value: string): string[] {
  const v = value.replace(/\$|\*\*/g, '').trim();
  if (/[[(].*[,;].*[\])]/.test(v)) return [v];
  return v
    .split(/[,;]|\bor\b|\bи\b|\bили\b/)
    .map((part) => part.trim().replace(/^[a-z]\s*[=≈]\s*/i, '').trim())
    .filter((part) => part && !/^none$/i.test(part));
}

/** Reads the "Task:", "Check:" and "Answer:" lines the tutor asked for. */
export function readTutorLines(text: string): TutorLines {
  const lines = text.replace(/<think>[\s\S]*?<\/think>/gi, '').split('\n');
  const find = (label: string) => {
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = new RegExp(`^\\s*\\**\\s*${label}\\s*[:：]\\**\\s*(.+)$`, 'i').exec(lines[i] as string);
      if (m) return (m[1] as string).replace(/\*+$/, '').replace(/`/g, '').trim();
    }
    return undefined;
  };
  const task = find('Task');
  const check = find('Check');
  const answer = find('Answer');
  return {
    ...(task ? { task } : {}),
    ...(check && !/^none$/i.test(check) ? { check } : {}),
    answers: answer ? splitAnswer(answer) : [],
  };
}

/** The language name for the model, from the interface locale. */
export function languageName(locale: string): string {
  return locale === 'ru' ? 'Russian' : locale === 'uz' ? 'Uzbek (Latin script)' : 'English';
}
