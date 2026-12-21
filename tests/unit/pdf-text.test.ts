import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pdfText } from '../../src/main/pdf-text';

describe('PDF text for the assistant', () => {
  it('reads the text of a PDF without rendering it', async () => {
    const data = new Uint8Array(readFileSync(join(__dirname, '../fixtures/hello.pdf')));
    const result = await pdfText(data, 10_000);
    expect(result.pages).toBe(1);
    expect(result.text).toContain('Hello PDF for Aether');
    expect(result.truncated).toBe(false);
  });
  it('cuts long text at the limit', async () => {
    const data = new Uint8Array(readFileSync(join(__dirname, '../fixtures/hello.pdf')));
    const result = await pdfText(data, 5);
    expect(result.text).toBe('Hello');
    expect(result.truncated).toBe(true);
  });
});
