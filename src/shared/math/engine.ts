/**
 * The Math Tutor's checking engine. It never runs code written by a model: expressions are
 * parsed by math.js into a syntax tree and evaluated in a restricted math.js instance in which
 * functions that could define or load anything (import, createUnit, evaluate, parse...) throw.
 *
 * It checks answers numerically in real numbers: it substitutes each answer into the
 * equation, finds where the expressions are defined (the domain), looks for roots the answer
 * missed, solves inequalities by the method of intervals, and compares derivatives at sample
 * points. These are numeric checks with stated tolerances, not symbolic proofs, and the
 * interface says so.
 */
import { all, create, type FactoryFunctionMap, type MathNode } from 'mathjs';

const factories = all as FactoryFunctionMap;

const math = create(factories, { predictable: true });
// Kept before the functions below are disabled for expressions (math.js security advice).
const parseExpression = math.parse;
const blocked = () => {
  throw new Error('This function is not available here.');
};
// math.js's own security advice: disable functions that could change the instance or parse
// more expressions from inside an expression.
math.import(
  {
    import: blocked,
    createUnit: blocked,
    evaluate: blocked,
    parse: blocked,
    simplify: blocked,
    derivative: blocked,
    resolve: blocked,
    reviver: blocked,
    compile: blocked,
  },
  { override: true },
);
const derivativeOf = create(factories, { predictable: true }).derivative;

export type Relation = '=' | '<' | '>' | '<=' | '>=';

export interface Problem {
  kind: 'equation' | 'inequality' | 'expression';
  /** The text as normalized for parsing, for showing back to the user. */
  text: string;
  lhs: string;
  rhs: string;
  relation: Relation | null;
  variable: string | null;
}

const KNOWN = new Set(['e', 'pi', 'PI', 'E', 'i', 'Infinity', 'true', 'false']);

/** Turns school notation and simple LaTeX into math.js syntax. */
export function normalizeMath(input: string): string {
  let s = input.trim();
  // LaTeX
  for (let i = 0; i < 4; i++) s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
  s = s
    .replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]*)\}/g, 'nthRoot($2, $1)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)')
    .replace(/\\log_\{?([0-9a-z]+)\}?\s*\(([^()]*)\)/gi, 'log($2, $1)')
    .replace(/\\(?:left|right)/g, '')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\leq?|\\le\b/g, '<=')
    .replace(/\\geq?|\\ge\b/g, '>=')
    .replace(/\\pi/g, 'pi')
    .replace(/\\(sin|cos|tan|cot|ln|log|arcsin|arccos|arctan)\b/g, '$1')
    .replace(/[{}]/g, (c) => (c === '{' ? '(' : ')'))
    .replace(/\$/g, '');
  // Unicode and school notation
  s = s
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤|⩽/g, '<=')
    .replace(/≥|⩾/g, '>=')
    .replace(/π/g, 'pi')
    .replace(/∞/g, 'Infinity')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9a-z.]+)/gi, 'sqrt($1)')
    .replace(/\blog_\(?([0-9a-z.]+)\)?\s*\(([^()]*)\)/gi, 'log($2, $1)')
    .replace(/\blg\s*\(/g, 'log10(')
    .replace(/\bln\s*\(/g, 'log(')
    .replace(/\btg\s*\(/g, 'tan(')
    .replace(/\bctg\s*\(/g, 'cot(')
    .replace(/\barc(sin|cos|tan)\s*\(/g, 'a$1(')
    .replace(/\s+/g, ' ');
  return s.trim();
}

/** Splits "lhs op rhs" into a problem. Only one relation is supported. */
export function parseProblem(input: string): Problem {
  const text = normalizeMath(input);
  const match = /^(.*?)(<=|>=|=|<|>)(.*)$/.exec(text);
  if (match && !/(<=|>=|=|<|>)/.test(match[3] as string)) {
    const relation = match[2] as Relation;
    const lhs = (match[1] as string).trim();
    const rhs = (match[3] as string).trim();
    if (!lhs || !rhs) throw new Error('Both sides are needed.');
    parseExpression(lhs);
    parseExpression(rhs);
    return { kind: relation === '=' ? 'equation' : 'inequality', text, lhs, rhs, relation, variable: variableOf([lhs, rhs]) };
  }
  if (/(<=|>=|=|<|>)/.test(text)) throw new Error('Only one =, <, >, <= or >= is supported.');
  parseExpression(text);
  return { kind: 'expression', text, lhs: text, rhs: '0', relation: null, variable: variableOf([text]) };
}

function variableOf(expressions: string[]): string | null {
  const names = new Set<string>();
  for (const e of expressions) {
    parseExpression(e).traverse((node: MathNode, _path: string, parent: MathNode | null) => {
      if (node.type === 'SymbolNode') {
        const name = (node as unknown as { name: string }).name;
        const isCall = parent?.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === node;
        if (!isCall && !KNOWN.has(name)) names.add(name);
      }
    });
  }
  if (names.size > 1) throw new Error(`More than one unknown: ${[...names].join(', ')}.`);
  return [...names][0] ?? null;
}

type RealFn = (x: number) => number;

/** A real-valued function of the variable: NaN where it is not defined in real numbers. */
export function realFunction(expression: string, variable: string | null): RealFn {
  const compiled = parseExpression(expression).compile();
  return (x: number) => {
    try {
      const v = compiled.evaluate(variable ? { [variable]: x } : {}) as unknown;
      return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN;
    }
  };
}

/** Evaluates a constant like "-1/2" or "3 + sqrt(2)". */
export function evaluateConstant(text: string): number {
  const v = realFunction(normalizeMath(text), null)(0);
  if (!Number.isFinite(v)) throw new Error(`"${text}" is not a real number.`);
  return v;
}

export interface Interval {
  from: number;
  to: number;
  fromClosed: boolean;
  toClosed: boolean;
}

export const RANGE: [number, number] = [-100, 100];
const STEPS = 8000;

/** Where both sides are defined, as intervals within RANGE, found by sampling. */
export function domainOf(fns: RealFn[], range = RANGE): Interval[] {
  const defined = (x: number) => fns.every((f) => Number.isFinite(f(x)));
  const step = (range[1] - range[0]) / STEPS;
  const out: Interval[] = [];
  let start: number | null = null;
  const edge = (a: number, b: number) => {
    // Bisect between a defined and an undefined point.
    let lo = a;
    let hi = b;
    const left = defined(lo);
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (defined(mid) === left) lo = mid;
      else hi = mid;
    }
    return left ? lo : hi;
  };
  let prev = range[0];
  let prevDefined = defined(prev);
  if (prevDefined) start = prev;
  for (let i = 1; i <= STEPS; i++) {
    const x = range[0] + i * step;
    const d = defined(x);
    if (d && !prevDefined) start = edge(prev, x);
    if (!d && prevDefined && start !== null) {
      const end = edge(prev, x);
      out.push({ from: start, to: end, fromClosed: defined(start), toClosed: defined(end) });
      start = null;
    }
    prev = x;
    prevDefined = d;
  }
  if (start !== null) out.push({ from: start, to: range[1], fromClosed: defined(start), toClosed: true });
  // A single excluded point (x = 0 in 1/x) shows as two intervals; snap the edges to it.
  return out.map((iv) => ({ ...iv, from: snap(iv.from), to: snap(iv.to) }));
}

function snap(v: number): number {
  const r = Math.round(v * 1e6) / 1e6;
  const n = Math.round(r);
  return Math.abs(r - n) < 1e-6 ? n : r;
}

/** Real roots of f within RANGE: sign changes refined by bisection, and touching zeros. */
export function rootsOf(f: RealFn, range = RANGE): number[] {
  const step = (range[1] - range[0]) / STEPS;
  const roots: number[] = [];
  const add = (x: number) => {
    const s = snap(x);
    if (!roots.some((r) => Math.abs(r - s) < 1e-5)) roots.push(s);
  };
  let x0 = range[0];
  let y0 = f(x0);
  for (let i = 1; i <= STEPS; i++) {
    const x1 = range[0] + i * step;
    const y1 = f(x1);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      if (y0 === 0) add(x0);
      else if (y0 * y1 < 0) {
        let lo = x0;
        let hi = x1;
        for (let k = 0; k < 80; k++) {
          const mid = (lo + hi) / 2;
          const ym = f(mid);
          if (!Number.isFinite(ym)) break;
          if (f(lo) * ym <= 0) hi = mid;
          else lo = mid;
        }
        const r = (lo + hi) / 2;
        // A sign change across a pole (1/x) is not a root.
        if (Math.abs(f(r)) < 1e-6 * Math.max(1, Math.abs(y0), Math.abs(y1)) || Math.abs(f(r)) < 1e-7) add(r);
      }
    } else if (Number.isFinite(y0) && Math.abs(y0) < 1e-9) add(x0);
    x0 = x1;
    y0 = y1;
  }
  if (Number.isFinite(y0) && Math.abs(y0) < 1e-9) add(x0);
  // Zeros where the graph only touches the axis (x^2 = 0): local minima of |f| near 0.
  for (let i = 1; i < STEPS; i++) {
    const a = range[0] + (i - 1) * step;
    const b = range[0] + i * step;
    const c = range[0] + (i + 1) * step;
    const [fa, fb, fc] = [Math.abs(f(a)), Math.abs(f(b)), Math.abs(f(c))];
    if (fb <= fa && fb <= fc && fb < 1e-3) {
      let lo = a;
      let hi = c;
      for (let k = 0; k < 100; k++) {
        const m1 = lo + (hi - lo) / 3;
        const m2 = hi - (hi - lo) / 3;
        if (Math.abs(f(m1)) < Math.abs(f(m2))) hi = m2;
        else lo = m1;
      }
      const r = (lo + hi) / 2;
      if (Math.abs(f(r)) < 1e-9) add(r);
    }
  }
  return roots.sort((a, b) => a - b);
}

export interface AnswerCheck {
  value: number;
  text: string;
  /** In the domain (both sides defined in real numbers). */
  defined: boolean;
  /** The equation holds (within tolerance) or, for inequalities, the value satisfies it. */
  holds: boolean;
  residual: number;
}

export interface EquationCheck {
  problem: Problem;
  domain: Interval[];
  roots: number[];
  answers: AnswerCheck[];
  /** Roots the engine found in RANGE that are not among the answers. */
  missing: number[];
  /** So many roots (a periodic equation, sin x = 0) that missed roots are not judged. */
  periodic: boolean;
}

/** Above this many roots in RANGE the equation is treated as periodic (sin x = 0 has 64). */
export const PERIODIC_ROOTS = 20;

const TOL = 1e-6;

function holdsAt(problem: Problem, l: number, r: number): boolean {
  const scale = Math.max(1, Math.abs(l), Math.abs(r));
  switch (problem.relation) {
    case '=':
      return Math.abs(l - r) <= TOL * scale;
    case '<':
      return l < r - TOL * scale;
    case '>':
      return l > r + TOL * scale;
    case '<=':
      return l <= r + TOL * scale;
    case '>=':
      return l >= r - TOL * scale;
    default:
      return false;
  }
}

export function checkEquation(input: string, answers: string[]): EquationCheck {
  const problem = parseProblem(input);
  if (problem.kind !== 'equation') throw new Error('This is not an equation.');
  const L = realFunction(problem.lhs, problem.variable);
  const R = realFunction(problem.rhs, problem.variable);
  const g: RealFn = (x) => L(x) - R(x);
  const domain = domainOf([L, R]);
  const roots = problem.variable ? rootsOf(g) : [];
  const checked: AnswerCheck[] = answers.map((text) => {
    const value = evaluateConstant(text);
    const l = L(value);
    const r = R(value);
    const defined = Number.isFinite(l) && Number.isFinite(r);
    return { value, text, defined, holds: defined && holdsAt(problem, l, r), residual: defined ? Math.abs(l - r) : NaN };
  });
  const periodic = roots.length > PERIODIC_ROOTS;
  const missing = periodic ? [] : roots.filter((root) => !checked.some((a) => a.holds && Math.abs(a.value - root) < 1e-4));
  return { problem, domain, roots: periodic ? [] : roots, answers: checked, missing, periodic };
}

export interface SignInterval extends Interval {
  sign: '+' | '-' | 'undefined';
}

export interface InequalityCheck {
  problem: Problem;
  domain: Interval[];
  /** Zeros of lhs − rhs and edges of the domain, in order. */
  points: number[];
  signs: SignInterval[];
  solution: Interval[];
}

/** The method of intervals for lhs (relation) rhs: zeros, domain edges, the sign between them. */
export function solveInequality(input: string): InequalityCheck {
  const problem = parseProblem(input);
  if (problem.kind !== 'inequality' || !problem.variable) throw new Error('This is not an inequality in one unknown.');
  const L = realFunction(problem.lhs, problem.variable);
  const R = realFunction(problem.rhs, problem.variable);
  const g: RealFn = (x) => L(x) - R(x);
  const domain = domainOf([L, R]);
  const zeros = rootsOf(g);
  const edges = domain.flatMap((d) => [d.from, d.to]).filter((x) => x > RANGE[0] && x < RANGE[1]);
  const points = [...new Set([...zeros, ...edges].map(snap))].sort((a, b) => a - b);
  const bounds = [RANGE[0], ...points, RANGE[1]];
  const signs: SignInterval[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const from = bounds[i] as number;
    const to = bounds[i + 1] as number;
    if (to - from < 1e-9) continue;
    const mid = (from + to) / 2;
    const v = g(mid);
    signs.push({ from, to, fromClosed: false, toClosed: false, sign: Number.isFinite(v) ? (v > 0 ? '+' : '-') : 'undefined' });
  }
  const strict = problem.relation === '<' || problem.relation === '>';
  const wantPositive = problem.relation === '>' || problem.relation === '>=';
  const solution: Interval[] = [];
  const pointHolds = (x: number) => {
    const l = L(x);
    const r = R(x);
    return Number.isFinite(l) && Number.isFinite(r) && holdsAt(problem, l, r);
  };
  for (const s of signs) {
    if (s.sign === 'undefined' || (s.sign === '+') !== wantPositive) continue;
    const iv: Interval = { from: s.from, to: s.to, fromClosed: !strict && s.from > RANGE[0] && pointHolds(s.from), toClosed: !strict && s.to < RANGE[1] && pointHolds(s.to) };
    const last = solution[solution.length - 1];
    if (last && Math.abs(last.to - iv.from) < 1e-9 && (last.toClosed || pointHolds(iv.from))) {
      last.to = iv.to;
      last.toClosed = iv.toClosed;
    } else solution.push(iv);
  }
  // Isolated points where ≤ / ≥ holds with equality (x^2 <= 0 at x = 0).
  if (!strict) {
    for (const z of zeros) {
      if (!solution.some((iv) => z >= iv.from - 1e-9 && z <= iv.to + 1e-9)) solution.push({ from: z, to: z, fromClosed: true, toClosed: true });
    }
    solution.sort((a, b) => a.from - b.from);
  }
  return { problem, domain, points, signs, solution };
}

/** Parses interval notation such as "(-∞; 2] ∪ [3, +∞)" or "{2}". */
export function parseIntervals(text: string): Interval[] {
  const s = normalizeMath(text)
    .replace(/\+?\binf(inity)?\b/gi, (m) => (m.startsWith('+') ? '+Infinity' : 'Infinity'))
    .replace(/∪|\bU\b|\bили\b|\bor\b/gi, '|');
  const out: Interval[] = [];
  for (const part of s.split('|').map((p) => p.trim()).filter(Boolean)) {
    const m = /^([[(])\s*([^,;]+?)\s*[,;]\s*([^\])]+?)\s*([\])])$/.exec(part);
    if (m) {
      const value = (v: string) => (/^\+?Infinity$/.test(v) ? RANGE[1] : /^-Infinity$/.test(v) ? RANGE[0] : evaluateConstant(v));
      out.push({ from: value(m[2] as string), to: value(m[3] as string), fromClosed: m[1] === '[', toClosed: m[4] === ']' });
      continue;
    }
    const single = /^\{\s*(.+)\s*\}$/.exec(part);
    if (single) {
      const v = evaluateConstant(single[1] as string);
      out.push({ from: v, to: v, fromClosed: true, toClosed: true });
      continue;
    }
    throw new Error(`Cannot read "${part}" as an interval.`);
  }
  return out;
}

const inside = (x: number, list: Interval[]) => list.some((iv) => (x > iv.from && x < iv.to) || (x === iv.from && iv.fromClosed) || (x === iv.to && iv.toClosed));

/** Compares two sets of intervals at many sample points and at every endpoint. */
export function sameIntervals(a: Interval[], b: Interval[]): boolean {
  const points = new Set<number>();
  for (const iv of [...a, ...b]) {
    points.add(iv.from);
    points.add(iv.to);
  }
  const ends = [...points].sort((x, y) => x - y);
  const probes = [...ends];
  for (let i = 0; i < ends.length - 1; i++) probes.push(((ends[i] as number) + (ends[i + 1] as number)) / 2);
  for (let x = RANGE[0] + 0.37; x < RANGE[1]; x += 0.73) probes.push(x);
  return probes.every((x) => inside(x, a) === inside(x, b));
}

/** Compares a claimed derivative with the derivative math.js computes, at sample points. */
export function checkDerivative(fn: string, claimed: string): { correct: boolean; expected: string; variable: string | null } {
  const f = normalizeMath(fn);
  const variable = variableOf([f]) ?? 'x';
  const expected = derivativeOf(f, variable).toString();
  const E = realFunction(expected, variable);
  const C = realFunction(normalizeMath(claimed), variableOf([normalizeMath(claimed)]) ?? variable);
  let compared = 0;
  for (let i = 0; i < 60; i++) {
    const x = -7.3 + i * 0.29;
    const e = E(x);
    const c = C(x);
    if (!Number.isFinite(e) || !Number.isFinite(c)) continue;
    compared++;
    if (Math.abs(e - c) > 1e-6 * Math.max(1, Math.abs(e))) return { correct: false, expected, variable };
  }
  return { correct: compared >= 10, expected, variable };
}

/** A short readable form of a number: integers, simple fractions, else 6 decimals. */
export function formatValue(v: number): string {
  if (v >= RANGE[1]) return '+∞';
  if (v <= RANGE[0]) return '−∞';
  if (Number.isInteger(v)) return String(v);
  for (let d = 2; d <= 64; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-9) return `${n}/${d}`;
  }
  return String(Math.round(v * 1e6) / 1e6);
}

export function formatIntervals(list: Interval[]): string {
  if (!list.length) return '∅';
  return list
    .map((iv) =>
      iv.from === iv.to
        ? `{${formatValue(iv.from)}}`
        : `${iv.fromClosed && iv.from > RANGE[0] ? '[' : '('}${formatValue(iv.from)}; ${formatValue(iv.to)}${iv.toClosed && iv.to < RANGE[1] ? ']' : ')'}`,
    )
    .join(' ∪ ');
}
