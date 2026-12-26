/**
 * Renders a model's answer as Markdown: GitHub tables and task lists, LaTeX formulas (KaTeX)
 * and highlighted code with a Copy button. Raw HTML in the answer is shown as text, never run.
 * Images are not loaded (an answer could point at a tracking image); links open in a new tab
 * only for http(s) addresses, after the user clicks them.
 */
import { createContext, memo, useContext, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import 'katex/dist/katex.min.css';
import { normalizeMathDelimiters } from '@shared/markdown-math';
import { call } from '../api';
import { useT } from '../i18n';
import { CopyButton } from './CopyButton';

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object' && 'props' in node) return textOf((node as { props: { children?: ReactNode } }).props.children);
  return '';
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const { t } = useT();
  const code = textOf(children).replace(/\n$/, '');
  const child = Array.isArray(children) ? children[0] : children;
  const cls = (child && typeof child === 'object' && 'props' in child ? (child as { props: { className?: string } }).props.className : '') ?? '';
  const language = /language-([\w+-]+)/.exec(cls)?.[1] ?? '';
  return (
    <div className="ae-code my-2 rounded-[var(--ae-radius-sm)] border border-ae-border overflow-hidden">
      <div className="flex items-center justify-between px-2.5 h-7 text-[11px] text-muted bg-[var(--ae-raised)]">
        <span>{language || t('code')}</span>
        <CopyButton text={code} label={t('Copy code')} />
      </div>
      <pre className="m-0 p-2.5 overflow-x-auto text-[12px] leading-relaxed">{children}</pre>
    </div>
  );
}

/** Opens a link the user clicked: a new tab, unless the surface has no tabs of its own. */
export const OpenLink = createContext<(href: string) => void>((href) => void call('tab:create', { url: href, activate: true }));

function AnswerLink({ href, children }: { href?: string | undefined; children?: ReactNode }) {
  const open = useContext(OpenLink);
  const safe = typeof href === 'string' && /^https?:\/\//i.test(href);
  if (!safe) return <span className="underline decoration-dotted">{children}</span>;
  return (
    <a
      href={href}
      title={href}
      className="text-[var(--ae-accent)] underline underline-offset-2"
      onClick={(e) => {
        e.preventDefault();
        open(href);
      }}
    >
      {children}
    </a>
  );
}

/** Images are never loaded: the answer shows where one would be. */
function ImagePlaceholder({ alt, src }: { alt?: string | undefined; src?: unknown }) {
  const { t } = useT();
  return <span className="text-muted">[{t('image')}{alt ? `: ${alt}` : ''}{typeof src === 'string' ? ` (${src.slice(0, 80)})` : ''}]</span>;
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ href, children }) => <AnswerLink href={href}>{children}</AnswerLink>,
  img: ({ alt, src }) => <ImagePlaceholder alt={alt} src={src} />,
  table: ({ children }) => (
    <div className="overflow-x-auto my-2">
      <table className="ae-md-table">{children}</table>
    </div>
  ),
};

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="ae-markdown select-text break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore', trust: false }], [rehypeHighlight, { detect: false }]]}
        components={components}
      >
        {normalizeMathDelimiters(text)}
      </ReactMarkdown>
    </div>
  );
});
