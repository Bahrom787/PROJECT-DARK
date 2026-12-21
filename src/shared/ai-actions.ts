/**
 * What the page context menu can ask the assistant to do. Nothing is sent by itself: the
 * prompt goes into the composer and the selected text or the page is attached with a preview,
 * so the user sees and confirms what will go to the model.
 *
 * Labels are interface text (marked with msg(), shown through t()). Prompts go to the model and
 * stay in English.
 */
import { msg } from './i18n';

export type AiActionId =
  | 'ask'
  | 'explain'
  | 'explain-code'
  | 'summarize-selection'
  | 'translate-ru'
  | 'translate-en'
  | 'translate-uz'
  | 'page-explain'
  | 'page-summarize'
  | 'page-key-ideas'
  | 'page-notes'
  | 'page-docs'
  | 'terms'
  | 'selection-flashcards'
  | 'page-flashcards'
  | 'page-tables'
  | 'page-compare'
  | 'page-ask'
  | 'article-summarize'
  | 'article-key-ideas'
  | 'dev-diagnose';

export interface AiAction {
  id: AiActionId;
  label: string;
  /** Put in the composer; the user can change it before sending. */
  prompt: string;
  /** Mode to switch to when the chat is still empty. */
  mode: string | null;
  /** Attaches the whole page instead of the selected text. */
  page: boolean;
  /** Shown in the page context menu (Dev Studio's own action is not). */
  menu?: boolean;
}

export const AI_ACTIONS: readonly AiAction[] = [
  { id: 'ask', label: msg('Ask about the selection'), prompt: '', mode: null, page: false },
  { id: 'explain', label: msg('Explain the selection'), prompt: 'Explain the selected text in simple words.', mode: null, page: false },
  { id: 'explain-code', label: msg('Explain this code'), prompt: 'Explain what this code does, step by step, and point out possible bugs.', mode: 'coding', page: false },
  { id: 'summarize-selection', label: msg('Summarize the selection'), prompt: 'Summarize the selected text.', mode: 'summarize', page: false },
  { id: 'translate-ru', label: msg('Translate into Russian'), prompt: 'Translate the selected text into Russian.', mode: 'translate-ru', page: false },
  { id: 'translate-en', label: msg('Translate into English'), prompt: 'Translate the selected text into English.', mode: 'translate-en', page: false },
  { id: 'translate-uz', label: msg('Translate into Uzbek'), prompt: 'Translate the selected text into Uzbek.', mode: 'translate-uz', page: false },
  { id: 'page-explain', label: msg('Explain this page'), prompt: 'Explain what this page is about.', mode: null, page: true },
  { id: 'page-summarize', label: msg('Summarize this article'), prompt: 'Summarize this article.', mode: 'summarize', page: true },
  { id: 'page-key-ideas', label: msg('Find the key ideas'), prompt: 'List the key ideas of this page.', mode: null, page: true },
  { id: 'page-notes', label: msg('Make study notes'), prompt: 'Make structured study notes from this page.', mode: 'study', page: true },
  { id: 'article-summarize', label: msg('Summarize the article'), prompt: 'Summarize this article.', mode: 'summarize', page: false, menu: false },
  { id: 'article-key-ideas', label: msg('Key ideas'), prompt: 'List the key ideas of this article.', mode: 'summarize', page: false, menu: false },
  {
    id: 'dev-diagnose',
    label: msg('Explain with AI'),
    prompt: 'Explain these errors or findings, what most likely causes them, and how to fix them.',
    mode: 'coding',
    page: false,
    menu: false,
  },
  { id: 'terms', label: msg('Explain the difficult terms'), prompt: 'List the difficult or technical terms in the selected text and explain each in one or two simple sentences.', mode: 'study', page: false },
  {
    id: 'selection-flashcards',
    label: msg('Make flashcards'),
    prompt: 'Make study flashcards from the selected text as a Markdown table with two columns, Question and Answer. Use only facts from the text.',
    mode: 'study',
    page: false,
  },
  { id: 'page-ask', label: msg('Ask about this page'), prompt: '', mode: null, page: true },
  {
    id: 'page-flashcards',
    label: msg('Make flashcards from this page'),
    prompt: 'Make 10 study flashcards from this page as a Markdown table with two columns, Question and Answer. Use only facts from the page.',
    mode: 'study',
    page: true,
  },
  {
    id: 'page-tables',
    label: msg('Analyze the tables on this page'),
    prompt: 'Find the tables or tabular data on this page. For each, say what it shows, the main patterns, highest and lowest values, and anything that looks inconsistent. Do not invent numbers that are not in the page.',
    mode: 'research',
    page: true,
  },
  {
    id: 'page-compare',
    label: msg('Compare with other open pages'),
    prompt: 'Compare the attached pages: what they agree on, where they differ, and which claims only one of them makes. Attach the other pages with “Attach a page…” before sending.',
    mode: 'research',
    page: true,
  },
  { id: 'page-docs', label: msg('Analyze this documentation'), prompt: 'Analyze this documentation: what it covers, the main APIs or steps, and anything unclear.', mode: 'research', page: true },
];

export function findAiAction(id: string): AiAction | undefined {
  return AI_ACTIONS.find((a) => a.id === id);
}
