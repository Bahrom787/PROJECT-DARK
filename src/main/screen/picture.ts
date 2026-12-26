/**
 * Pictures of the screen: taking one, making it fit for a model, and keeping copies on this
 * computer when the user turned that on. Nothing here runs by itself.
 */
import { desktopCapturer, nativeImage, type NativeImage } from 'electron';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_IMAGE_CHARS } from '@shared/ai-images';
import { fitPicture, sourceForDisplay, type ScreenDisplay } from '@shared/screen-ai';
import type { CapturedPicture } from './screen-flow';

/** A PNG up to this size is sent as it is (sharp letters and formulas); a larger one as JPEG. */
const PNG_LIMIT_BYTES = 3_500_000;
const THUMBNAIL_WIDTH = 480;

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
 */
export async function takePicture(display: ScreenDisplay, displayCount: number): Promise<NativeImage> {
  const size = { width: Math.round(display.width * display.scale), height: Math.round(display.height * display.scale) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size, fetchWindowIcons: false });
  const source = sourceForDisplay(sources, display.id, displayCount);
  if (!source) throw new CaptureError('not-found');
  if (source.thumbnail.isEmpty()) throw new CaptureError('empty');
  return source.thumbnail;
}

/** The picture as a data: URL no longer than `maxSide`, and a small copy to show. */
export function preparePicture(image: NativeImage, maxSide: number): CapturedPicture {
  const { width, height } = image.getSize();
  const fitted = fitPicture(width, height, maxSide);
  const sized = fitted.width === width ? image : image.resize({ ...fitted, quality: 'best' });
  let picture = '';
  const png = sized.toPNG();
  if (png.length <= PNG_LIMIT_BYTES) picture = `data:image/png;base64,${png.toString('base64')}`;
  for (const quality of [90, 75, 60]) {
    if (picture && picture.length <= MAX_IMAGE_CHARS) break;
    picture = `data:image/jpeg;base64,${sized.toJPEG(quality).toString('base64')}`;
  }
  const thumb = width > THUMBNAIL_WIDTH ? image.resize({ width: THUMBNAIL_WIDTH, quality: 'good' }) : image;
  return { picture, thumbnail: `data:image/jpeg;base64,${thumb.toJPEG(70).toString('base64')}` };
}

/** Only files this class wrote are counted or deleted. */
const FILE_NAME = /^screen-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\.(?:png|jpg)$/;

export function pictureFileName(date: Date, type: 'png' | 'jpg', n = 0): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `screen-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}${n ? `-${n}` : ''}.${type}`;
}

/** The bytes and file type of a picture made by preparePicture. */
export function pictureBytes(dataUrl: string): { bytes: Buffer; type: 'png' | 'jpg' } {
  const [head = '', data = ''] = dataUrl.split(',', 2);
  return { bytes: Buffer.from(data, 'base64'), type: head.includes('image/png') ? 'png' : 'jpg' };
}

/** The user's own folder of kept pictures. */
export class PictureStore {
  constructor(readonly folder: string) {}

  async save(dataUrl: string, now = new Date()): Promise<string> {
    const { bytes, type } = pictureBytes(dataUrl);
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
