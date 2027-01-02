/** The text of a PDF, read by PDFKit. */
import { host } from '../host';

export const MAX_PDF_BYTES = 30 * 1024 * 1024;

export async function pdfText(data: Uint8Array, maxChars: number): Promise<{ text: string; truncated: boolean; pages: number }> {
  const { text, pages } = await host.request<{ text: string; pages: number }>('pdf.text', { data: host.toBase64(data), maxChars });
  const clean = text.replace(/\n{3,}/g, '\n\n').trim();
  return { text: clean.slice(0, maxChars), truncated: clean.length > maxChars, pages };
}
