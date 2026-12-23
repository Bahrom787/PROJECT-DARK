/** Saved AI chats: what is stored per profile and how a chat is exported. */
import { splitThinking, type AiRequestStats } from './ai';
import { translator, type Translator } from './i18n';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** For context messages (page, file): the text sent to the model, already wrapped and redacted. */
  content: string;
  /** Context messages show this instead of their content. */
  label?: string;
  context?: 'page' | 'file';
  /** Pictures sent with this message (data: URLs). Kept for this session only, not saved. */
  images?: string[];
  /** Reasoning the server streamed separately from the answer. */
  reasoning?: string;
  error?: boolean;
  note?: string;
  stats?: AiRequestStats;
  model?: string;
  /** Aether 2.3: the mode Smart Model Routing chose for this answer. */
  routed?: string;
  createdAt: number;
}

export interface ChatSummary {
  id: string;
  title: string;
  folderId: string | null;
  pinned: boolean;
  mode: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  /** A short piece of the matching text when the list was searched. */
  match?: string;
}

export interface Chat extends ChatSummary {
  messages: ChatMessage[];
}

export interface ChatFolder {
  id: string;
  name: string;
  position: number;
}

export interface ChatSave {
  id: string;
  mode: string;
  messages: ChatMessage[];
  /** Only used when the chat is new; later titles change by rename. */
  title?: string;
}

export const MAX_CHAT_MESSAGES = 500;

/** A title from the first thing the user asked. */
export function titleFrom(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (!line) return 'New chat';
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

const when = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 16);

/** Exports are in English unless the interface translator is passed. */
export function chatToMarkdown(chat: Pick<Chat, 'title' | 'createdAt' | 'messages'>, tr: Pick<Translator, 't'> = translator('en')): string {
  const { t } = tr;
  const out = [`# ${chat.title}`, '', `_${t('Exported from Aether, chat started {time} UTC.', { time: when(chat.createdAt) })}_`, ''];
  for (const m of chat.messages) {
    if (m.context) {
      out.push(`> ${m.label ?? t('Attachment')}`, '');
      continue;
    }
    const answer = m.role === 'assistant' ? splitThinking(m.content).answer : m.content;
    out.push(m.role === 'user' ? `## ${t('You')}` : `## ${t('Assistant')}${m.model ? ` (${m.model})` : ''}`, '', answer.trim() || `_${t('(no answer)')}_`, '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

export function chatToText(chat: Pick<Chat, 'title' | 'createdAt' | 'messages'>, tr: Pick<Translator, 't'> = translator('en')): string {
  const { t } = tr;
  const out = [chat.title, t('Exported from Aether, chat started {time} UTC.', { time: when(chat.createdAt) }), ''];
  for (const m of chat.messages) {
    if (m.context) {
      out.push(`[${m.label ?? t('Attachment')}]`, '');
      continue;
    }
    const answer = m.role === 'assistant' ? splitThinking(m.content).answer : m.content;
    out.push(m.role === 'user' ? `${t('You')}:` : `${t('Assistant')}:`, answer.trim() || t('(no answer)'), '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

/** File name for an export, without characters that file systems reject. */
export function exportFileName(title: string, format: 'md' | 'txt'): string {
  const printable = [...title].map((c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('');
  const base = printable.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'chat';
  return `${base}.${format}`;
}
