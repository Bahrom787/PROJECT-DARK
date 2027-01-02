/**
 * Electron's NativeImage over iOS pictures. A picture is a source (file bytes, raw pixels, or a
 * picture of a page that Swift keeps for half a minute) plus the changes asked for; the system
 * draws the result only when its bytes are read.
 */
import { Buffer } from '../buffer';
import { host } from '../host';

interface Size {
  width: number;
  height: number;
}
type Rect = Size & { x: number; y: number };
type Source = { capture: number } | { data: string } | { pixels: string; width: number; height: number };
type Step = { crop: Rect } | { resize: Size };

export class NativeImage {
  constructor(
    private readonly source: Source | null,
    private readonly size: Size,
    private readonly steps: Step[] = [],
  ) {}

  isEmpty(): boolean {
    return !this.source || this.size.width <= 0 || this.size.height <= 0;
  }
  getSize(): Size {
    return { ...this.size };
  }
  crop(rect: Rect): NativeImage {
    return new NativeImage(this.source, { width: rect.width, height: rect.height }, [...this.steps, { crop: { ...rect } }]);
  }
  resize(options: { width?: number; height?: number; quality?: string }): NativeImage {
    const { width, height } = this.size;
    if (!width || !height) return this;
    const w = Math.max(1, Math.round(options.width ?? (width * (options.height ?? height)) / height));
    const h = Math.max(1, Math.round(options.height ?? (height * w) / width));
    return new NativeImage(this.source, { width: w, height: h }, [...this.steps, { resize: { width: w, height: h } }]);
  }
  private read(format: 'png' | 'jpeg' | 'pixels', quality = 90): string {
    return this.isEmpty() ? '' : host.sync<string>('image.read', { source: this.source, size: this.size, steps: this.steps, format, quality });
  }
  toPNG(): Buffer {
    return Buffer.from(this.read('png'), 'base64');
  }
  toJPEG(quality: number): Buffer {
    return Buffer.from(this.read('jpeg', quality), 'base64');
  }
  toDataURL(): string {
    return this.isEmpty() ? 'data:image/png;base64,' : `data:image/png;base64,${this.read('png')}`;
  }
  /** Blue, green, red, alpha for each point of getSize(), as on the desktop. */
  toBitmap(): Buffer {
    return Buffer.from(this.read('pixels'), 'base64');
  }
  addRepresentation(): void {}
  setTemplateImage(): void {}
}

const empty = () => new NativeImage(null, { width: 0, height: 0 });

/** A picture of a page taken by Swift, or an empty one when there was nothing to take. */
export function captured(result: { capture: number; width: number; height: number } | null): NativeImage {
  return result ? new NativeImage({ capture: result.capture }, { width: result.width, height: result.height }) : empty();
}

function fromBytes(data: string): NativeImage {
  const size = data ? host.sync<Size | null>('image.size', { data }) : null;
  return size ? new NativeImage({ data }, size) : empty();
}

export const nativeImage = {
  createEmpty: empty,
  createFromBuffer: (bytes: Uint8Array): NativeImage => fromBytes(host.toBase64(bytes)),
  createFromBitmap: (bytes: Uint8Array, size: Size): NativeImage => new NativeImage({ pixels: host.toBase64(bytes), width: size.width, height: size.height }, { width: size.width, height: size.height }),
  createFromPath(path: string): NativeImage {
    try {
      return fromBytes(host.sync<string>('fs.read', { path }));
    } catch {
      return empty();
    }
  },
  createFromDataURL: (url: string): NativeImage => fromBytes(/^data:image\/[a-z+.-]+;base64,(.*)$/is.exec(url)?.[1] ?? ''),
};
