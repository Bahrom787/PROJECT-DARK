/** Electron's DownloadItem over WKDownload (ios/Aether/Web/Downloads.swift). */
import { EventEmitter } from '../events';
import { host } from '../host';
import { sessionOf } from './session';
import { PreventableEvent, webContents } from './web-contents';

interface Started {
  id: number;
  profile: string;
  view: number | null;
  url: string;
  filename: string;
  mime: string;
  total: number;
}
const items = new Map<number, DownloadItem>();

class DownloadItem extends EventEmitter {
  private path = '';
  private received = 0;
  private total: number;
  private paused = false;
  private resumable = false;
  constructor(private readonly info: Started) {
    super();
    this.total = info.total;
  }
  getURL(): string {
    return this.info.url;
  }
  getFilename(): string {
    return this.info.filename;
  }
  getMimeType(): string {
    return this.info.mime;
  }
  getTotalBytes(): number {
    return this.total;
  }
  getReceivedBytes(): number {
    return this.received;
  }
  getSavePath(): string {
    return this.path;
  }
  setSavePath(path: string): void {
    this.path = path;
  }
  /** "Ask where to save": the file goes to Aether's folder and the system's sheet follows. */
  setSaveDialogOptions(options: { defaultPath: string }): void {
    this.path = options.defaultPath;
    this.ask = true;
  }
  ask = false;
  isPaused(): boolean {
    return this.paused;
  }
  canResume(): boolean {
    return this.resumable;
  }
  pause(): void {
    host.post('download.pause', { id: this.info.id });
  }
  resume(): void {
    this.paused = false;
    host.post('download.resume', { id: this.info.id });
  }
  cancel(): void {
    host.post('download.cancel', { id: this.info.id });
  }
  progress(p: Progress): void {
    this.received = p.received;
    if (p.total > 0) this.total = p.total;
    this.paused = p.paused;
    this.resumable = p.resumable;
    this.emit('updated', new PreventableEvent(), p.interrupted ? 'interrupted' : 'progressing');
  }
  done(state: string, path: string | undefined): void {
    if (path) this.path = path;
    this.emit('done', new PreventableEvent(), state);
  }
}

interface Progress {
  id: number;
  received: number;
  total: number;
  paused: boolean;
  resumable: boolean;
  interrupted?: boolean;
}

host.on<Started>('download.new', (info) => {
  const item = new DownloadItem(info);
  items.set(info.id, item);
  sessionOf(info.profile).emit('will-download', new PreventableEvent(), item, info.view === null ? undefined : webContents.fromId(info.view));
  host.post('download.accept', { id: info.id, path: item.getSavePath(), ask: item.ask });
});
host.on<Progress>('download.progress', (p) => items.get(p.id)?.progress(p));
host.on<{ id: number; state: string; path?: string; received?: number }>('download.done', ({ id, state, path }) => {
  items.get(id)?.done(state, path);
  items.delete(id);
});
