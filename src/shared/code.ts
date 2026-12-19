/** AI Studio: files and projects shared between the main process and the page. */
export interface CodeProject {
  id: string;
  name: string;
  files: { path: string; content: string }[];
  /** Files left out: too many, too large or not text. */
  skipped: number;
}

export type CodeLanguage = 'html' | 'css' | 'javascript' | 'typescript' | 'python' | 'sql' | 'json' | 'markdown' | 'plaintext';

/** Monaco's language for a file name. React files are JavaScript or TypeScript with JSX. */
export function languageOf(path: string): CodeLanguage {
  const ext = path.toLowerCase().split('.').pop() ?? '';
  if (ext === 'html' || ext === 'htm' || ext === 'svg') return 'html';
  if (ext === 'css') return 'css';
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs' || ext === 'jsx') return 'javascript';
  if (ext === 'ts' || ext === 'tsx') return 'typescript';
  if (ext === 'py') return 'python';
  if (ext === 'sql') return 'sql';
  if (ext === 'json') return 'json';
  if (ext === 'md') return 'markdown';
  return 'plaintext';
}

/** The code blocks of a model's answer, with their language tag. */
export function codeBlocks(answer: string): { lang: string; code: string }[] {
  const out: { lang: string; code: string }[] = [];
  for (const m of answer.matchAll(/```([\w+-]*)[^\n]*\n([\s\S]*?)```/g)) out.push({ lang: (m[1] ?? '').toLowerCase(), code: (m[2] ?? '').replace(/\n$/, '') });
  return out;
}

/**
 * One document for the preview frame: the HTML file with the project's CSS and JavaScript files
 * that it links put inline, because the sandboxed frame cannot load files.
 */
export function previewDocument(files: { path: string; content: string }[], entry: string): string {
  const byPath = new Map(files.map((f) => [f.path.replace(/^\.\//, ''), f.content]));
  const file = byPath.get(entry) ?? '';
  const lang = languageOf(entry);
  if (lang === 'css') return `<!doctype html><style>${file}</style><p>CSS preview</p>`;
  if (lang === 'javascript') return `<!doctype html><body><script>${file.replace(/<\/script/gi, '<\\/script')}</script></body>`;
  const dir = entry.includes('/') ? entry.slice(0, entry.lastIndexOf('/') + 1) : '';
  const resolve = (href: string) => byPath.get((dir + href).replace(/^\.\//, '').replace(/\/\.\//g, '/')) ?? byPath.get(href.replace(/^\.\//, ''));
  return file
    .replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href: string) => {
      const css = resolve(href);
      return css !== undefined ? `<style>${css}</style>` : tag;
    })
    .replace(/<script\b([^>]*)src=["']([^"']+\.m?js)["']([^>]*)><\/script>/gi, (tag, a: string, src: string, b: string) => {
      const js = resolve(src);
      return js !== undefined ? `<script${a}${b}>${js.replace(/<\/script/gi, '<\\/script')}</script>` : tag;
    });
}
