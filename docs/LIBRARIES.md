# Library evaluation

The brief listed several UI libraries. Each one was checked for licence, fit with React 19 +
Electron, size and runtime cost. Where a library did not fit, Aether has its own small
implementation of the same idea.

| Library | Decision | Why |
| --- | --- | --- |
| shadcn/ui | Used as a pattern, not a dependency | It is copy-in source, not a package. Aether's controls (`src/renderer/common/ui.tsx`) follow its accessible patterns, styled with Tailwind 4. |
| Magic UI, Eldora UI, Animata, Aceternity UI, React Bits | Ideas only | Copy-in components that pull in extra animation stacks per component. Aether uses Motion directly for the few effects it needs (shimmer, spotlight, animated borders), which keeps one animation library. |
| Uiverse | Ideas only | A gallery of CSS snippets under MIT; some button and toggle styles inspired Studio's button styles. No code copied. |
| liquid-glass-js | Not used | Not published on npm and loaded from a CDN, which a browser's privileged UI should not do. Replaced by `backdrop-filter` plus an SVG `feDisplacementMap` refraction layer (`.glass`, `.rim`). |
| ShaderGradient | Not used | Depends on three.js / react-three-fiber (large) and needs WebGL. Replaced by a small WebGL gradient (`src/renderer/common/LiquidBackground.tsx`) with a CSS gradient fallback when WebGL is unavailable. |
| Liquid Logo | Not used | Same reason; the About page logo is a small WebGL shader with a static fallback. |
| Ruflo | Not installed | It installs agent hooks into the developer's tooling, which is outside what a browser project should change. |
| Motion | Used | MIT, tree-shakeable, works with React 19. |
| Lucide | Used | ISC, icons are tree-shaken. |
| Zustand | Used | MIT, tiny state store for the UI and internal pages. |
| SQLite | Used via `node:sqlite` | Built into Node 24 inside Electron 45, so there is no native module to rebuild for each platform and architecture. |
| electron-updater | Used | MIT, the standard updater for electron-builder. Only runs on request. |
| core-js | Used in the iPhone app only | MIT. `URL`, `URLSearchParams` and `structuredClone` for JavaScriptCore, which has the language but not these. A build dependency; only these three are bundled. |
| zod | Used | MIT, validates settings, imports and IPC payloads. |

## AI chat (stage 4)

Added to render answers from a model. All of them are bundled into the internal pages and the
side panel; none load anything from the network at run time. The renderer is split into its own
chunk (`Markdown-*.js`, about 1.4 MB) that loads with the first answer, so it does not slow the
browser's start.

| Library | Version | Licence | Why |
| --- | --- | --- | --- |
| react-markdown | 10.1.0 | MIT | Turns Markdown into React elements without `dangerouslySetInnerHTML`; raw HTML in an answer is shown as text. |
| remark-gfm | 4.0.1 | MIT | Tables, task lists, strikethrough and autolinks. |
| remark-math + rehype-katex | 6.0.0 / 7.0.1 | MIT | `$…$` and `$$…$$` formulas. Rendered with `trust: false` and `throwOnError: false`. |
| katex | 0.19.1 | MIT (fonts SIL OFL 1.1) | Formula layout. Forced to 0.19.1 with an `overrides` entry because rehype-katex 7.0.1 pulls in 0.16.x, which has advisory GHSA-238p-pmpm-9mq7. |
| rehype-highlight (lowlight, highlight.js) | 7.0.2 (3.3.0, 11.11.2) | MIT (highlight.js BSD-3-Clause) | Code highlighting with the "common" language set, coloured from the theme's own variables. Language detection is off, which keeps long answers fast. |

## Reader mode (stage 5)

| Library | Version | Licence | Why |
| --- | --- | --- | --- |
| @mozilla/readability | 0.6.0 | Apache-2.0 | Finds the main article on a page (the same code as Firefox Reader View). Its source is bundled as text into the main process build, with its licence header, and runs inside the page's isolated world on a copy of the document. It is a dev dependency because nothing loads it at run time in Node. |

The reader never inserts page HTML: the script returns a tree of allowed elements, the main
process checks it again (`cleanNodes` in `src/shared/reader.ts`) and the reader page renders it
as React elements. Search uses the browser's CSS Custom Highlight API, so no library is needed.

## Aether 2.0: Math Tutor and AI Studio

All of these are bundled; none load anything from the network at run time. Each heavy one is
in its own chunk that loads only when its page opens.

| Library | Version | Licence | Why |
| --- | --- | --- | --- |
| mathjs | 15.3.0 | Apache-2.0 | The Math Tutor's own check of answers: parsing, numeric roots, domains, derivatives. Used through a restricted instance (`src/shared/math/engine.ts`) in which `import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative`, `resolve`, `reviver` and `compile` cannot be called from an expression, so a model's text never runs as code. |
| jsxgraph | 1.14.4 | MIT OR LGPL-3.0-or-later (used under MIT) | Function graphs in the Math Tutor. Only its board and curve API is used; its JessieCode interpreter (which contains an `eval`) is never given text. |
| monaco-editor | 0.58.0 | MIT | The code editor of AI Studio, with its own web workers (allowed by `worker-src 'self' blob:`). |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Text of PDF pages for the assistant. Bundled into the main process and run there with fonts, XFA and scripts off; only text comes out. |
| dompurify | 3.5.1 | MPL-2.0 OR Apache-2.0 | Not used directly: monaco-editor depends on it. Forced to 3.5.x with an `overrides` entry because the version monaco pulls in has a known advisory. |

## Aether 2.1: Shield filter data

| Data | Decision | Licence |
| --- | --- | --- |
| EasyList, EasyPrivacy | Used. Only whole-domain rules are kept and bundled as `src/main/shield/filters.json` (about 1.2 MB, loaded as a separate chunk when Shield starts). Built by `scripts/build-shield-filters.mjs`; the user can update them from easylist.to in Settings. | GPL v3 or CC BY-SA 3.0, used under **CC BY-SA 3.0** with attribution in the app (Settings → Aether Shield) and in `src/main/shield/NOTICE.md` |
| Klever Browser (github.com/dlsi13/klever-browser) | Studied for ideas only. Its own code has no licence, so no code, logo, graphics or layout was copied. | None chosen by its author |

No new npm dependency was added in 2.1.

## Aether 2.4: text recognition for the screen assistant

Used when the user presses "Find text and personal details". Bundled into `out/main/ocr` (about
11.6 MB before the installer's compression), read from there only, never from the network.

| Library | Version | Licence | Why |
| --- | --- | --- | --- |
| tesseract.js-core | 7.0.0 | Apache-2.0 | Tesseract as WebAssembly (only the SIMD LSTM build is shipped). No native module for each system and architecture. |
| @tesseract.js-data/eng, rus, uzb | 1.0.0 | MIT (packages); the trained data comes from Tesseract's tessdata, Apache-2.0 | English, Russian and Uzbek (Latin) models. |

Considered and not used: `tesseract.js` itself (its loader fetches files from a CDN unless told
otherwise, and starts its own workers); PaddleOCR and other ONNX models (better on tables, but
several times the size and a native runtime for each platform); the text recognition of Windows and
macOS (a native module for each, not the same languages, nothing on Linux). The notice for the
shipped files is `src/main/screen/NOTICE.md`.

## Services

| Service | Used for | Terms |
| --- | --- | --- |
| Open-Meteo (open-meteo.com) | The start page's weather widget, only when the widget is on the page | Free for non-commercial use without a key; data under CC BY 4.0, credited in the widget. Only the place the user typed is sent, from the main process. |
