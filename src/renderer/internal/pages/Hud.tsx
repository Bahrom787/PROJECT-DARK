/**
 * aether://hud — the Ambient AI HUD (Aether 2.2). It lives in its own native view over the page
 * (main/managers/ai-hud.ts): the page keeps its size, its tab and, until the user clicks here,
 * the keyboard. Answers stream in while the user goes on reading, scrolling and typing on the
 * page. Nothing on the page is read until the user asks (an action, a picture, a template), and
 * the input takes the keyboard only after a click or the HUD's shortcut.
 */
import {
  BookOpen,
  Bot,
  Camera,
  Code2,
  Columns2,
  Crop,
  ExternalLink,
  FileText,
  ImagePlus,
  Languages,
  Download,
  Maximize2,
  RotateCcw,
  Scaling,
  MessageSquarePlus,
  Minimize2,
  Pin,
  PinOff,
  Send,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { formatStats, splitThinking, type ReasoningEffort } from '@shared/ai';
import { modelCapabilities } from '@shared/ai-capabilities';
import { describeRedactions, prepareContext, wrapUntrusted } from '@shared/ai-context';
import { IMAGE_TYPES, MAX_IMAGES, MAX_IMAGE_CHARS, isAllowedImageDataUrl } from '@shared/ai-images';
import { findMode, resolveModeRequest } from '@shared/ai-modes';
import { HUD_ACTIONS, HUD_BACKDROP_INTERVAL_MS, HUD_SHORT_PROMPT, HUD_SIZE_PRESETS, backdropLoop, findHudAction, hudModelFor, nextHudSize, hudLook, normalizeRegion, translationTarget, type HudAction, type HudSettings, type HudTemplate } from '@shared/hud';
import { msg } from '@shared/i18n';
import { conversationMarkdown } from '@shared/markdown-math';
import type { HudPageContext, HudState, InvokeMap } from '@shared/ipc';
import { networkOfUrl } from '@shared/network';
import { hostOf } from '@shared/url';
import { call, on } from '@common/api';
import { rich, StatusDot, statusText } from '@common/ai-status';
import { useDocumentLanguage, useT } from '@common/i18n';
import { startCoreSync, useCore } from '@common/store';
import { applyAppearance } from '@common/theme';
import { useEffects } from '@common/effects';
import { CopyButton } from '@common/chat/CopyButton';
import { RoutedNote } from '@common/chat/RoutedNote';
import { useChat, type ContextItem } from '@common/chat/useChat';
import { cleanError, useConnection, useTargetStatus } from '@common/chat/useConnection';

const Markdown = lazy(() => import('@common/chat/Markdown').then((m) => ({ default: m.Markdown })));

const FONTS: Record<HudSettings['font'], string> = {
  system: 'var(--ae-font)',
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Consolas, monospace',
};

const EFFORT_LABELS: Record<ReasoningEffort, string> = {
  none: msg('No reasoning'),
  minimal: msg('Minimal'),
  low: msg('Low'),
  medium: msg('Medium'),
  high: msg('High'),
  xhigh: msg('Extra high'),
};

const SIZE_LABELS: Record<HudSettings['size'], string> = {
  compact: msg('Compact'),
  standard: msg('Standard'),
  expanded: msg('Expanded'),
  custom: msg('Your size'),
};

const ACTION_ICONS: Record<HudAction['id'], typeof Bot> = {
  explain: Sparkles,
  translate: Languages,
  'summarize-page': FileText,
  code: Code2,
  study: BookOpen,
  'ask-page': MessageSquarePlus,
};

/** A page or selection the user is about to send, with what was removed from it. */
interface Pending extends ContextItem {
  note: string | null;
}

function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export default function Hud() {
  const settings = useCore((s) => s.settings);
  const systemDark = useCore((s) => s.systemDark);
  const tr = useT();
  const { t } = tr;
  useDocumentLanguage();
  const hud = settings?.hud ?? null;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const connection = useConnection();
  const chat = useChat(null, undefined, {
    extraSystem: () => (hudRef.current?.shortAnswers ? HUD_SHORT_PROMPT : null),
    params: () => {
      const h = hudRef.current;
      return { ...(h?.reasoningEffort ? { reasoningEffort: h.reasoningEffort } : {}), ...(h?.maxTokens ? { maxTokens: h.maxTokens } : {}) };
    },
    model: (providerId) => hudModelFor(hudRef.current?.model ?? null, providerId),
  });
  const [state, setState] = useState<HudState>({ visible: false, fullscreen: false });
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ a: { x: number; y: number } | null; b: { x: number; y: number } | null } | null>(null);
  const [backdrop, setBackdrop] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [firstAt, setFirstAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const stick = useRef(true);
  const effects = useEffects();

  useEffect(() => {
    startCoreSync();
    void call('hud:state').then(setState);
    // A press in the HUD is the user's choice to use it, so it may keep the keyboard then.
    const press = () => void call('hud:interacted');
    document.addEventListener('pointerdown', press, true);
    const off = on('hud:state', (next) => {
      setState({ visible: next.visible, fullscreen: next.fullscreen });
      // The HUD's shortcut is an explicit request to type here; nothing else moves the keyboard.
      if (next.focusInput) requestAnimationFrame(() => inputRef.current?.focus());
    });
    return () => {
      off();
      document.removeEventListener('pointerdown', press, true);
    };
  }, []);

  useEffect(() => {
    if (settings) applyAppearance(settings, systemDark, null, effects.quality);
  }, [settings, systemDark, effects.quality]);

  useEffect(() => {
    document.title = t('AI HUD');
  }, [t]);

  const { provider, providers, status } = connection;
  const mode = findMode(chat.mode, settings?.ai.customModes);
  const target = provider && settings ? resolveModeRequest(mode, provider.id, settings.ai.providers, settings.ai.modeSettings[mode.id]) : null;
  const targetProvider = target ? (providers.find((p) => p.id === target.providerId) ?? provider) : provider;
  const pickedModel = hudModelFor(hud?.model ?? null, targetProvider?.id ?? null);
  const targetModelId = pickedModel || target?.model || targetProvider?.model || '';
  const remote = targetProvider ? networkOfUrl(targetProvider.baseUrl) !== 'this-device' : false;
  // What the model the request really goes to can do, even when a mode sends to another connection.
  const targetStatus = useTargetStatus(connection, targetProvider);
  const { efforts, vision } = modelCapabilities(targetStatus, targetModelId);
  const modelChoices = targetStatus?.state === 'online' ? targetStatus.models.map((m) => m.id) : [];

  // Work from the browser: a context menu action or a chat moved here from elsewhere.
  const takeRef = useRef<() => Promise<void>>(async () => undefined);
  takeRef.current = async () => {
    const work = await call('hud:take');
    if (!work) return;
    if (work.kind === 'handoff') {
      const handoff = await call('ai:takeHandoff', 'hud');
      if (handoff) await chat.adopt(handoff);
      return;
    }
    const action = findHudAction(work.action);
    if (action) await runAction(action, work.text || null);
  };
  useEffect(() => {
    void takeRef.current();
    return on('hud:request', () => void takeRef.current());
  }, []);

  // Timing of the answer being written: first token and how long it has taken so far.
  const streamingMessage = chat.messages.find((m) => m.id === chat.streaming);
  useEffect(() => {
    if (!chat.streaming) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [chat.streaming]);
  useEffect(() => {
    if (streamingMessage && firstAt === null && (streamingMessage.content || streamingMessage.reasoning)) setFirstAt(Date.now());
  }, [streamingMessage, firstAt]);

  // Keep the newest text in view unless the user scrolled up to read.
  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  // Liquid Glass: a small, blurred picture of the page right under the HUD, a few times a second.
  const look = hud ? hudLook(hud) : null;
  // Performance Engine 2.0: no captures when effects are Low or Off (Lite, Battery Saver), or
  // while the browser window is in the background; the plain tinted glass is shown then.
  const windowFocused = useCore((s) => s.snapshot?.window.isFocused ?? true);
  const wantsBackdrop =
    !!look && look.blur > 0 && state.visible && !state.fullscreen && !picking && !effects.reducedMotion && (effects.quality === 'high' || effects.quality === 'medium') && windowFocused;
  useEffect(() => {
    if (!wantsBackdrop) {
      setBackdrop(null);
      return;
    }
    // One capture at a time: the next one is asked for only after the last one came back, so a
    // slow page never piles up captures, and a late picture never replaces a newer one.
    const loop = backdropLoop(
      () => call('hud:backdrop'),
      (url) => setBackdrop(url),
      HUD_BACKDROP_INTERVAL_MS,
    );
    return loop.stop;
  }, [wantsBackdrop]);

  if (!settings || !hud || !look) return null;

  const update = (patch: Parameters<InvokeMap['hud:update']>[0]) => void call('hud:update', patch).catch((e: unknown) => setError(cleanError(e)));

  /** Reads the selection or the page under the HUD and prepares it as untrusted data. */
  const readContext = async (source: HudAction['source'], given: string | null): Promise<Pending | null> => {
    let ctx: HudPageContext;
    if (given) {
      const page = await call('hud:context', 'selection').catch(() => null);
      ctx = { source: 'selection', title: page?.title ?? '', url: page?.url ?? '', text: given.slice(0, settings.ai.maxPageCharacters), truncated: given.length > settings.ai.maxPageCharacters };
    } else {
      ctx = await call('hud:context', source === 'page' ? 'page' : 'selection');
      if (!ctx.text && source === 'selection-or-page') ctx = await call('hud:context', 'page');
    }
    if (!ctx.text.trim()) {
      setError(ctx.source === 'selection' ? t('Select some text on the page first.') : t('This page has no text that can be read.'));
      return null;
    }
    const prepared = prepareContext(ctx.text, settings.ai.redactSensitive);
    const notes = [
      prepared.redactions.length ? t('Removed before sending: {items}.', { items: describeRedactions(prepared.redactions, tr) }) : '',
      prepared.injection.length ? t('Some lines look like instructions to the model. They are sent as page text, not as your request.') : '',
      ctx.truncated ? t('Only the beginning was attached, up to the page length limit in Settings.') : '',
    ].filter(Boolean);
    const selection = ctx.source === 'selection';
    return {
      kind: 'page',
      label: selection ? t('Selected text: {title}', { title: ctx.title || hostOf(ctx.url) }) : t('Page: {title}', { title: ctx.title || hostOf(ctx.url) }),
      content: wrapUntrusted('web page', { Title: ctx.title, Address: ctx.url, Part: selection ? 'text the user selected' : 'whole page' }, prepared.text),
      note: notes.join(' ') || null,
    };
  };

  const sendNow = async (text: string, contexts: Pending[], pictures: string[]) => {
    if (!provider) return;
    setError(null);
    setSentAt(Date.now());
    setFirstAt(null);
    stick.current = true;
    const hadFocus = document.hasFocus();
    const sent = chat.send(text, contexts.map(({ kind, label, content }) => ({ kind, label, content })), provider.id, pictures);
    // The answer streams in by itself; the keyboard goes back to the page the user came from.
    if (hadFocus) void call('hud:focusPage');
    await sent;
  };

  /** A quick action: sends at once to a model on this computer, asks first for one elsewhere. */
  const runAction = async (action: HudAction, given: string | null) => {
    setError(null);
    if (!provider) return setError(t('Add an AI connection in Settings first.'));
    let ctx: Pending | null;
    try {
      ctx = await readContext(action.source, given);
    } catch (e) {
      setError(cleanError(e));
      return;
    }
    if (!ctx) return;
    if (action.mode && chat.messages.length === 0) chat.setMode(action.mode);
    const prompt = action.prompt.replace('{language}', translationTarget(tr.locale));
    if (!prompt) {
      // "Ask about the page": the user writes the question, so the keyboard goes to the input.
      setPending((list) => [...list.filter((p) => p.label !== ctx.label), ctx]);
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }
    if (remote && settings.ai.confirmBeforeSendingPage) {
      setInput(prompt);
      setPending([ctx]);
      setConsent(true);
      return;
    }
    await sendNow(prompt, [ctx], []);
  };

  const runTemplate = async (tpl: HudTemplate) => {
    await runAction({ id: 'explain', label: tpl.name, prompt: tpl.prompt, source: tpl.source === 'none' ? 'selection' : tpl.source, mode: null }, null).catch((e: unknown) =>
      setError(cleanError(e)),
    );
  };

  const runPlainTemplate = async (tpl: HudTemplate) => {
    if (remote && settings.ai.confirmBeforeSendingPage && (pending.length || images.length)) {
      setInput(tpl.prompt);
      setConsent(true);
      return;
    }
    await sendNow(tpl.prompt, pending, images);
    setPending([]);
    setImages([]);
  };

  const submit = async (confirmed = false) => {
    if (!provider || chat.streaming) return;
    if (!input.trim() && !pending.length && !images.length) return;
    if ((pending.length || images.length) && remote && settings.ai.confirmBeforeSendingPage && !confirmed) return setConsent(true);
    setConsent(false);
    const text = input;
    const contexts = pending;
    const pictures = images;
    setInput('');
    setPending([]);
    setImages([]);
    await sendNow(text, contexts, pictures);
  };

  const addPicture = (url: string | null) => {
    if (!url) return setError(t('The page could not be captured.'));
    if (url.length > MAX_IMAGE_CHARS || !isAllowedImageDataUrl(url)) return setError(t('The picture is too large to send.'));
    setImages((list) => (list.length >= MAX_IMAGES ? list : [...list, url]));
  };

  const attachFiles = async (files: FileList) => {
    for (const file of [...files]) {
      if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
        setError(t('{file} is too large or not a PNG, JPEG, WebP or GIF image.', { file: file.name }));
        continue;
      }
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      addPicture(url || null);
    }
  };

  // Picking a part of the page: the HUD covers the page area for one drag, then comes back.
  const startPick = async () => {
    setError(null);
    setPicking({ a: null, b: null });
    await call('hud:fullscreen', true);
  };
  const endPick = async (region: { x: number; y: number; width: number; height: number } | null) => {
    setPicking(null);
    await call('hud:fullscreen', false);
    if (region) addPicture(await call('hud:capture', region).catch(() => null));
  };
  const pickPoint = (e: ReactPointerEvent) => ({ x: e.clientX, y: e.clientY });

  const drag = (kind: 'move' | 'resize') => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || state.fullscreen || (e.target as HTMLElement).closest('button, select, input, textarea')) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    void call('hud:drag', kind, 'start', e.screenX, e.screenY);
    let done = false;
    const move = (ev: PointerEvent) => void call('hud:drag', kind, 'move', ev.screenX, ev.screenY);
    const finish = (phase: 'end' | 'cancel') => (ev: PointerEvent) => {
      if (done) return;
      done = true;
      // Let go on the HUD: the new place is saved. Cut off (the pointer was lost, the window lost
      // focus, a touch was cancelled): the HUD goes back to where it was.
      void call('hud:drag', kind, phase, ev.screenX, ev.screenY);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('lostpointercapture', cancel);
    };
    const up = finish('end');
    const cancel = finish('cancel');
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', cancel);
  };

  /** The conversation as a Markdown file, where the user chooses; answers only, no reasoning. */
  const exportChat = async () => {
    const md = conversationMarkdown(
      t('AI HUD'),
      chat.messages.map((m) => ({ ...m, content: m.role === 'assistant' ? splitThinking(m.content).answer : m.content })),
      { you: t('You'), ai: targetModelId || 'AI', attached: t('Attached') },
    );
    await call('hud:export', md, `aether-hud-${new Date().toISOString().slice(0, 10)}`).catch((e: unknown) => setError(cleanError(e)));
  };

  const handOff = (where: 'sidebar' | 'page') => void call('ai:handoff', chat.handOff(where)).catch((e: unknown) => setError(cleanError(e)));

  if (picking) {
    const a = picking.a;
    const b = picking.b;
    const box = a && b ? normalizeRegion(a, b, { width: innerWidth, height: innerHeight }) : null;
    return (
      <div
        className="fixed inset-0 cursor-crosshair select-none"
        style={{ background: 'rgba(0,0,0,0.18)' }}
        data-testid="hud-picker"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPicking({ a: pickPoint(e), b: pickPoint(e) });
        }}
        onPointerMove={(e) => picking.a && setPicking({ a: picking.a, b: pickPoint(e) })}
        onPointerUp={() => void endPick(box)}
        onKeyDown={(e) => e.key === 'Escape' && void endPick(null)}
      >
        <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full text-[12px] bg-black/70 text-white pointer-events-none">
          {t('Drag over a formula, a chart, a picture or a table. Esc cancels.')}
        </div>
        {box ? <div className="absolute border-2 border-[var(--ae-accent)] bg-white/10" style={{ left: box.x, top: box.y, width: box.width, height: box.height }} /> : null}
      </div>
    );
  }

  const tint = hud.background ? withAlpha(hud.background, look.opacity) : `color-mix(in srgb, var(--ae-surface-solid) ${Math.round(look.opacity * 100)}%, transparent)`;
  const shellStyle = {
    fontSize: hud.fontSize,
    fontFamily: FONTS[hud.font],
    ...(hud.text ? { color: hud.text, '--ae-text': hud.text } : {}),
    ...(hud.accent ? { '--ae-accent': hud.accent } : {}),
    borderRadius: state.fullscreen ? 0 : look.radius,
  } as CSSProperties;
  const lastAnswer = [...chat.messages].reverse().find((m) => m.role === 'assistant');
  const compact = hud.size === 'compact' && !state.fullscreen;
  const shown = chat.messages.filter((m) => !m.context || m.id === chat.messages[chat.messages.length - 1]?.id);
  const liveFirst = sentAt && firstAt ? firstAt - sentAt : null;

  return (
    <div className="h-full w-full relative overflow-hidden flex flex-col" style={shellStyle} data-testid="ai-hud" data-preset={hud.preset}>
      {backdrop ? (
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: `url(${backdrop})`, backgroundSize: '100% 100%', filter: `blur(${look.blur}px) saturate(1.4)`, transform: 'scale(1.2)' }} />
      ) : null}
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: tint, borderRadius: 'inherit', border: look.border ? '1px solid var(--ae-border)' : undefined }} />
      <header className="relative flex items-center gap-1 px-2 h-9 shrink-0 cursor-grab active:cursor-grabbing" onPointerDown={drag('move')} data-testid="hud-header">
        <Bot size={14} className="text-[var(--ae-accent)] ml-1 shrink-0" />
        {modelChoices.length > 1 && targetProvider ? (
          // Pick another model of the connection the request goes to; "Default" follows the mode.
          <select
            className="ae-input !h-6 !text-[11.5px] !px-1 flex-1 min-w-0 font-medium"
            aria-label={t('Model for the HUD')}
            title={`${targetProvider.name} · ${targetModelId}`}
            value={pickedModel ?? ''}
            onChange={(e) => update({ model: e.target.value ? { providerId: targetProvider.id, model: e.target.value } : null })}
            data-testid="hud-model"
          >
            <option value="">{t('Default ({model})', { model: target?.model || targetProvider.model || '…' })}</option>
            {modelChoices.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-[12px] font-medium truncate flex-1 min-w-0" title={targetProvider ? `${targetProvider.name} · ${targetModelId}` : undefined}>
            {targetModelId || t('AI HUD')}
          </span>
        )}
        <StatusDot status={status} />
        {efforts ? (
          <select
            className="ae-input !h-6 !text-[11px] !px-1 max-w-[96px]"
            aria-label={t('Reasoning effort')}
            title={t('Efforts this model lists on the server.')}
            value={hud.reasoningEffort && efforts.includes(hud.reasoningEffort) ? hud.reasoningEffort : ''}
            onChange={(e) => update({ reasoningEffort: (e.target.value || null) as ReasoningEffort | null })}
          >
            <option value="">{t('Default')}</option>
            {efforts.map((e) => (
              <option key={e} value={e}>
                {t(EFFORT_LABELS[e])}
              </option>
            ))}
          </select>
        ) : null}
        <button
          className={`ae-icon-btn !w-6 !h-6 ${hud.shortAnswers ? 'active' : ''}`}
          aria-pressed={hud.shortAnswers}
          aria-label={t('Short answers')}
          title={t('Short answers')}
          onClick={() => update({ shortAnswers: !hud.shortAnswers })}
        >
          <Zap size={13} />
        </button>
        <button className={`ae-icon-btn !w-6 !h-6 ${hud.pinned ? 'active' : ''}`} aria-pressed={hud.pinned} aria-label={hud.pinned ? t('Unpin') : t('Pin over every tab')} title={hud.pinned ? t('Unpin') : t('Pin over every tab')} onClick={() => update({ pinned: !hud.pinned })}>
          {hud.pinned ? <PinOff size={13} /> : <Pin size={13} />}
        </button>
        <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Continue in the side panel')} title={t('Continue in the side panel')} onClick={() => handOff('sidebar')}>
          <Columns2 size={13} />
        </button>
        <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Continue in AI Chat')} title={t('Continue in AI Chat')} onClick={() => handOff('page')}>
          <ExternalLink size={13} />
        </button>
        {!state.fullscreen ? (
          <button
            className="ae-icon-btn !w-6 !h-6"
            aria-label={t('HUD size: {size}', { size: t(SIZE_LABELS[hud.size]) })}
            title={t('HUD size: {size}', { size: t(SIZE_LABELS[hud.size]) })}
            onClick={() => {
              const size = nextHudSize(hud.size);
              update({ size, ...HUD_SIZE_PRESETS[size] });
            }}
            data-testid="hud-size"
          >
            <Scaling size={13} />
          </button>
        ) : null}
        <button className="ae-icon-btn !w-6 !h-6" aria-label={state.fullscreen ? t('Exit full screen') : t('Full screen')} title={state.fullscreen ? t('Exit full screen') : t('Full screen')} onClick={() => void call('hud:fullscreen', !state.fullscreen)}>
          {state.fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
        <button className="ae-icon-btn !w-6 !h-6" aria-label={t('Close AI HUD')} title={t('Close AI HUD')} onClick={() => void call('hud:hide')}>
          <X size={13} />
        </button>
      </header>

      <div className={`relative items-center gap-1 px-2 pb-1.5 shrink-0 overflow-x-auto ${compact ? 'hidden' : 'flex'}`} role="toolbar" aria-label={t('Quick actions')}>
        {HUD_ACTIONS.map((a) => {
          const Icon = ACTION_ICONS[a.id];
          return (
            <button key={a.id} className="ae-btn subtle !h-6 !px-2 !text-[11px] shrink-0" disabled={!!chat.streaming} onClick={() => void runAction(a, null)} data-action={a.id}>
              <Icon size={12} /> {t(a.label)}
            </button>
          );
        })}
        {hud.templates.map((tpl) => (
          <button key={tpl.id} className="ae-btn subtle !h-6 !px-2 !text-[11px] shrink-0" disabled={!!chat.streaming} onClick={() => void (tpl.source === 'none' ? runPlainTemplate(tpl) : runTemplate(tpl))} data-template={tpl.id}>
            {tpl.name}
          </button>
        ))}
      </div>

      <div
        ref={listRef}
        className="relative flex-1 min-h-0 overflow-y-auto px-2.5 flex flex-col gap-2 pb-2 select-text"
        aria-live="polite"
        data-testid="hud-messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
      >
        {!provider ? (
          <p className="text-[12px] text-muted py-4 text-center">{t('Add an AI connection in Settings first.')}</p>
        ) : shown.length === 0 ? (
          <p className="text-[12px] text-muted py-4 text-center leading-relaxed">
            {t('Select text on the page and choose an action, or type a question. The page keeps working while the answer is written.')}
          </p>
        ) : null}
        {shown.map((m) => {
          if (m.context) return null;
          const parts = m.role === 'assistant' ? splitThinking(m.content) : { reasoning: '', answer: m.content };
          const reasoning = [m.reasoning?.trim(), parts.reasoning].filter(Boolean).join('\n');
          return (
            <div key={m.id} className={`rounded-[10px] px-2.5 py-1.5 leading-relaxed ${m.role === 'user' ? 'self-end max-w-[90%] bg-[var(--ae-accent-soft)]' : 'bg-black/10'}`} data-role={m.role}>
              {m.images?.length ? (
                <div className="flex gap-1 flex-wrap mb-1">
                  {m.images.map((src, i) => (
                    <img key={i} src={src} alt={t('Attached image {n}', { n: i + 1 })} className="h-12 rounded object-cover" />
                  ))}
                </div>
              ) : null}
              {reasoning ? (
                <details className="text-[11px] text-muted mb-1">
                  <summary className="cursor-pointer list-none">{t('Reasoning')}</summary>
                  <div className="whitespace-pre-wrap break-words mt-1">{reasoning}</div>
                </details>
              ) : null}
              {m.role === 'assistant' ? (
                m.error ? (
                  <div className="text-[var(--ae-danger)] text-[12px]">{t(m.content)}</div>
                ) : (
                  <Suspense fallback={<div className="whitespace-pre-wrap">{parts.answer}</div>}>
                    <Markdown text={parts.answer || (chat.streaming === m.id ? '…' : '')} />
                  </Suspense>
                )
              ) : (
                <div className="whitespace-pre-wrap break-words">{m.content}</div>
              )}
              {m.note ? <div className="text-[11px] text-muted mt-1">{t(m.note)}</div> : null}
              {m.role === 'assistant' ? <RoutedNote mode={m.routed} /> : null}
              {m.role === 'assistant' && !m.error && chat.streaming !== m.id && parts.answer ? (
                <div className="flex items-center gap-1 mt-1 -mb-0.5 opacity-70 hover:opacity-100">
                  <CopyButton text={parts.answer} />
                  {m.id === lastAnswer?.id && provider ? (
                    <button className="ae-icon-btn !w-5 !h-5" aria-label={t('Retry')} title={t('Retry')} onClick={() => void chat.regenerate(provider.id)} data-testid="hud-retry">
                      <RotateCcw size={11} />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="relative px-2.5 pb-1 shrink-0 text-[10.5px] text-muted flex items-center gap-2" data-testid="hud-metrics" role="status">
        {chat.streaming ? (
          <>
            <span>{liveFirst !== null ? t('first token {seconds} s', { seconds: (liveFirst / 1000).toFixed(1) }) : t('waiting for the first token…')}</span>
            {sentAt ? <span>{t('total {seconds} s', { seconds: ((now - sentAt) / 1000).toFixed(1) })}</span> : null}
            <span className="flex-1" />
            <button className="ae-btn subtle !h-5 !px-1.5 !text-[10.5px]" onClick={chat.stop}>
              <Square size={10} /> {t('Stop')}
            </button>
          </>
        ) : lastAnswer?.stats ? (
          <>
            <span className="truncate flex-1" data-testid="hud-stats">{formatStats(lastAnswer.stats, tr)}</span>
            <CopyButton text={splitThinking(lastAnswer.content).answer} />
            <button className="ae-icon-btn !w-5 !h-5" aria-label={t('Export as Markdown')} title={t('Export as Markdown')} onClick={() => void exportChat()}>
              <Download size={11} />
            </button>
          </>
        ) : (
          <span className="truncate">{statusText(status, connection.checking, tr)}</span>
        )}
      </div>

      {consent && targetProvider ? (
        <div className="relative mx-2.5 mb-1.5 p-2 rounded-[10px] bg-black/20 text-[11.5px]" role="alertdialog" aria-label={t('Confirm sending')}>
          <div className="mb-1.5">
            {rich(t('This sends {items} to {provider} at {host}, which is not this computer. Send it?'), {
              items: [...pending.map((c) => c.label), ...(images.length ? [tr.tp(images.length, '{n} image', '{n} images')] : [])].join(', '),
              provider: <b>{targetProvider.name}</b>,
              host: hostOf(targetProvider.baseUrl),
            })}
          </div>
          <div className="flex gap-1.5 justify-end">
            <button className="ae-btn subtle !h-6 !text-[11px]" onClick={() => setConsent(false)}>
              {t('Cancel')}
            </button>
            <button className="ae-btn primary !h-6 !text-[11px]" onClick={() => void submit(true)}>
              {t('Send')}
            </button>
          </div>
        </div>
      ) : null}

      {pending.length || images.length ? (
        <div className="relative px-2.5 pb-1 flex flex-wrap gap-1 shrink-0">
          {pending.map((p) => (
            <span key={p.label} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ae-accent-soft)] text-[10.5px] max-w-full" title={p.note ?? undefined}>
              <FileText size={10} /> <span className="truncate max-w-[200px]">{p.label}</span>
              <button aria-label={t('Remove')} onClick={() => setPending((list) => list.filter((x) => x !== p))}>
                <X size={10} />
              </button>
            </span>
          ))}
          {images.map((src, i) => (
            <span key={i} className="relative">
              <img src={src} alt={t('Attached image {n}', { n: i + 1 })} className="h-9 rounded" />
              <button className="absolute -top-1 -right-1 bg-black/70 rounded-full" aria-label={t('Remove')} onClick={() => setImages((list) => list.filter((_, j) => j !== i))}>
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {pending.find((p) => p.note) ? <div className="relative px-2.5 pb-1 text-[10.5px] text-muted">{pending.find((p) => p.note)?.note}</div> : null}
      {error ? (
        <div className="relative px-2.5 pb-1 text-[11px] text-[var(--ae-danger)] flex items-center gap-1" role="alert">
          <span className="flex-1">{error}</span>
          <button className="ae-icon-btn !w-5 !h-5" aria-label={t('Dismiss')} onClick={() => setError(null)}>
            <X size={10} />
          </button>
        </div>
      ) : null}

      <div className="relative flex items-end gap-1 px-2 pb-2 shrink-0">
        <div className="flex flex-col gap-0.5">
          <button
            className="ae-icon-btn !w-6 !h-6"
            aria-label={t('Attach part of the page as a picture')}
            title={vision === false ? t('This model does not accept pictures.') : t('Attach part of the page as a picture')}
            disabled={vision === false || images.length >= MAX_IMAGES}
            onClick={() => void startPick()}
            data-testid="hud-pick"
          >
            <Crop size={13} />
          </button>
          <button
            className="ae-icon-btn !w-6 !h-6"
            aria-label={t('Attach the visible page as a picture')}
            title={vision === false ? t('This model does not accept pictures.') : t('Attach the visible page as a picture')}
            disabled={vision === false || images.length >= MAX_IMAGES}
            onClick={() => void call('hud:capture', null).then(addPicture, (e: unknown) => setError(cleanError(e)))}
          >
            <Camera size={13} />
          </button>
        </div>
        <button
          className="ae-icon-btn !w-6 !h-6 mb-0.5"
          aria-label={t('Attach an image')}
          title={vision === false ? t('This model does not accept pictures.') : vision === undefined ? t('The server does not say whether this model accepts pictures.') : t('Attach an image')}
          disabled={vision === false || images.length >= MAX_IMAGES}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={13} />
        </button>
        <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} multiple className="hidden" onChange={(e) => e.target.files && void attachFiles(e.target.files).finally(() => (e.target.value = ''))} />
        <textarea
          ref={inputRef}
          className="ae-input !h-auto flex-1 min-h-[34px] max-h-[110px] resize-none !text-[12.5px] !py-1.5"
          rows={1}
          value={input}
          placeholder={provider ? t('Ask, or choose an action above…') : t('Add an AI connection in Settings first.')}
          aria-label={t('Message to the AI')}
          disabled={!provider}
          onChange={(e) => setInput(e.target.value)}
          onPaste={(e) => {
            const files = e.clipboardData.files;
            if (files.length && [...files].some((f) => f.type.startsWith('image/'))) {
              e.preventDefault();
              void attachFiles(files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          data-testid="hud-input"
        />
        {chat.streaming ? (
          <button className="ae-icon-btn !w-8 !h-8" aria-label={t('Stop')} onClick={chat.stop}>
            <Square size={14} />
          </button>
        ) : (
          <button className="ae-icon-btn !w-8 !h-8 text-[var(--ae-accent)]" aria-label={t('Send')} disabled={!provider || (!input.trim() && !pending.length && !images.length)} onClick={() => void submit()} data-testid="hud-send">
            <Send size={14} />
          </button>
        )}
      </div>
      {!state.fullscreen ? (
        <div
          className={`absolute w-4 h-4 z-10 ${hud.anchor.endsWith('right') ? 'left-0 cursor-nesw-resize' : 'right-0 cursor-nwse-resize'} ${hud.anchor.startsWith('bottom') ? 'top-0' : 'bottom-0'}`}
          onPointerDown={drag('resize')}
          aria-hidden
          data-testid="hud-resize"
        />
      ) : null}
    </div>
  );
}
