import { describe, expect, it } from 'vitest';
import {
  checkDerivative,
  checkEquation,
  formatIntervals,
  normalizeMath,
  parseIntervals,
  parseProblem,
  realFunction,
  sameIntervals,
  solveInequality,
} from '../../src/shared/math/engine';

describe('reading school notation', () => {
  it('normalizes symbols and simple LaTeX', () => {
    expect(normalizeMath('√(x+3) = x − 3')).toBe('sqrt(x+3) = x - 3');
    expect(normalizeMath('\\frac{1}{x} \\leq 2')).toBe('((1)/(x)) <= 2');
    expect(normalizeMath('log_2(x - 1) = 3')).toBe('log(x - 1, 2) = 3');
    expect(normalizeMath('x² ≥ 4')).toBe('x^2 >= 4');
  });
  it('finds the unknown and refuses two', () => {
    expect(parseProblem('2x + 1 = 7').variable).toBe('x');
    expect(() => parseProblem('x + y = 1')).toThrow(/More than one unknown/);
  });
  it('never runs code: functions that could load or define things are disabled', () => {
    expect(Number.isNaN(realFunction('evaluate("1+1")', null)(0))).toBe(true);
    expect(Number.isNaN(realFunction('import({a: 1})', null)(0))).toBe(true);
    expect(() => parseProblem('x = 1; y = 2')).toThrow();
  });
});

describe('equations', () => {
  it('checks roots, the domain and extraneous roots of an irrational equation', () => {
    const c = checkEquation('sqrt(x + 3) = x - 3', ['6', '1']);
    expect(c.answers.map((a) => a.holds)).toEqual([true, false]);
    expect(c.answers[1]?.defined).toBe(true);
    expect(c.missing).toEqual([]);
    expect(formatIntervals(c.domain)).toBe('[-3; +∞)');
  });
  it('finds roots the answer missed', () => {
    const c = checkEquation('x^2 - 5x + 6 = 0', ['2']);
    expect(c.missing).toEqual([3]);
  });
  it('finds a double root that only touches the axis', () => {
    expect(checkEquation('(x - 1)^2 = 0', []).roots).toEqual([1]);
  });
  it('handles logarithms and a point outside the domain', () => {
    const c = checkEquation('log_2(x - 1) = 3', ['9', '-7']);
    expect(c.answers.map((a) => [a.defined, a.holds])).toEqual([
      [true, true],
      [false, false],
    ]);
  });
  it('does not take a pole for a root', () => {
    expect(checkEquation('1/x = 0', []).roots).toEqual([]);
  });
});

describe('inequalities: method of intervals', () => {
  it('solves a rational inequality with the excluded point', () => {
    const r = solveInequality('(x - 2)/(x + 1) >= 0');
    expect(formatIntervals(r.solution)).toBe('(−∞; -1) ∪ [2; +∞)');
    expect(r.points).toEqual([-1, 2]);
  });
  it('keeps an isolated point', () => {
    expect(formatIntervals(solveInequality('x^2 <= 0').solution)).toBe('{0}');
  });
  it('compares a claimed answer with the solution', () => {
    const r = solveInequality('x^2 - 4 > 0');
    expect(sameIntervals(r.solution, parseIntervals('(-∞; -2) ∪ (2; +∞)'))).toBe(true);
    expect(sameIntervals(r.solution, parseIntervals('(-∞; -2] ∪ [2; +∞)'))).toBe(false);
  });
});

describe('derivatives', () => {
  it('compares a claimed derivative at sample points', () => {
    expect(checkDerivative('x^3 + sin(x)', '3x^2 + cos(x)').correct).toBe(true);
    expect(checkDerivative('x^3 + sin(x)', '3x^2 - cos(x)').correct).toBe(false);
  });
});

import { readTutorLines, splitAnswer, tutorInstruction } from '../../src/shared/math/tutor';

describe('tutor lines', () => {
  it('reads Task, Check and Answer from an answer', () => {
    const text = 'Task: √(x+3) = x − 3\n... steps ...\n**Check:** sqrt(x + 3) = x - 3\nAnswer: x = 6';
    expect(readTutorLines(text)).toEqual({ task: '√(x+3) = x − 3', check: 'sqrt(x + 3) = x - 3', answers: ['6'] });
    expect(readTutorLines('Check: none\nAnswer: 42').check).toBeUndefined();
  });
  it('splits values and keeps intervals whole', () => {
    expect(splitAnswer('x = 2, x = 3')).toEqual(['2', '3']);
    expect(splitAnswer('(-inf; -1) U [2; +inf)')).toEqual(['(-inf; -1) U [2; +inf)']);
  });
  it('never asks for the answer in a hint', () => {
    expect(tutorInstruction('hint', 'equations', 'Russian', false)).toMatch(/Do not solve/);
    expect(tutorInstruction('solve', 'equations', 'Russian', true)).toMatch(/^The task is in the attached photo/);
  });
});

describe('periodic equations', () => {
  it('checks the given answers but does not call the rest missing', () => {
    const c = checkEquation('sin(x) = 0', ['pi', '1']);
    expect(c.periodic).toBe(true);
    expect(c.missing).toEqual([]);
    expect(c.answers.map((a) => a.holds)).toEqual([true, false]);
  });
});
