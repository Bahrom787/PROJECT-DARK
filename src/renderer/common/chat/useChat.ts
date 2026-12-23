/**
 * One chat: its messages, the answer being streamed, and saving to the profile's chat history.
 * The model only gets what is in the chat: the user's messages, earlier answers (without the
 * model's reasoning) and the page or file text the user attached and saw before sending.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { splitThinking } from '@shared/ai';
import type { ChatMessage } from '@shared/ai-chat';
import { allModes, findMode, resolveModeRequest, systemPromptFor } from '@shared/ai-modes';
import { guessTask, routeAllowed } from '@shared/ai-routing';
import { msg } from '@shared/i18n';
import type { AiChatMessage, AiHandoff, AiStreamEvent } from '@shared/ipc';
import type { AiParams } from '@shared/settings';
import { call, on } from '../api';
import { useT } from '../i18n';
import { useCore, useOwnWorkspace } from '../store';
import { cleanError, newId } from './useConnection';

/** Text the user approved for sending: a page or a file, already redacted and wrapped. */
export interface ContextItem {
  kind: 'page' | 'file';
  label: string;
  content: string;
}

/** The text sent back as history: the answer only, without the model's reasoning. */
export const historyText = (m: ChatMessage) => (m.role === 'assistant' ? splitThinking(m.content).answer : m.content);

export interface ChatState {
  chatId: string | null;
  mode: string;
  messages: ChatMessage[];
  streaming: string | null;
  setMode: (mode: string) => void;
  open: (id: string | null) => Promise<void>;
  send: (text: string, contexts: ContextItem[], providerId: string, images?: string[]) => Promise<void>;
  regenerate: (providerId: string) => Promise<void>;
  editAndResend: (messageId: string, text: string, providerId: string) => Promise<void>;
  remove: (messageId: string) => void;
  stop: () => void;
  /** The chat as it stands, for another surface; this one stops showing the answer being written. */
  handOff: (target: AiHandoff['target']) => AiHandoff;
  /** Takes over a chat from another surface, with the answer being written, if any. */
  adopt: (handoff: AiHandoff) => Promise<void>;
}

/** What a surface adds to every request it sends (the HUD's short answers and effort). */
export interface ChatOptions {
  /** Added to the mode's system prompt. */
  extraSystem?: () => string | null;
  /** Replace the mode's values for this surface's requests. */
  params?: () => Partial<AiParams>;
  /** A model this surface picked for the connection the request goes to (the HUD's model menu). */
  model?: (providerId: string) => string | null;
}

export function useChat(initialChatId: string | null = null, onSaved?: (id: string) => void, options?: ChatOptions): ChatState {
  const settings = useCore((s) => s.settings);
  const workspaceMode = useOwnWorkspace()?.aiMode ?? null;
  const [chatId, setChatId] = useState<string | null>(initialChatId);
  const [mode, setModeState] = useState<string>(workspaceMode ?? settings?.ai.defaultMode ?? 'general');
  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const chatIdRef = useRef<string | null>(initialChatId);
  const modeRef = useRef(mode);
  const workspaceModeRef = useRef(workspaceMode);
  workspaceModeRef.current = workspaceMode;
  const streamTarget = useRef<string | null>(null);
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  /** While a moved answer is being taken over, its events wait here (see adopt). */
  const adopting = useRef<{ id: string; events: AiStreamEvent[] } | null>(null);
  const handleRef = useRef<(event: AiStreamEvent) => void>(() => undefined);
  const tr = useT();
  const trRef = useRef(tr);
  trRef.current = tr;

  const setMessages = (next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessagesState(next);
  };
  const update = (id: string, change: (m: ChatMessage) => ChatMessage) => setMessages(messagesRef.current.map((m) => (m.id === id ? change(m) : m)));

  const persist = useCallback(async () => {
    const list = messagesRef.current;
    if (!list.some((m) => m.role === 'user' && !m.context)) return;
    const id = chatIdRef.current ?? newId();
    const fresh = chatIdRef.current === null;
    chatIdRef.current = id;
    setChatId(id);
    try {
      await call('chats:save', { id, mode: modeRef.current, messages: list });
      if (fresh) savedRef.current?.(id);
    } catch {
      /* the chat stays on screen; saving is tried again after the next answer */
    }
  }, []);

  /** Applies one event of the answer being written. */
  handleRef.current = (event: AiStreamEvent) => {
    const id = event.requestId;
    switch (event.type) {
      case 'queued':
        // Notes are stored in English and translated where they are shown.
        update(id, (m) => ({ ...m, note: msg('Waiting for the previous answer to finish…') }));
        break;
      case 'started': {
        const { tp } = trRef.current;
        update(id, (m) => {
          const { note: _drop, ...rest } = m;
          return {
            ...rest,
            model: event.model,
            ...(event.trimmed
              ? { note: tp(event.trimmed, '{n} older message was left out to fit the model’s context.', '{n} older messages were left out to fit the model’s context.') }
              : {}),
          };
        });
        break;
      }
      case 'delta':
        update(id, (m) => ({ ...m, content: m.content + event.text }));
        break;
      case 'reasoning':
        update(id, (m) => ({ ...m, reasoning: (m.reasoning ?? '') + event.text }));
        break;
      case 'error':
        update(id, (m) => ({
          ...m,
          content: m.content || event.message,
          error: !m.content,
          ...(m.content ? { note: event.message } : {}),
          ...(event.stats ? { stats: event.stats } : {}),
        }));
        streamTarget.current = null;
        setStreaming(null);
        void persist();
        break;
      case 'done':
        update(id, (m) => ({ ...m, ...(event.stats ? { stats: event.stats } : {}), ...(event.cancelled ? { note: msg('Stopped.') } : {}) }));
        streamTarget.current = null;
        setStreaming(null);
        void persist();
        break;
    }
  };

  useEffect(
    () =>
      on('ai:stream', (event) => {
        if (adopting.current?.id === event.requestId) {
          adopting.current.events.push(event);
          return;
        }
        if (event.requestId !== streamTarget.current) return;
        handleRef.current(event);
      }),
    [],
  );

  const open = useCallback(async (id: string | null) => {
    if (streamTarget.current) void call('ai:cancel', streamTarget.current);
    streamTarget.current = null;
    setStreaming(null);
    chatIdRef.current = id;
    setChatId(id);
    if (!id) {
      setMessages([]);
      const def = workspaceModeRef.current ?? useCore.getState().settings?.ai.defaultMode ?? 'general';
      modeRef.current = def;
      setModeState(def);
      return;
    }
    const chat = await call('chats:get', id);
    // Another chat was opened, or an answer started, while this one loaded: leave that one alone.
    if (chatIdRef.current !== id || streamTarget.current) return;
    if (!chat) {
      chatIdRef.current = null;
      setChatId(null);
      setMessages([]);
      return;
    }
    modeRef.current = chat.mode;
    setModeState(chat.mode);
    setMessages(chat.messages);
  }, []);

  useEffect(() => {
    if (initialChatId) void open(initialChatId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Smart Model Routing: the mode for this one message, when routing is on and the chat is still
   * on its default mode; null keeps the chat's mode. Never to a server on the internet that the
   * chat would not have used anyway.
   */
  const routeFor = (text: string, hasImages: boolean, providerId: string): string | null => {
    const s = useCore.getState().settings;
    if (!s?.ai.smartRouting) return null;
    const def = workspaceModeRef.current ?? s.ai.defaultMode;
    if (modeRef.current !== def) return null;
    const guess = guessTask(text, hasImages, tr.locale);
    if (!guess || guess.mode === modeRef.current || !allModes(s.ai.customModes).some((m) => m.id === guess.mode)) return null;
    const providers = s.ai.providers;
    const from = resolveModeRequest(findMode(modeRef.current, s.ai.customModes), providerId, providers, s.ai.modeSettings[modeRef.current]).providerId;
    const to = resolveModeRequest(findMode(guess.mode, s.ai.customModes), providerId, providers, s.ai.modeSettings[guess.mode]).providerId;
    return routeAllowed(providers.find((p) => p.id === from) ?? null, providers.find((p) => p.id === to) ?? null) ? guess.mode : null;
  };

  /** Asks the model to answer the history as it stands. */
  const run = async (history: ChatMessage[], providerId: string, routed: string | null = null) => {
    const s = useCore.getState().settings;
    const m = findMode(routed ?? modeRef.current, s?.ai.customModes);
    const answer: ChatMessage = { id: newId(), role: 'assistant', content: '', createdAt: Date.now(), ...(routed ? { routed } : {}) };
    setMessages([...history, answer]);
    streamTarget.current = answer.id;
    setStreaming(answer.id);
    const extra = optionsRef.current?.extraSystem?.() ?? null;
    const wire: AiChatMessage[] = [
      { role: 'system', content: extra ? `${systemPromptFor(m)}\n\n${extra}` : systemPromptFor(m) },
      ...history
        .filter((x) => !x.error && (historyText(x) || x.images?.length))
        .map((x) => ({ role: x.role, content: historyText(x), ...(x.role === 'user' && x.images?.length ? { images: x.images } : {}) })),
    ];
    // The mode may have its own connection, model and values (Settings → AI assistant → Modes).
    const target = resolveModeRequest(m, providerId, s?.ai.providers ?? [], s?.ai.modeSettings[m.id]);
    const surface = optionsRef.current?.params?.() ?? {};
    const params = { ...target.params, ...surface };
    const model = optionsRef.current?.model?.(target.providerId) || target.model;
    try {
      await call('ai:chat', {
        requestId: answer.id,
        providerId: target.providerId,
        messages: wire,
        ...(model ? { model } : {}),
        ...(Object.keys(params).length ? { params } : {}),
      });
    } catch (e) {
      streamTarget.current = null;
      setStreaming(null);
      update(answer.id, (x) => ({ ...x, content: cleanError(e), error: true }));
    }
  };

  return {
    chatId,
    mode,
    messages,
    streaming,
    setMode: (next) => {
      modeRef.current = next;
      setModeState(next);
      if (chatIdRef.current) void persist();
    },
    open,
    send: async (text, contexts, providerId, images = []) => {
      if (streamTarget.current || (!text.trim() && !contexts.length && !images.length)) return;
      const now = Date.now();
      const added: ChatMessage[] = contexts.map((c) => ({ id: newId(), role: 'user', content: c.content, label: c.label, context: c.kind, createdAt: now }));
      const pictures = images.length ? { images } : {};
      if (text.trim()) added.push({ id: newId(), role: 'user', content: text.trim(), createdAt: now, ...pictures });
      else if (images.length) added.push({ id: newId(), role: 'user', content: 'Describe the attached image.', createdAt: now, ...pictures });
      else added.push({ id: newId(), role: 'user', content: 'Summarize the attached material in a few short bullet points.', createdAt: now });
      await run([...messagesRef.current, ...added], providerId, routeFor(text, images.length > 0, providerId));
    },
    regenerate: async (providerId) => {
      if (streamTarget.current) return;
      const list = messagesRef.current;
      let end = list.length;
      while (end > 0 && list[end - 1]?.role === 'assistant') end--;
      if (end === 0) return;
      await run(list.slice(0, end), providerId);
    },
    editAndResend: async (messageId, text, providerId) => {
      if (streamTarget.current || !text.trim()) return;
      const list = messagesRef.current;
      const index = list.findIndex((m) => m.id === messageId);
      if (index < 0) return;
      const edited: ChatMessage = { ...(list[index] as ChatMessage), content: text.trim(), createdAt: Date.now() };
      await run([...list.slice(0, index), edited], providerId);
    },
    remove: (messageId) => {
      if (streamTarget.current) return;
      setMessages(messagesRef.current.filter((m) => m.id !== messageId));
      if (chatIdRef.current) void persist();
    },
    stop: () => {
      if (streamTarget.current) void call('ai:cancel', streamTarget.current);
    },
    handOff: (target) => {
      const handoff: AiHandoff = { target, chatId: chatIdRef.current, mode: modeRef.current, messages: messagesRef.current, streamingId: streamTarget.current };
      // The answer keeps streaming; from now on it is the other surface's to show and save.
      streamTarget.current = null;
      setStreaming(null);
      return handoff;
    },
    adopt: async (handoff) => {
      if (streamTarget.current) void call('ai:cancel', streamTarget.current);
      streamTarget.current = null;
      setStreaming(null);
      chatIdRef.current = handoff.chatId;
      setChatId(handoff.chatId);
      modeRef.current = handoff.mode;
      setModeState(handoff.mode);
      setMessages(handoff.messages);
      const id = handoff.streamingId;
      if (!id) return;
      adopting.current = { id, events: [] };
      let taken: Awaited<ReturnType<typeof call<'ai:follow'>>> = null;
      try {
        taken = await call('ai:follow', id);
      } catch {
        taken = null;
      }
      const waiting = adopting.current?.events ?? [];
      adopting.current = null;
      if (!taken) {
        // The answer is gone (the app restarted, or it ended long ago): keep what was written.
        update(id, (m) => ({ ...m, note: msg('Stopped.') }));
        void persist();
        return;
      }
      update(id, (m) => ({ ...m, content: taken.text, ...(taken.reasoning ? { reasoning: taken.reasoning } : {}), ...(taken.model ? { model: taken.model } : {}) }));
      streamTarget.current = id;
      setStreaming(id);
      if (taken.final) {
        handleRef.current(taken.final);
        return;
      }
      for (const event of waiting) if ((event.seq ?? 0) > taken.seq && streamTarget.current === id) handleRef.current(event);
    },
  };
}
