/**
 * Puts React elements into a translated sentence, so word order stays the translator's:
 *   rich(translated, { key: <span className="ae-kbd">Esc</span> })  — translated text holding {key}
 * Fill plain-text placeholders with t() first; the ones left in braces are replaced here.
 */
import { Fragment, type ReactNode } from 'react';

export function rich(text: string, nodes: Record<string, ReactNode>): ReactNode {
  const parts = text.split(/\{(\w+)\}/);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <Fragment key={i}>{part in nodes ? nodes[part] : `{${part}}`}</Fragment> : part))}
    </>
  );
}
