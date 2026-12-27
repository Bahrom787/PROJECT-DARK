/** The parts of tesseract.js-core used in ocr-process.ts; the package has no types. */
declare module 'tesseract.js-core/tesseract-core-simd-lstm.js' {
  interface TessBaseAPI {
    Init(path: null, languages: string, engine: number): number;
    SetImageFile(orientation: number, angle: number): number;
    Recognize(monitor: null): number;
    GetJSONText(): string;
  }
  interface Tesseract {
    FS: { writeFile(path: string, data: Uint8Array): void };
    TessBaseAPI: new () => TessBaseAPI;
  }
  const create: (options: { wasmBinary: Uint8Array; TesseractProgress: () => void; print: () => void; printErr: () => void }) => Promise<Tesseract>;
  export default create;
}
