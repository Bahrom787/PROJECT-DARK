/**
 * Reads the text in one picture with Tesseract, in a process of its own that ends right after:
 * it does not hold up the browser, a fault in it stays there, and its memory (with the picture)
 * goes back to the system. It gets everything it needs in one message and opens no file and no
 * connection.
 */
import createTesseract from 'tesseract.js-core/tesseract-core-simd-lstm.js';
import type { ReadLine } from '@shared/screen-ai';

export interface OcrJob {
  picture: Uint8Array;
  width: number;
  height: number;
  program: Uint8Array;
  languages: { name: string; data: Uint8Array }[];
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface Blocks {
  blocks: { paragraphs: { lines: { text: string; words: { text: string; confidence: number; bbox: Box }[] }[] }[] }[] | null;
}

/** Below this, what was "read" is mostly lines and icons. */
const MIN_CONFIDENCE = 30;
const LSTM_ONLY = 1;

async function read(job: OcrJob): Promise<ReadLine[]> {
  const quiet = () => undefined;
  const tesseract = await createTesseract({ wasmBinary: job.program, TesseractProgress: quiet, print: quiet, printErr: quiet });
  for (const { name, data } of job.languages) tesseract.FS.writeFile(`./${name}.traineddata`, data);
  const api = new tesseract.TessBaseAPI();
  if (api.Init(null, job.languages.map((l) => l.name).join('+'), LSTM_ONLY) !== 0) throw new Error('Tesseract did not start');
  tesseract.FS.writeFile('/input', job.picture);
  if (api.SetImageFile(1, 0) === 1) throw new Error('The picture could not be read');
  api.Recognize(null);
  const { blocks } = JSON.parse(api.GetJSONText()) as Blocks;
  const lines: ReadLine[] = [];
  for (const block of blocks ?? [])
    for (const paragraph of block.paragraphs)
      for (const line of paragraph.lines) {
        const words = line.words
          .filter((w) => w.confidence >= MIN_CONFIDENCE && w.text.trim())
          .map((w) => ({ text: w.text.trim(), box: { x: w.bbox.x0 / job.width, y: w.bbox.y0 / job.height, width: (w.bbox.x1 - w.bbox.x0) / job.width, height: (w.bbox.y1 - w.bbox.y0) / job.height } }));
        if (words.length) lines.push({ text: words.map((w) => w.text).join(' '), words });
      }
  return lines;
}

// It is ended from outside as soon as it has answered; this is for when nobody is there to do so.
setTimeout(() => process.exit(), 120_000);

process.parentPort.once('message', ({ data }) => {
  void read(data as OcrJob).then(
    (lines) => process.parentPort.postMessage({ lines }),
    (error: unknown) => process.parentPort.postMessage({ error: String(error) }),
  );
});
