declare module '*?raw' {
  const source: string;
  export default source;
}

/** PDF.js's worker module, loaded on the main thread by pdf-text.ts. */
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs';
