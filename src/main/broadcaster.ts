import { webContents, type WebContents } from 'electron';
import type { EventChannel, EventMap } from '@shared/ipc';
import { HUD_EVENTS, INTERNAL_EVENTS, PANEL_EVENTS, SCREEN_EVENTS } from '@shared/ipc';
import { bridgeKindFor } from '@shared/url';

/**
 * Whether a document at this URL listens for this event. Pages without a bridge (the error
 * page, the JSON viewer) and web pages get nothing, so tab lists, settings and downloads
 * never reach a document that shows untrusted content.
 */
export function receivesEvent(url: string, event: EventChannel): boolean {
  const kind = bridgeKindFor(url);
  if (kind === 'internal') return INTERNAL_EVENTS.includes(event);
  if (kind === 'panel') return PANEL_EVENTS.includes(event);
  if (kind === 'hud') return HUD_EVENTS.includes(event);
  if (kind === 'screen') return SCREEN_EVENTS.includes(event);
  return false;
}

/** Sends typed events to the browser UI and, for a few events, to open internal pages. */
export class Broadcaster {
  private ui: WebContents | null = null;

  setUi(contents: WebContents): void {
    this.ui = contents;
  }

  toUi<E extends EventChannel>(event: E, payload: EventMap[E]): void {
    if (this.ui && !this.ui.isDestroyed()) this.ui.send(`aether-event:${event}`, payload);
  }

  toInternalPages<E extends EventChannel>(event: E, payload: EventMap[E]): void {
    if (!INTERNAL_EVENTS.includes(event) && !HUD_EVENTS.includes(event)) return;
    for (const contents of webContents.getAllWebContents()) {
      if (contents === this.ui || contents.isDestroyed()) continue;
      if (receivesEvent(contents.getURL(), event)) contents.send(`aether-event:${event}`, payload);
    }
  }

  toAll<E extends EventChannel>(event: E, payload: EventMap[E]): void {
    this.toUi(event, payload);
    this.toInternalPages(event, payload);
  }
}
