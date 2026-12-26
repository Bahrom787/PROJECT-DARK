/**
 * aether://screen — the window of the AI Screen Assistant (Aether 2.4), above every program and
 * apart from the browser window. It only shows the state the main process sends and passes on
 * what the user presses; the picture, the request and the permission to send stay in the main
 * process (main/screen/screen-flow.ts).
 */
import { Camera, Check, EyeOff, Hourglass, Image as ImageIcon, RotateCcw, ScanText, Send, Settings, Square, TriangleAlert, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { formatStats, splitThinking } from '@shared/ai';
import { CLOSED_STATE, SCREEN_MODES, keepTaskNumbers, type ScreenDelivery, type ScreenMode, type ScreenState, type ScreenTurn } from '@shared/screen-ai';
import { msg } from '@shared/i18n';
import type { AiNetwork } from '@shared/network';
import { call, on } from '@common/api';
import { useDocumentLanguage, useT } from '@common/i18n';
import { startSettingsSync, useCore } from '@common/store';
import { applyAppearance } from '@common/theme';
import { useEffects } from '@common/effects';
import { ASSISTANT_FONTS, startDrag } from '@common/floating';
import { CopyButton } from '@common/chat/CopyButton';
import { ScreenReview } from './ScreenReview';

const Answer = lazy(() =>
  import('@common/chat/Markdown').then(({ Markdown, OpenLink }) => ({
    default: ({ text }: { text: string }) => (
      <OpenLink.Provider value={(href) => void call('screen:openLink', href)}>
        <Markdown text={text} />
      </OpenLink.Provider>
    ),
  })),
);

const MODE_LABELS: Record<ScreenMode, string> = { answers: msg('Answers'), explain: msg('Explanations') };
const NETWORK_LABELS: Record<AiNetwork, string> = { 'this-device': msg('on this computer'), 'private-network': msg('in your network'), internet: msg('on the internet') };

export default function ScreenAssistant() {
  const settings = useCore((s) => s.settings);
  const systemDark = useCore((s) => s.systemDark);
  const effects = useEffects();
  const { t } = useT();
  useDocumentLanguage();
  const [state, setState] = useState<ScreenState>(CLOSED_STATE);

  useEffect(() => {
    startSettingsSync();
    // Listen first: a change that comes while the first answer is on its way is the newer one.
    let live = false;
    const off = on('screen:state', (next) => {
      live = true;
      setState(next);
    });
    void call('screen:state').then((first) => !live && setState(first));
    return off;
  }, []);
  useEffect(() => {
    if (settings) applyAppearance(settings, systemDark, null, effects.quality);
  }, [settings, systemDark, effects.quality]);
  useEffect(() => {
    document.title = t('AI Screen Assistant');
  }, [t]);

  if (!settings || state.phase === 'closed') return null;
  const look = settings.screenAi;
  const drag = (kind: 'move' | 'resize') => (e: ReactPointerEvent<HTMLElement>) => startDrag(e, (phase, x, y) => void call('screen:drag', kind, phase, x, y));
  const right = look.anchor.endsWith('right');
  const bottom = look.anchor.startsWith('bottom');

  return (
    <div
      className="h-screen w-screen relative overflow-hidden flex flex-col rounded-[14px]"
      style={{ fontSize: look.fontSize, fontFamily: ASSISTANT_FONTS[look.font] } as CSSProperties}
      data-testid="screen-assistant"
      data-phase={state.phase}
    >
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none rounded-[14px] border border-ae-border"
        style={{ background: `color-mix(in srgb, var(--ae-surface-solid) ${Math.round(look.opacity * 100)}%, transparent)` }}
      />
      <Header state={state} onMove={drag('move')} />
      <Indicator state={state} />
      <div className="relative flex-1 min-h-0 flex flex-col">
        <Body state={state} />
      </div>
      {state.phase === 'review' ? null : (
        <div
          className={`absolute w-4 h-4 z-10 ${right ? 'left-0' : 'right-0'} ${bottom ? 'top-0' : 'bottom-0'} ${right === bottom ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}
          onPointerDown={drag('resize')}
          aria-hidden
          data-testid="screen-resize"
        />
      )}
    </div>
  );
}

function Header({ state, onMove }: { state: ScreenState; onMove: (e: ReactPointerEvent<HTMLElement>) => void }) {
  const { t } = useT();
  const name = (d: { name: string }, n: number) => d.name || t('Monitor {n}', { n });
  return (
    <header className="relative flex items-center gap-1 px-2 h-9 shrink-0 cursor-grab active:cursor-grabbing" onPointerDown={onMove} data-testid="screen-header">
      <ScanText size={14} className="text-[var(--ae-accent)] ml-1 shrink-0" />
      <div className="flex items-center rounded-full bg-[var(--ae-raised)] p-0.5" role="group" aria-label={t('What to show')}>
        {SCREEN_MODES.map((mode) => (
          <button
            key={mode}
            className={`h-5 px-2 rounded-full !text-[11px] !leading-5 ${state.mode === mode ? 'bg-[var(--ae-accent)] !text-[var(--ae-accent-text)]' : 'text-muted hover:text-[var(--ae-text)]'}`}
            aria-pressed={state.mode === mode}
            onClick={() => void call('screen:setMode', mode)}
            data-mode={mode}
          >
            {t(MODE_LABELS[mode])}
          </button>
        ))}
      </div>
      <span className="flex-1" />
      {state.displays.length > 1 ? (
        <select
          className="ae-input !h-6 !text-[11px] !px-1 min-w-0 max-w-[110px]"
          aria-label={t('Take a new picture of another monitor')}
          title={t('Take a new picture of another monitor')}
          value={String(state.display?.id ?? '')}
          onChange={(e) => void call('screen:newPicture', Number(e.target.value))}
          data-testid="screen-monitor"
        >
          {state.displays.map((d, i) => (
            <option key={d.id} value={String(d.id)}>
              {name(d, i + 1)}
            </option>
          ))}
        </select>
      ) : null}
      <button className="ae-icon-btn !w-6 !h-6" aria-label={t('New picture of the screen')} title={t('New picture of the screen')} onClick={() => void call('screen:newPicture', state.display?.id ?? null)} data-testid="screen-new">
        <Camera size={13} />
      </button>
      <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Settings')} title={t('Settings')} onClick={() => void call('screen:openSettings', 'screen-ai')}>
        <Settings size={13} />
      </button>
      <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Close')} title={t('Close')} onClick={() => void call('screen:close')} data-testid="screen-close">
        <X size={13} />
      </button>
    </header>
  );
}

function Body({ state }: { state: ScreenState }) {
  const { t } = useT();
  const target = state.target;
  switch (state.phase) {
    case 'working':
      return (
        <Notice>
          <span role="status">{t('Reading the screen…')}</span>
        </Notice>
      );
    case 'permission':
      return (
        <Notice
          title={t('macOS has not allowed Aether to see the screen yet')}
          actions={
            <>
              <button className="ae-btn primary !h-7" onClick={() => void call('screen:openAccess')}>
                {t('Open System Settings')}
              </button>
              <button className="ae-btn subtle !h-7" onClick={() => void call('screen:retry')}>
                {t('Check again')}
              </button>
              <button className="ae-btn subtle !h-7" onClick={() => void call('screen:restart')}>
                {t('Restart Aether')}
              </button>
            </>
          }
        >
          {t('Turn on Aether Browser under Privacy & Security → Screen & System Audio Recording. macOS may ask to restart Aether after that.')}
        </Notice>
      );
    case 'no-monitor':
      return (
        <Notice
          title={t('The chosen monitor is not connected')}
          testId="screen-no-monitor"
          actions={
            <>
              {state.displays.map((d, i) => (
                <button key={d.id} className="ae-btn subtle !h-7" onClick={() => void call('screen:newPicture', d.id)} data-monitor={d.id}>
                  {t('Take {monitor}', { monitor: d.name || t('Monitor {n}', { n: i + 1 }) })}
                </button>
              ))}
              <button className="ae-btn subtle !h-7" onClick={() => void call('screen:openSettings', 'screen-ai')}>
                {t('Settings')}
              </button>
            </>
          }
        >
          {t('No picture was taken. Aether does not take another monitor by itself: choose one for this time, or change the choice in Settings.')}
        </Notice>
      );
    case 'capture-failed':
      return (
        <Notice title={t('No picture was taken')} actions={<Again />}>
          {state.message}
        </Notice>
      );
    case 'no-connection':
      return (
        <Notice
          title={t('There is no AI connection yet')}
          actions={
            <button className="ae-btn primary !h-7" onClick={() => void call('screen:openSettings', 'ai')}>
              {t('Add a connection')}
            </button>
          }
        >
          {t('Connect LM Studio, another server or an API with a model that reads pictures.')}
        </Notice>
      );
    case 'no-vision':
      return (
        <Notice title={t('This model cannot read pictures')} testId="screen-no-vision" actions={<button className="ae-btn subtle !h-7" onClick={() => void call('screen:openSettings', 'screen-ai')}>{t('Choose another connection')}</button>}>
          <p>{t('“{model}” on {name} reads only text, so it cannot answer. Choose a model with vision.', { model: target?.model || '—', name: target?.name ?? '' })}</p>
          {state.choices.length ? (
            <div className="flex flex-col items-start gap-1 mt-2">
              <span className="text-muted">{t('Models with vision on the same server:')}</span>
              {state.choices.slice(0, 8).map((model) => (
                <button key={model} className="ae-btn subtle !h-7 max-w-full" onClick={() => void call('screen:useModel', model)} data-model={model}>
                  <span className="truncate">{model}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-muted mt-1">{t('The server lists no other model with vision. In LM Studio, download one marked “Vision” and load it.')}</p>
          )}
        </Notice>
      );
    case 'review':
      return target ? <ScreenReview key={state.picture} state={state} target={target} /> : null;
    case 'answer':
      return <Answers state={state} />;
    default:
      return null;
  }
}

function Again() {
  const { t } = useT();
  return (
    <button className="ae-btn primary !h-7" onClick={() => void call('screen:retry')}>
      <RotateCcw size={12} /> {t('Try again')}
    </button>
  );
}

function Notice({ title, children, actions, testId }: { title?: string; children?: ReactNode; actions?: ReactNode; testId?: string }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col text-[0.92em] leading-relaxed" data-testid={testId}>
      <div className="min-h-0 overflow-y-auto px-3 pt-1">
        {title ? <h2 className="font-semibold mb-1">{title}</h2> : null}
        {children}
      </div>
      {/* Below the text and not in it: in a small window the choices must be seen without scrolling. */}
      {actions ? <div className="flex flex-wrap gap-1.5 px-3 pt-2 pb-3 shrink-0">{actions}</div> : null}
    </div>
  );
}

const DELIVERY: Record<ScreenDelivery['status'], { icon: typeof Camera; text: string; tone: string }> = {
  'not-sent': { icon: EyeOff, text: msg('Not sent'), tone: 'text-muted' },
  queued: { icon: Hourglass, text: msg('Waiting for an earlier request, not sent yet'), tone: 'text-[var(--ae-warning)]' },
  sending: { icon: Send, text: msg('On its way to {address}, no answer yet'), tone: 'text-[var(--ae-accent)]' },
  sent: { icon: Check, text: msg('Sent to {address} at {time}'), tone: 'text-[var(--ae-accent)]' },
  maybe: { icon: TriangleAlert, text: msg('Broken off, but {address} may have it'), tone: 'text-[var(--ae-warning)]' },
  failed: { icon: TriangleAlert, text: msg('Not delivered to {address}'), tone: 'text-[var(--ae-danger)]' },
};

/** What was taken and where it is: always on screen while there is a picture. */
function Indicator({ state }: { state: ScreenState }) {
  const { t, locale } = useT();
  if (state.takenAt === null) return null;
  const time = (at: number) => new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const d = state.delivery;
  const all: (ScreenDelivery | null)[] = [...state.earlier, d];
  return (
    <div className="relative shrink-0 flex flex-wrap items-start gap-x-2.5 px-3 pb-1 text-[11px] leading-[1.45] min-w-0" role="status" data-testid="screen-indicator" data-delivery={d?.status ?? 'not-sent'}>
      <span className="flex items-center gap-1 shrink-0">
        <Camera size={11} aria-hidden /> {t('Picture taken at {time}', { time: time(state.takenAt) })}
      </span>
      {all.map((x) => {
        const { icon: Icon, text, tone } = DELIVERY[x?.status ?? 'not-sent'];
        return (
          <span key={x?.address ?? ''} className={`flex items-start gap-1 min-w-0 ${tone}`} title={x?.address}>
            <Icon size={11} aria-hidden className={`shrink-0 mt-[3px] ${x?.status === 'sending' ? 'animate-pulse' : ''}`} />
            {/* The whole address: where the picture went must not be cut off. */}
            <span className="[overflow-wrap:anywhere]">{t(text, { address: x?.network === 'this-device' ? t('the model on this computer') : (x?.address ?? ''), time: x ? time(x.at) : '' })}</span>
          </span>
        );
      })}
    </div>
  );
}

function Answers({ state }: { state: ScreenState }) {
  const tr = useT();
  const { t } = tr;
  const [question, setQuestion] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const turns = state.turns;
  const last = turns[turns.length - 1];
  const busy = last?.status === 'waiting' || last?.status === 'writing';
  const canAsk = !busy && turns[0]?.status === 'done';

  // A question's answer comes below the earlier ones; the first answer is read from the top.
  useEffect(() => {
    if (turns.length > 1) listRef.current?.querySelector('[data-last="true"]')?.scrollIntoView({ block: 'start' });
  }, [turns.length]);

  const ask = () => {
    const text = question.trim();
    if (!text || !canAsk) return;
    void call('screen:ask', text).then((asked) => asked && setQuestion((now) => (now.trim() === text ? '' : now)));
  };
  const all = turns.filter((x) => x.status === 'done' || x.status === 'stopped').map((x) => splitThinking(x.text).answer.trim()).filter(Boolean).join('\n\n');

  if (picture) {
    return (
      <div className="flex-1 min-h-0 flex flex-col px-3 pb-2 gap-2">
        <div className="flex-1 min-h-0 overflow-auto rounded-[8px] border border-ae-border">
          <img src={picture} alt={t('The picture of the screen')} className="max-w-none w-full" />
        </div>
        <div className="flex gap-1.5">
          <button className="ae-btn subtle !h-7" onClick={() => setPicture(null)}>
            {t('Back to the answers')}
          </button>
          <button className="ae-btn subtle !h-7" onClick={() => void call('screen:savePicture').then(() => setSaveFailed(false), () => setSaveFailed(true))}>
            {t('Save as…')}
          </button>
          {saveFailed ? (
            <span className="text-[11px] text-[var(--ae-danger)] self-center" role="alert">
              {t('The picture could not be saved.')}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <>
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-3 pb-1 leading-relaxed select-text" aria-live="polite" aria-busy={busy} data-testid="screen-answers">
        {turns.map((turn, i) => (
          <Turn key={turn.id} turn={turn} last={i === turns.length - 1} />
        ))}
      </div>
      <div className="px-3 h-5 shrink-0 flex items-center gap-2 text-[10.5px] text-muted">
        <span className="truncate" title={state.target ? `${state.target.name} · ${state.target.address} · ${state.target.model}` : undefined} data-testid="screen-target">
          {state.target ? `${state.target.model || state.target.name} · ${t(NETWORK_LABELS[state.target.network])}` : ''}
          {last?.stats && last.status === 'done' ? ` · ${formatStats(last.stats, tr)}` : ''}
        </span>
        {state.kept ? <span className={`shrink-0 ${state.kept === 'failed' ? 'text-[var(--ae-danger)]' : ''}`}>{state.kept === 'failed' ? t('picture not kept') : t('picture kept')}</span> : null}
      </div>
      <div className="flex items-center gap-1 px-2 pb-2 shrink-0">
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Show the picture')} title={t('Show the picture')} onClick={() => void call('screen:picture').then(setPicture)} data-testid="screen-show-picture">
          <ImageIcon size={13} />
        </button>
        <input
          className="ae-input flex-1 min-w-0 !h-7 !text-[12px]"
          value={question}
          maxLength={4000}
          placeholder={t('Ask about this picture…')}
          aria-label={t('Ask about this picture…')}
          disabled={!canAsk}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) ask();
          }}
          data-testid="screen-question"
        />
        {busy ? (
          <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Stop')} title={t('Stop')} onClick={() => void call('screen:stop')} data-testid="screen-stop">
            <Square size={13} />
          </button>
        ) : question.trim() ? (
          <button className="ae-icon-btn !w-7 !h-7 !text-[var(--ae-accent)]" aria-label={t('Send')} disabled={!canAsk} onClick={ask}>
            <Send size={13} />
          </button>
        ) : (
          <>
            {last && last.status !== 'done' ? null : all ? <CopyButton text={all} className="px-1 !text-[11px]" /> : null}
            <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Try again')} title={t('Try again')} onClick={() => void call('screen:retry')} data-testid="screen-retry">
              <RotateCcw size={13} />
            </button>
          </>
        )}
      </div>
    </>
  );
}

function Turn({ turn, last }: { turn: ScreenTurn; last: boolean }) {
  const { t } = useT();
  const { answer } = splitThinking(turn.text);
  const thinking = !answer && (turn.reasoning || turn.text.includes('<think>'));
  return (
    <div data-last={last} data-status={turn.status} className="mb-2">
      {turn.question ? <div className="text-[0.9em] text-muted border-l-2 border-[var(--ae-accent)] pl-2 my-1.5 whitespace-pre-wrap break-words">{turn.question}</div> : null}
      {turn.status === 'error' ? (
        <div className="text-[var(--ae-danger)] text-[0.92em]" role="alert">
          {turn.error}
        </div>
      ) : answer ? (
        <Suspense fallback={<div className="whitespace-pre-wrap">{answer}</div>}>
          <Answer text={keepTaskNumbers(answer)} />
        </Suspense>
      ) : (
        <span className="text-muted" role="status">
          {turn.status === 'stopped' ? t('Stopped') : thinking ? t('The model is thinking…') : t('The model is looking at the picture…')}
        </span>
      )}
      {turn.status === 'stopped' && answer ? <div className="text-[11px] text-muted">{t('Stopped')}</div> : null}
    </div>
  );
}
