/**
 * Formulas as models write them (Aether 2.3). Many local models (Qwen, DeepSeek, Llama) write
 * LaTeX between \( \) and \[ \]; the Markdown renderer only knows $ and $$, so such formulas
 * showed as raw text with backslashes. This turns them into $ and $$, leaving code alone.
 */
export function normalizeMathDelimiters(text: string): string {
  // Split out fenced code blocks and inline code: nothing inside them changes.
  const parts = text.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/g);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part;
      return part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_m, body: string) => `\n$$\n${body.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_m, body: string) => `$${body.trim()}$`);
    })
    .join('');
}

/** A conversation as a Markdown document, for export: the questions and the answers only. */
export function conversationMarkdown(title: string, messages: { role: 'user' | 'assistant' | 'system'; content: string; context?: string | undefined; label?: string | undefined; error?: boolean | undefined }[], labels: { you: string; ai: string; attached: string }): string {
  const lines = [`# ${title.replace(/[\r\n]+/g, ' ')}`, ''];
  for (const m of messages) {
    if (m.role === 'system' || m.error) continue;
    if (m.context) {
      lines.push(`> ${labels.attached}: ${(m.label ?? m.context).replace(/[\r\n]+/g, ' ')}`, '');
      continue;
    }
    lines.push(`## ${m.role === 'user' ? labels.you : labels.ai}`, '', m.content.trim(), '');
  }
  return lines.join('\n');
}
