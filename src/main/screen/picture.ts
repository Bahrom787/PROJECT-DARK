/**
 * Pictures of the screen: taking one, making it fit for a model, and keeping copies on this
 * computer when the user turned that on. Nothing here runs by itself.
 */
import { desktopCapturer, nativeImage, type NativeImage } from 'electron';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_IMAGE_CHARS } from '@shared/ai-images';
import { fitPicture, sourceForDisplay, toPixels, type PictureEdit, type ScreenDisplay } from '@shared/screen-ai';
import type { Rect } from '@shared/types';

/** A PNG up to this size is sent as it is (sharp letters and formulas); a larger one as JPEG. */
const PNG_LIMIT_BYTES = 3_500_000;

export type CaptureProblem = 'not-found' | 'empty';

export class CaptureError extends Error {
  constructor(readonly problem: CaptureProblem) {
    super(problem);
    this.name = 'CaptureError';
  }
}

/**
 * One picture of one monitor, at the monitor's own resolution. This asks the system for a still
 * picture; no screen stream is opened. Windows that a program protects from capture arrive black,
 * as the system draws them, and stay so.
 *
 * With several monitors the system hands over a picture of each; Electron has no way to ask for
 * one. Only the one of `display` is looked at, the others are dropped unread.
 */
export async function takePicture(display: ScreenDisplay, displayCount: number): Promise<NativeImage> {
  const size = { width: Math.round(display.width * display.scale), height: Math.round(display.height * display.scale) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size, fetchWindowIcons: false });
  const source = sourceForDisplay(sources, display.id, displayCount);
  if (!source) throw new CaptureError('not-found');
  if (source.thumbnail.isEmpty()) throw new CaptureError('empty');
  return source.thumbnail;
}

/** Paints areas of raw pixels (4 bytes each) black, so nothing of what was there is left. */
export function blackOut(pixels: Buffer, width: number, height: number, areas: readonly Rect[]): void {
  const black = Buffer.from([0, 0, 0, 255]);
  for (const a of areas) {
    const right = Math.min(width, a.x + a.width);
    const bottom = Math.min(height, a.y + a.height);
    for (let y = Math.max(0, a.y); y < bottom; y++) pixels.fill(black, (y * width + Math.max(0, a.x)) * 4, (y * width + right) * 4);
  }
}

/**
 * The picture that is sent: hidden areas painted black in the pixels themselves, then cut to the
 * chosen part, then made no longer than `maxSide`. It is a new picture; no copy of what was left
 * out goes with it.
 */
export function editPicture(picture: Buffer, edit: PictureEdit, maxSide: number): Buffer {
  let image = nativeImage.createFromBuffer(picture);
  const { width, height } = image.getSize();
  if (!width || !height) throw new CaptureError('empty');
  if (edit.hide.length) {
    const pixels = image.toBitmap();
    blackOut(pixels, width, height, edit.hide.map((r) => toPixels(r, width, height)));
    image = nativeImage.createFromBitmap(pixels, { width, height });
    pixels.fill(0);
  }
  if (edit.crop) image = image.crop(toPixels(edit.crop, width, height));
  const size = image.getSize();
  const fitted = fitPicture(size.width, size.height, maxSide);
  if (fitted.width !== size.width) image = image.resize({ ...fitted, quality: 'best' });
  const png = image.toPNG();
  if (png.length <= PNG_LIMIT_BYTES) return png;
  png.fill(0);
  let jpeg = image.toJPEG(90);
  for (const quality of [75, 60]) {
    // As base64, which is a third longer.
    if ((jpeg.length * 4) / 3 + 40 <= MAX_IMAGE_CHARS) break;
    jpeg = image.toJPEG(quality);
  }
  return jpeg;
}

/** Only files this class wrote are counted or deleted. */
const FILE_NAME = /^screen-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\.(?:png|jpg)$/;

export function pictureFileName(date: Date, type: 'png' | 'jpg', n = 0): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `screen-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}${n ? `-${n}` : ''}.${type}`;
}

export function pictureType(picture: Buffer): 'png' | 'jpg' {
  return picture[0] === 0x89 ? 'png' : 'jpg';
}

/** The user's own folder of kept pictures. */
export class PictureStore {
  constructor(readonly folder: string) {}

  async save(bytes: Buffer, now = new Date()): Promise<string> {
    const type = pictureType(bytes);
    await mkdir(this.folder, { recursive: true });
    for (let n = 0; ; n++) {
      const path = join(this.folder, pictureFileName(now, type, n));
      try {
        await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
        return path;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || n > 50) throw error;
      }
    }
  }

  private async files(): Promise<string[]> {
    const names = await readdir(this.folder).catch(() => [] as string[]);
    return names.filter((name) => FILE_NAME.test(name));
  }

  async usage(): Promise<{ count: number; bytes: number }> {
    const names = await this.files();
    const sizes = await Promise.all(names.map((name) => stat(join(this.folder, name)).then((s) => s.size, () => 0)));
    return { count: names.length, bytes: sizes.reduce((a, b) => a + b, 0) };
  }

  /** Deletes the kept pictures (and nothing else that may be in the folder). */
  async clear(): Promise<number> {
    const names = await this.files();
    await Promise.all(names.map((name) => rm(join(this.folder, name), { force: true })));
    return names.length;
  }
}

/** For the notification area: Aether's mark, drawn small enough for each system. */
export function trayIcon(png: string, png2x: string, template: boolean): NativeImage {
  const icon = nativeImage.createFromBuffer(Buffer.from(png, 'base64'));
  icon.addRepresentation({ scaleFactor: 2, buffer: Buffer.from(png2x, 'base64') });
  if (template) icon.setTemplateImage(true);
  return icon;
}
