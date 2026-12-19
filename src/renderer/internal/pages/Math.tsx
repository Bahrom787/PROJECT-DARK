/**
 * aether://math — AI Math Tutor for grades 10–11 and SAT. The model explains and solves; the
 * math engine (shared/math/engine.ts) checks the result: it substitutes the answers, finds the
 * domain, looks for missed roots and solves inequalities by the method of intervals. Answers the
 * engine could not check are marked as not checked, never as correct.
 */
import { Calculator, Check, ImagePlus, LineChart, Send, Square, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { formatStats } from '@shared/ai';
import { IMAGE_TYPES, MAX_IMAGES, MAX_IMAGE_CHARS, isAllowedImageDataUrl } from '@shared/ai-images';
import { findMode, resolveModeRequest, systemPromptFor } from '@shared/ai-modes';
import { checkDerivative, checkEquation, formatIntervals, formatValue, parseIntervals, parseProblem, sameIntervals, solveInequality, type EquationCheck, type InequalityCheck } from '@shared/math/engine';
import { MATH_ACTIONS, MATH_TOPICS, languageName, readTutorLines, splitAnswer, tutorInstruction, type MathAction, type MathTopic } from '@shared/math/tutor';
import type { AiRequestStats } from '@shared/ai';
import { networkOfUrl } from '@shared/network';
import { hostOf } from '@shared/url';
import { call, on } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { PageHeader } from '../Shell';

const Markdown = lazy(() => import('@common/chat/Markdown').then((m) => ({ default: m.Markdown })));
const Graph = lazy(() => import('./math/Graph'));

type EngineResult =
  | { kind: 'equation'; result: EquationCheck }
  | { kind: 'inequality'; result: InequalityCheck; claimed: boolean | null }
  | { kind: 'error'; message: string }
  | null;

/** Runs the engine on a task and the answers given for it. */
function runEngine(task: string, answers: string[]): EngineResult {
  if (!task.trim()) return null;
  try {
    const problem = parseProblem(task);
    if (problem.kind === 'equation') return { kind: 'equation', result: checkEquation(task, answers) };
    if (problem.kind === 'inequality') {
      const result = solveInequality(task);
      let claimed: boolean | null = null;
      if (answers[0]) {
        try {
          claimed = sameIntervals(result.solution, parseIntervals(answers.join(' U ')));
        } catch {
          claimed = null;
        }
      }
      return { kind: 'inequality', result, claimed };
    }
    return null;
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

export default function MathPage() {
  const settings = useCore((s) => s.settings);
  const tr = useT();
  const { t } = tr;
  const [topic, setTopic] = useState<MathTopic>('equations');
  const [task, setTask] = useState('');
  const [solution, setSolution] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [stats, setStats] = useState<AiRequestStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<MathAction | null>(null);
  const [ownAnswer, setOwnAnswer] = useState('');
  const [fn, setFn] = useState('');
  const [derivative, setDerivative] = useState('');
  const [confirming, setConfirming] = useState<MathAction | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const target = useRef<string | null>(null);

  useEffect(
    () =>
      on('ai:stream', (event) => {
        if (event.requestId !== target.current) return;
        if (event.type === 'delta') setAnswer((a) => a + event.text);
        else if (event.type === 'reasoning') setReasoning((r) => r + event.text);
        else if (event.type === 'error') {
          setError(event.message);
          if (event.stats) setStats(event.stats);
          target.current = null;
          setRunning(null);
        } else if (event.type === 'done') {
          if (event.stats) setStats(event.stats);
          target.current = null;
          setRunning(null);
        }
      }),
    [],
  );

  const mode = findMode('math', settings?.ai.customModes);
  const active = settings?.ai.providers.find((p) => p.id === settings.ai.activeProviderId) ?? settings?.ai.providers[0] ?? null;
  const request = active && settings ? resolveModeRequest(mode, active.id, settings.ai.providers, settings.ai.modeSettings['math']) : null;
  const provider = request ? (settings?.ai.providers.find((p) => p.id === request.providerId) ?? null) : null;
  const model = request?.model || provider?.model || '';
  const offDevice = provider ? networkOfUrl(provider.baseUrl) !== 'this-device' : false;

  const lines = useMemo(() => readTutorLines(answer), [answer]);
  // The engine checks what the model says it solved ("Check:"), else what the student typed.
  const checkedTask = lines.check ?? (lastAction === 'similar' ? '' : task);
  const engine = useMemo(() => (running ? null : runEngine(checkedTask, lines.answers)), [checkedTask, lines.answers.join('|'), running]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = useMemo(() => (ownAnswer.trim() ? runEngine(task, splitAnswer(ownAnswer)) : null), [task, ownAnswer]);
  const derivativeCheck = useMemo(() => {
    if (!fn.trim() || !derivative.trim()) return null;
    try {
      return checkDerivative(fn, derivative);
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [fn, derivative]);

  if (!settings) return null;

  const attach = async (files: FileList) => {
    setError(null);
    const next: string[] = [];
    for (const file of [...files]) {
      if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) continue;
      if (images.length + next.length >= MAX_IMAGES) break;
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (url.length <= MAX_IMAGE_CHARS && isAllowedImageDataUrl(url)) next.push(url);
      else setError(t('{file} is too large or not a PNG, JPEG, WebP or GIF image.', { file: file.name }));
    }
    setImages((list) => [...list, ...next].slice(0, MAX_IMAGES));
  };

  const ask = async (action: MathAction, confirmed = false) => {
    if (!provider || running) return;
    if (!task.trim() && !images.length && action !== 'explain') {
      setError(t('Type the task or attach a photo of it first.'));
      return;
    }
    if (images.length && offDevice && settings.ai.confirmBeforeSendingPage && !confirmed) {
      setConfirming(action);
      return;
    }
    setConfirming(null);
    setError(null);
    setAnswer('');
    setReasoning('');
    setStats(null);
    setLastAction(action);
    const requestId = `math-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    target.current = requestId;
    setRunning(requestId);
    const topicName = t(MATH_TOPICS.find((x) => x.id === topic)?.name ?? '');
    const parts = [
      task.trim() ? `Task (${topicName}):\n${task.trim()}` : `Topic: ${topicName}`,
      action === 'check' && solution.trim() ? `Student's solution:\n${solution.trim()}` : '',
    ].filter(Boolean);
    try {
      await call('ai:chat', {
        requestId,
        providerId: request!.providerId,
        messages: [
          { role: 'system', content: `${systemPromptFor(mode)}\n\n${tutorInstruction(action, topic, languageName(tr.locale), images.length > 0)}` },
          { role: 'user', content: parts.join('\n\n'), ...(images.length ? { images } : {}) },
        ],
        ...(request!.model ? { model: request!.model } : {}),
        ...(Object.keys(request!.params).length ? { params: request!.params } : {}),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      target.current = null;
      setRunning(null);
    }
  };

  const plots = (() => {
    const source = fn.trim() || checkedTask;
    if (!source.trim()) return [];
    try {
      const p = parseProblem(source);
      if (p.kind === 'expression') return [{ expression: p.lhs, variable: p.variable, color: '#5b7cfa', label: p.lhs }];
      return [
        { expression: p.lhs, variable: p.variable, color: '#5b7cfa', label: p.lhs },
        { expression: p.rhs, variable: p.variable, color: '#e5734d', label: p.rhs },
      ];
    } catch {
      return [];
    }
  })();
  const roots = engine?.kind === 'equation' ? engine.result.roots.filter((r) => Math.abs(r) <= 10) : [];

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      <PageHeader title={t('Math Tutor')} subtitle={t('Grades 10–11 and SAT. The assistant explains; Aether’s math engine checks the answers.')} />
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5">
        <div className="flex flex-col gap-3">
          <div className="glass rim ae-card p-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2 items-center">
              <label className="flex items-center gap-2 text-sm">
                {t('Topic')}
                <select className="ae-input !w-auto" value={topic} onChange={(e) => setTopic(e.target.value as MathTopic)} aria-label={t('Topic')}>
                  {MATH_TOPICS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {t(x.name)}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-xs text-muted ml-auto">
                {provider
                  ? t('Sends to {name} at {host} · {model}', { name: provider.name, host: hostOf(provider.baseUrl), model: model || t('the server’s model') })
                  : t('Add a connection in Settings → AI assistant first.')}
              </span>
            </div>
            <textarea
              className="ae-input !h-auto min-h-[90px] font-mono text-[13px]"
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder={t('Type the task, for example: sqrt(x + 3) = x - 3, or (x - 2)/(x + 1) >= 0')}
              aria-label={t('Task')}
              onPaste={(e) => {
                if (e.clipboardData.files.length) {
                  e.preventDefault();
                  void attach(e.clipboardData.files);
                }
              }}
            />
            {images.length ? (
              <div className="flex gap-2 flex-wrap">
                {images.map((src, i) => (
                  <span key={i} className="relative">
                    <img src={src} alt={t('Photo of the task {n}', { n: i + 1 })} className="h-24 rounded-[var(--ae-radius-sm)] object-cover" />
                    <button className="ae-icon-btn !w-5 !h-5 absolute -top-1.5 -right-1.5 bg-[var(--ae-raised)]" aria-label={t('Remove image {n}', { n: i + 1 })} onClick={() => setImages((l) => l.filter((_, j) => j !== i))}>
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <span className="text-xs text-muted self-end">{t('A photo needs a model that accepts images (for example in the Vision or Math mode settings).')}</span>
              </div>
            ) : null}
            <details>
              <summary className="cursor-pointer text-xs text-muted">{t('My solution (for “Check my solution”)')}</summary>
              <textarea className="ae-input !h-auto min-h-[80px] mt-1 text-[13px]" value={solution} onChange={(e) => setSolution(e.target.value)} aria-label={t('My solution')} />
            </details>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) void attach(e.target.files);
                  e.target.value = '';
                }}
              />
              <button className="ae-btn subtle" onClick={() => fileRef.current?.click()} disabled={!!running}>
                <ImagePlus size={14} /> {t('Photo of the task')}
              </button>
              {MATH_ACTIONS.map((a) => (
                <button key={a.id} className={`ae-btn ${a.id === 'solve' ? 'primary' : 'subtle'}`} disabled={!provider || !!running} onClick={() => void ask(a.id)}>
                  {a.id === 'solve' ? <Send size={14} /> : null} {t(a.name)}
                </button>
              ))}
              {running ? (
                <button className="ae-btn" onClick={() => void call('ai:cancel', running)}>
                  <Square size={14} /> {t('Stop')}
                </button>
              ) : null}
            </div>
            {confirming && provider ? (
              <div className="text-sm p-3 rounded-[var(--ae-radius-sm)] bg-[var(--ae-raised)]" role="alertdialog" aria-label={t('Confirm sending')}>
                <p className="mb-2">{t('This sends the photo of the task to {name} at {host}, which is not this computer. Send it?', { name: provider.name, host: hostOf(provider.baseUrl) })}</p>
                <div className="flex gap-2">
                  <button className="ae-btn primary" onClick={() => void ask(confirming, true)}>
                    {t('Send')}
                  </button>
                  <button className="ae-btn subtle" onClick={() => setConfirming(null)}>
                    {t('Cancel')}
                  </button>
                </div>
              </div>
            ) : null}
            {error ? (
              <div className="text-sm text-[var(--ae-danger)]" role="alert">
                {error}
              </div>
            ) : null}
          </div>

          {answer || reasoning || running ? (
            <div className="glass rim ae-card p-4 text-[14px] leading-relaxed" data-testid="math-answer" aria-live="polite">
              {reasoning ? (
                <details className="mb-2 text-xs text-muted">
                  <summary className="cursor-pointer">{t('Reasoning')}</summary>
                  <div className="whitespace-pre-wrap mt-1">{reasoning}</div>
                </details>
              ) : null}
              {lastAction === 'similar' && lines.answers.length ? (
                <>
                  <Suspense fallback={<div className="whitespace-pre-wrap">{answer}</div>}>
                    <Markdown text={answer.replace(/^\s*\**\s*answer\s*:.*$/gim, '')} />
                  </Suspense>
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-muted">{t('Show the answer to this problem')}</summary>
                    {lines.answers.join(', ')}
                  </details>
                </>
              ) : (
                <Suspense fallback={<div className="whitespace-pre-wrap">{answer}</div>}>
                  <Markdown text={answer || (running ? '…' : '')} />
                </Suspense>
              )}
              {stats ? <div className="text-[11px] text-muted mt-2">{formatStats(stats, tr)}</div> : null}
            </div>
          ) : null}

          {engine ? enginePanel(engine, checkedTask, lines.answers) : null}
        </div>

        <div className="flex flex-col gap-3">
          <div className="glass rim ae-card p-4 flex flex-col gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Calculator size={15} /> {t('Check an answer yourself')}
            </h2>
            <p className="text-xs text-muted">{t('Uses the task above. Type your values separated by commas, or intervals for an inequality.')}</p>
            <input className="ae-input" value={ownAnswer} onChange={(e) => setOwnAnswer(e.target.value)} placeholder={t('for example 6 or (-inf; -1) U [2; +inf)')} aria-label={t('My answer')} />
            {own ? enginePanel(own, task, splitAnswer(ownAnswer), true) : null}
          </div>
          <div className="glass rim ae-card p-4 flex flex-col gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <LineChart size={15} /> {t('Graph')}
            </h2>
            <input className="ae-input font-mono" value={fn} onChange={(e) => setFn(e.target.value)} placeholder={t('f(x), for example x^2 - 4x + 3 (empty: both sides of the task)')} aria-label={t('Function to draw')} />
            {plots.length ? (
              <Suspense fallback={<div className="text-xs text-muted">{t('Loading the graph…')}</div>}>
                <Graph plots={plots} points={roots} />
              </Suspense>
            ) : (
              <div className="text-xs text-muted">{t('Type a function or a task to see its graph.')}</div>
            )}
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted">{t('Derivative of f(x), to check')}</span>
              <input className="ae-input font-mono" value={derivative} onChange={(e) => setDerivative(e.target.value)} placeholder="2x - 4" aria-label={t('Derivative to check')} />
            </label>
            {derivativeCheck ? (
              'error' in derivativeCheck ? (
                <div className="text-xs text-[var(--ae-danger)]">{derivativeCheck.error}</div>
              ) : (
                <div className={`text-xs ${derivativeCheck.correct ? 'text-[var(--ae-success,#3c9)]' : 'text-[var(--ae-danger)]'}`} data-testid="derivative-check">
                  {derivativeCheck.correct ? t('Correct: it matches the derivative at 60 sample points.') : t('Not correct. The engine gets: {expected}', { expected: derivativeCheck.expected })}
                </div>
              )
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  function enginePanel(engine: NonNullable<EngineResult>, task: string, answers: string[], compact = false) {
    if (engine.kind === 'error') {
      return <div className="text-xs text-muted">{t('The math engine could not read “{task}”: {message}', { task, message: engine.message })}</div>;
    }
    const range = t('Checked numerically for real x from −100 to 100.');
    if (engine.kind === 'equation') {
      const r = engine.result;
      return (
        <div className={compact ? 'text-xs flex flex-col gap-1' : 'glass rim ae-card p-4 text-sm flex flex-col gap-1.5'} data-testid="math-engine">
          {!compact ? <h2 className="font-semibold">{t('Math engine check')}</h2> : null}
          <div className="text-muted">
            {t('Equation')}: <code>{r.problem.text}</code>
          </div>
          <div>
            {t('Domain')}: <code>{formatIntervals(r.domain)}</code>
          </div>
          {r.periodic ? (
            <div className="text-muted">{t('The equation has very many roots (it looks periodic), so the engine only checks the given answers, not whether any are missing.')}</div>
          ) : (
            <div>
              {t('Roots found by the engine')}: <code>{r.roots.length ? r.roots.map(formatValue).join(', ') : '∅'}</code>
            </div>
          )}
          {r.answers.map((a) => (
            <div key={a.text} className={a.holds ? 'text-[var(--ae-success,#3c9)]' : 'text-[var(--ae-danger)]'}>
              {a.holds ? <Check size={13} className="inline" /> : <X size={13} className="inline" />} {a.text}:{' '}
              {a.holds ? t('correct, the equation holds') : !a.defined ? t('outside the domain (an extraneous root)') : t('the equation does not hold')}
            </div>
          ))}
          {answers.length && r.missing.length ? <div className="text-[var(--ae-danger)]">{t('Missed roots: {roots}', { roots: r.missing.map(formatValue).join(', ') })}</div> : null}
          {!answers.length && !compact ? <div className="text-muted">{t('No “Answer:” line to check.')}</div> : null}
          <div className="text-[11px] text-muted">{range}</div>
        </div>
      );
    }
    const r = engine.result;
    return (
      <div className={compact ? 'text-xs flex flex-col gap-1' : 'glass rim ae-card p-4 text-sm flex flex-col gap-1.5'} data-testid="math-engine">
        {!compact ? <h2 className="font-semibold">{t('Math engine check')}</h2> : null}
        <div className="text-muted">
          {t('Inequality')}: <code>{r.problem.text}</code>
        </div>
        <div>
          {t('Domain')}: <code>{formatIntervals(r.domain)}</code>
        </div>
        <div className="overflow-x-auto">
          <table className="text-xs tabular-nums" aria-label={t('Method of intervals')}>
            <tbody>
              <tr>
                {r.signs.map((s, i) => (
                  <td key={i} className="px-2 py-0.5 border-r border-ae-border last:border-0 text-center">
                    {formatValue(s.from)}…{formatValue(s.to)}
                  </td>
                ))}
              </tr>
              <tr>
                {r.signs.map((s, i) => (
                  <td key={i} className="px-2 text-center font-semibold">
                    {s.sign === 'undefined' ? '—' : s.sign}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div>
          {t('Solution by the method of intervals')}: <code data-testid="math-solution">{formatIntervals(r.solution)}</code>
        </div>
        {engine.claimed !== null ? (
          <div className={engine.claimed ? 'text-[var(--ae-success,#3c9)]' : 'text-[var(--ae-danger)]'}>
            {engine.claimed ? t('The answer {answer} matches.', { answer: answers.join(', ') }) : t('The answer {answer} does not match.', { answer: answers.join(', ') })}
          </div>
        ) : answers.length ? (
          <div className="text-muted">{t('The answer could not be read as intervals, so it was not checked.')}</div>
        ) : null}
        <div className="text-[11px] text-muted">{range}</div>
      </div>
    );
  }
}
