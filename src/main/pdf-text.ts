/**
 * Text of a PDF for the assistant ("Explain this page" on a PDF tab). Chromium's PDF viewer
 * has no page text the assistant can read, so the file is fetched again in the tab's own
 * session and its text is taken out with PDF.js (Apache-2.0). Only text is read; scripts,
 * forms and attachments in the PDF are ignored, and nothing is rendered.
 */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';

// PDF.js runs its worker code on this thread when it finds it here (no worker file needed).
(globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = worker;

/** Largest PDF that is read, in bytes. */
export const MAX_PDF_BYTES = 30 * 1024 * 1024;

export async function pdfText(data: Uint8Array, maxChars: number): Promise<{ text: string; truncated: boolean; pages: number }> {
  const task = pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, enableXfa: false, stopAtErrors: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    let text = '';
    let truncated = false;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let line = '';
      for (const item of content.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        }
      }
      if (line) lines.push(line);
      text += `${lines.join('\n')}\n\n`;
      page.cleanup();
      if (text.length > maxChars) {
        truncated = n < doc.numPages || text.length > maxChars;
        break;
      }
    }
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    return { text: text.slice(0, maxChars), truncated: truncated || text.length > maxChars, pages: doc.numPages };
  } finally {
    await task.destroy();
  }
}
