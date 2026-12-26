/**
 * Reading the text of a picture on this computer (Tesseract, English, Russian and Uzbek), when the
 * user asks for it while looking over the picture. It finds personal details to hide, and gives
 * the picture's text to people who cannot see it. The answers do not depend on it: formulas and
 * tables are beyond it, a model with vision reads those.
 */
import { nativeImage, utilityProcess } from 'electron';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import type { ReadLine } from '@shared/screen-ai';
import { OCR_DIR } from '../paths';
import type { OcrJob } from './ocr-process';
import ocrProcess from './ocr-process?modulePath';

const LANGUAGES = ['rus', 'eng', 'uzb'];
const LIMIT_MS = 60_000;

/** Takes over `picture` and wipes it. `signal` ends the process at once, with its copy of the picture. */
export async function readPicture(picture: Buffer, signal: AbortSignal): Promise<ReadLine[]> {
  try {
    const { width, height } = nativeImage.createFromBuffer(picture).getSize();
    const languages = await Promise.all(LANGUAGES.map(async (name) => ({ name, data: await promisify(gunzip)(await readFile(join(OCR_DIR, `${name}.traineddata.gz`))) })));
    const job: OcrJob = { picture, width, height, program: await readFile(join(OCR_DIR, 'tesseract.wasm')), languages };
    signal.throwIfAborted();
    const child = utilityProcess.fork(ocrProcess, [], { serviceName: 'Aether text recognition', stdio: 'ignore' });
    try {
      return await new Promise<ReadLine[]>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Text recognition took too long')), LIMIT_MS);
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(new Error('Text recognition was stopped'));
          },
          { once: true },
        );
        child.once('message', (message: { lines?: ReadLine[]; error?: string }) => {
          clearTimeout(timer);
          if (message.lines) resolve(message.lines);
          else reject(new Error(message.error ?? 'Text recognition failed'));
        });
        child.once('exit', () => {
          clearTimeout(timer);
          reject(new Error('Text recognition stopped'));
        });
        // A process that is still starting cannot be ended yet, so that is done here.
        child.once('spawn', () => (signal.aborted ? void child.kill() : child.postMessage(job)));
      });
    } finally {
      child.kill();
    }
  } finally {
    picture.fill(0);
  }
}
