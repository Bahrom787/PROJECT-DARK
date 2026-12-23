/**
 * Pages that were given the camera, the microphone or the screen (Aether 2.3).
 *
 * A tab in a call must never be put to sleep: that hangs up. The check before 2.3 only looked for
 * a <video> or <audio> element showing a live stream in the top frame, so a call with the picture
 * off, a call in an embedded frame, or a screen share without a preview could be put to sleep.
 * Now a page that was given a capture device counts as in a call until it loads another page or
 * closes. That keeps a tab awake a little longer than needed after a call, never shorter.
 */
export class CaptureTracker {
  private readonly ids = new Map<number, Set<string>>();

  /** A capture device was given to this page (by the user's choice or a remembered "allow"). */
  granted(webContentsId: number, kind: string): void {
    const set = this.ids.get(webContentsId) ?? new Set<string>();
    set.add(kind);
    this.ids.set(webContentsId, set);
  }

  /** The page loaded another document, or closed: what it was given is gone with it. */
  reset(webContentsId: number): void {
    this.ids.delete(webContentsId);
  }

  has(webContentsId: number): boolean {
    return (this.ids.get(webContentsId)?.size ?? 0) > 0;
  }

  kinds(webContentsId: number): string[] {
    return [...(this.ids.get(webContentsId) ?? [])];
  }
}
