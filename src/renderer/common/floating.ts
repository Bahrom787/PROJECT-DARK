/**
 * What the floating assistants (the AI HUD, the screen assistant) share: fonts, and moving and
 * resizing by their own handles.
 *
 * The pointer is followed in screen pixels and reported to the main process, which knows where
 * the surface is; a drag that is cut off is reported as cancelled, so it goes back.
 */
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { HudDragPhase, HudSettings } from '@shared/hud';

export const ASSISTANT_FONTS: Record<HudSettings['font'], string> = {
  system: 'var(--ae-font)',
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Consolas, monospace',
};

export function startDrag(e: ReactPointerEvent<HTMLElement>, report: (phase: HudDragPhase, screenX: number, screenY: number) => void): void {
  if (e.button !== 0 || (e.target as HTMLElement).closest('button, select, input, textarea')) return;
  e.preventDefault();
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  report('start', e.screenX, e.screenY);
  let done = false;
  const move = (ev: PointerEvent) => report('move', ev.screenX, ev.screenY);
  const finish = (phase: 'end' | 'cancel') => (ev: PointerEvent) => {
    if (done) return;
    done = true;
    // Let go on the handle: the new place is saved. Cut off (the pointer was lost, the window lost
    // focus, a touch was cancelled): it goes back to where it was.
    report(phase, ev.screenX, ev.screenY);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('lostpointercapture', cancel);
  };
  const up = finish('end');
  const cancel = finish('cancel');
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', cancel);
}
