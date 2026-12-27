/**
 * The picture before anything gets it (Aether 2.4 beta 2): the user sees all of it, picks a part,
 * paints over what is private, and sends it or not. Only the marked areas go to the main process,
 * which changes the picture itself (main/screen/picture.ts); nothing is just covered up.
 */
import { Crop, EyeOff, ScanSearch, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { MIN_SELECTION, privateAreas, type PictureEdit, type PictureRect, type ReadLine, type ScreenState, type ScreenTarget } from '@shared/screen-ai';
import { call } from '@common/api';
import { useT } from '@common/i18n';

type Tool = 'crop' | 'hide';
interface Step {
  tool: Tool;
  /** Several areas found at once are one step, so one Undo takes them back. */
  areas: PictureRect[];
  /** Found by reading the text; reading again replaces them. */
  read?: true;
}

const clamp = (v: number, max = 1) => Math.min(max, Math.max(0, v));
const percent = (r: PictureRect) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.width * 100}%`, height: `${r.height * 100}%` });

const inPercent = (r: PictureRect) => ({ x: Math.round(r.x * 100), y: Math.round(r.y * 100), width: Math.round(r.width * 100), height: Math.round(r.height * 100) });

export function editOf(steps: readonly Step[]): PictureEdit {
  const crops = steps.filter((s) => s.tool === 'crop');
  return { crop: crops[crops.length - 1]?.areas[0] ?? null, hide: steps.filter((s) => s.tool === 'hide').flatMap((s) => s.areas) };
}

/** Made anew for every picture (its `key` is the picture's number), so nothing of an earlier one is left. */
export function ScreenReview({ state, target }: { state: ScreenState; target: ScreenTarget }) {
  const { t, tp } = useT();
  const [picture, setPicture] = useState<string | null>(null);
  const [natural, setNatural] = useState({ width: 16, height: 9 });
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [tool, setTool] = useState<Tool>('crop');
  const [steps, setSteps] = useState<Step[]>([]);
  const [drawing, setDrawing] = useState<PictureRect | null>(null);
  const [reading, setReading] = useState<'no' | 'busy' | 'failed' | ReadLine[]>('no');
  const [found, setFound] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState(false);
  const roomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let live = true;
    void call('screen:picture').then((url) => live && setPicture(url));
    return () => {
      live = false;
    };
  }, []);
  // The answer to Send is a new state; the button waits for it.
  useEffect(() => setSending(false), [state]);
  useEffect(() => {
    const el = roomRef.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setRoom({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const scale = Math.min(room.width / natural.width, room.height / natural.height);
  const edit = editOf(steps);
  const last = steps[steps.length - 1];
  const add = (area: PictureRect) => setSteps((s) => [...s, { tool, areas: [area] }]);

  const draw = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.focus();
    const { pointerId } = e;
    el.setPointerCapture(pointerId);
    const at = (ev: { clientX: number; clientY: number }, box = el.getBoundingClientRect()) => ({ x: clamp((ev.clientX - box.left) / box.width), y: clamp((ev.clientY - box.top) / box.height) });
    const from = at(e);
    let area: PictureRect = { ...from, width: 0, height: 0 };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const to = at(ev);
      area = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
      setDrawing(area);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('lostpointercapture', end);
      setDrawing(null);
      if (ev.type === 'pointerup' && area.width >= MIN_SELECTION && area.height >= MIN_SELECTION) add(area);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  };

  /** The same without a mouse: Enter puts an area in the middle, the arrows move and resize it. */
  const keys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') add({ x: 0.3, y: 0.3, width: 0.4, height: 0.4 });
    else if (e.key === 'Backspace' || e.key === 'Delete') setSteps((s) => s.slice(0, -1));
    else if (by && steps.length) {
      const [dx, dy] = by.map((v) => v * 0.02) as [number, number];
      setSteps((s) =>
        s.map((step, i) => {
          const a = step.areas[0];
          if (i !== s.length - 1 || step.areas.length !== 1 || !a) return step;
          const next = e.shiftKey
            ? { ...a, width: Math.max(0.02, clamp(a.width + dx, 1 - a.x)), height: Math.max(0.02, clamp(a.height + dy, 1 - a.y)) }
            : { ...a, x: clamp(a.x + dx, 1 - a.width), y: clamp(a.y + dy, 1 - a.height) };
          return { ...step, areas: [next] };
        }),
      );
    } else return;
    e.preventDefault();
  };

  const read = () => {
    setReading('busy');
    void call('screen:readText').then(
      (lines) => {
        const areas = privateAreas(lines);
        setReading(lines);
        setFound(areas.length);
        setSteps((s) => [...s.filter((x) => !x.read), ...(areas.length ? [{ tool: 'hide' as const, areas, read: true as const }] : [])]);
      },
      () => setReading('failed'),
    );
  };

  const model = target.model || '—';
  const values = { name: target.name, address: target.address, model };
  const crop = drawing && tool === 'crop' ? drawing : edit.crop;
  const hidden = [...edit.hide, ...(drawing && tool === 'hide' ? [drawing] : [])];
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 px-3 pb-3 text-[13px]" data-testid="screen-review">
      <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label={t('Change the picture before sending')}>
        {(
          [
            ['crop', Crop, t('Send only a part')],
            ['hide', EyeOff, t('Hide a part')],
          ] as const
        ).map(([id, Icon, label]) => (
          <button key={id} className={`ae-btn !h-7 ${tool === id ? 'primary' : 'subtle'}`} aria-pressed={tool === id} onClick={() => setTool(id)} data-tool={id}>
            <Icon size={13} /> {label}
          </button>
        ))}
        <button className="ae-btn subtle !h-7" disabled={!steps.length} onClick={() => setSteps((s) => s.slice(0, -1))} data-testid="screen-undo">
          <Undo2 size={13} /> {t('Undo')}
        </button>
        <button className="ae-btn subtle !h-7" disabled={reading === 'busy' || !picture} onClick={read} data-testid="screen-read-text">
          <ScanSearch size={13} /> {reading === 'busy' ? t('Reading the text…') : t('Find text and personal details')}
        </button>
      </div>
      <p className="text-[11px] text-muted" role="status" data-testid="screen-read-result">
        {reading === 'failed'
          ? t('The text could not be read. You can still mark areas yourself.')
          : found === null
            ? t('Drag over the picture. Hidden areas are painted black in the picture itself.')
            : found
              ? tp(found, 'Hidden: {n} possible personal detail. Look yourself too: not everything is found.', 'Hidden: {n} possible personal details. Look yourself too: not everything is found.')
              : t('No personal details were recognised. Look yourself too: not everything is found.')}
      </p>
      {/* Said by screen readers after each change; the picture shows the same. */}
      <p className="sr-only" aria-live="polite" data-testid="screen-last-area">
        {!last
          ? ''
          : last.tool === 'crop'
            ? t('Part to send: {x}% from the left, {y}% from the top, {width}% wide, {height}% high.', inPercent(last.areas[0]!))
            : t('Hidden area: {x}% from the left, {y}% from the top, {width}% wide, {height}% high.', inPercent(last.areas[0]!))}
      </p>
      <div className="flex-1 min-h-0 flex gap-2">
        <div ref={roomRef} className="flex-1 min-w-0 min-h-0 grid place-items-center overflow-hidden">
          {picture ? (
            <div
              className="relative overflow-hidden cursor-crosshair touch-none outline-offset-2"
              style={{ width: natural.width * scale || 0, height: natural.height * scale || 0 }}
              tabIndex={0}
              role="application"
              aria-label={t('The picture of the screen. Enter adds an area, the arrows move it, Shift with the arrows changes its size, Delete takes it back.')}
              onPointerDown={draw}
              onKeyDown={keys}
              data-testid="screen-stage"
            >
              <img src={picture} alt={t('The picture of the screen')} draggable={false} className="w-full h-full select-none pointer-events-none" onLoad={(e) => {
                setNatural({ width: e.currentTarget.naturalWidth || 16, height: e.currentTarget.naturalHeight || 9 });
                setShown(true);
              }} />
              {hidden.map((r, i) => (
                <div key={i} className="absolute pointer-events-none" style={{ ...percent(r), background: '#000', outline: '1px solid rgb(255 255 255 / 0.5)' }} data-testid="screen-hidden-area" />
              ))}
              {crop ? <div className="absolute pointer-events-none border-2 border-[var(--ae-accent)]" style={{ ...percent(crop), boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.6)' }} data-testid="screen-crop-area" /> : null}
            </div>
          ) : null}
        </div>
        {Array.isArray(reading) ? (
          <section className="w-[30%] min-w-[180px] flex flex-col min-h-0 rounded-[8px] border border-ae-border p-2" aria-label={t('Text in the picture')} data-testid="screen-text">
            <h3 className="font-semibold text-[12px] mb-1">{t('Text in the picture')}</h3>
            <p className="text-[11px] text-muted mb-1">{t('Read on this computer. It is not sent; formulas and tables may be wrong here.')}</p>
            <div className="flex-1 min-h-0 overflow-y-auto select-text whitespace-pre-wrap break-words text-[12px]" tabIndex={0}>
              {reading.map((l) => l.text).join('\n') || t('No text was found.')}
            </div>
          </section>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[220px] leading-snug" data-testid="screen-destination">
          {state.moved ? <p className="text-[var(--ae-warning)]">{t('The connection has changed, so please look at where the picture goes now.')}</p> : null}
          <p>
            {target.network === 'this-device'
              ? t('The model {model} on this computer gets it ({address}). Aether sends it nowhere else.', values)
              : target.network === 'private-network'
                ? t('It leaves this computer: to {name} in your network, {address}, model {model}.', values)
                : t('It leaves this computer: to {name} on the internet, {address}, model {model}.', values)}
          </p>
          {target.vision === undefined ? <p className="text-muted text-[11px]">{t('The server does not say whether this model accepts pictures.')}</p> : null}
          {refused ? (
            <p className="text-[var(--ae-danger)]" role="alert">
              {t('Not sent: the marked areas could not be used. Undo the last one and try again.')}
            </p>
          ) : null}
          {state.message ? (
            <p className="text-[var(--ae-danger)]" role="alert">
              {state.message}
            </p>
          ) : null}
        </div>
        <button className="ae-btn subtle" onClick={() => void call('screen:close')} data-testid="screen-deny">
          {t('Do not send')}
        </button>
        <button
          className="ae-btn primary"
          disabled={!shown || !target.address || sending}
          onClick={() => {
            setSending(true);
            setRefused(false);
            void call('screen:send', edit, target.address, state.picture).catch(() => {
              setSending(false);
              setRefused(true);
            });
          }}
          data-testid="screen-send"
        >
          {target.network === 'this-device' ? t('Send to the model') : t('Send to another computer')}
        </button>
      </div>
    </div>
  );
}
