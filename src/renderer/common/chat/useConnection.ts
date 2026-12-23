/** The active AI connection, its live status and the actions on it, shared by the panel and the AI page. */
import { useEffect, useMemo, useState } from 'react';
import type { AiConnectionStatus } from '@shared/ai';
import { statusSourceFor } from '@shared/ai-capabilities';
import type { AiProviderConfig } from '@shared/settings';
import { call, on } from '../api';
import { useCore, useOwnWorkspace } from '../store';

export interface Connection {
  provider: AiProviderConfig | null;
  providers: AiProviderConfig[];
  status: AiConnectionStatus | null;
  checking: boolean;
  recheck: () => Promise<void>;
  setModel: (model: string) => void;
  setActive: (id: string) => void;
}

export function useConnection(): Connection {
  const settings = useCore((s) => s.settings);
  const workspace = useOwnWorkspace();
  const ownProvider = workspace?.aiProviderId ?? null;
  const [status, setStatus] = useState<AiConnectionStatus | null>(null);
  const [checking, setChecking] = useState(false);
  // A workspace may have its own connection; otherwise the one chosen in Settings.
  const provider = useMemo(
    () =>
      (ownProvider ? settings?.ai.providers.find((p) => p.id === ownProvider) : undefined) ??
      settings?.ai.providers.find((p) => p.id === settings.ai.activeProviderId) ??
      settings?.ai.providers[0] ??
      null,
    [settings, ownProvider],
  );
  const providerId = provider?.id ?? null;
  const providerKey = provider ? `${provider.id}|${provider.baseUrl}` : null;

  // Keep the status fresh while a chat is open; reconnects by itself when the server returns.
  useEffect(() => {
    setStatus(null);
    if (!providerId) return;
    // A late answer for the connection used before must not show (or pick a model) for this one.
    let alive = true;
    void call('ai:status', providerId).then((s) => alive && s && s.providerId === providerId && setStatus(s));
    const off = on('ai:status', (s) => {
      if (!alive || s.providerId !== providerId) return;
      setStatus(s);
      setChecking(false);
    });
    setChecking(true);
    void call('ai:watch', providerId);
    return () => {
      alive = false;
      off();
      void call('ai:watch', null);
    };
  }, [providerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const setModel = (model: string) => {
    const s = useCore.getState().settings;
    if (!s || !provider) return;
    void useCore.getState().replaceSection('ai', { ...s.ai, providers: s.ai.providers.map((p) => (p.id === provider.id ? { ...p, model } : p)) });
  };

  // With no model chosen yet, take the one the server has loaded (or its first one).
  useEffect(() => {
    if (!provider || provider.model || status?.state !== 'online' || status.providerId !== provider.id) return;
    const pick = status.models.find((m) => m.loaded) ?? status.models[0];
    if (pick) setModel(pick.id);
  }, [status, provider?.model]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    provider,
    providers: settings?.ai.providers ?? [],
    status,
    checking,
    recheck: async () => {
      if (!provider) return;
      setChecking(true);
      const id = provider.id;
      try {
        const next = await call('ai:check', id);
        // Shown only if the page still uses that connection.
        if (next.providerId === id) setStatus((now) => (now === null || now.providerId === id ? next : now));
      } finally {
        setChecking(false);
      }
    },
    setModel,
    setActive: (id) => {
      // Switching in a workspace with its own connection changes that workspace's choice.
      if (workspace?.aiProviderId) {
        void call('workspace:setAi', workspace.id, { aiProviderId: id });
        return;
      }
      const s = useCore.getState().settings;
      if (s) void useCore.getState().replaceSection('ai', { ...s.ai, activeProviderId: id });
    },
  };
}

/**
 * The status (and so the model list with what each model can do) of the connection a request
 * really goes to. A mode can send to another connection than the active one (Settings → AI
 * assistant → Modes); before 2.3 the HUD and the chat then knew nothing about that model, so
 * reasoning efforts were hidden and pictures were never refused up front.
 *
 * For a server on this computer or the private network the status is read once; for a server on
 * the internet only what the browser already knows is shown, so nothing is sent there unasked.
 */
export function useTargetStatus(connection: Connection, target: AiProviderConfig | null): AiConnectionStatus | null {
  const source = statusSourceFor(target, connection.provider);
  const [other, setOther] = useState<AiConnectionStatus | null>(null);
  const targetKey = target ? `${target.id}|${target.baseUrl}` : null;
  useEffect(() => {
    setOther(null);
    if (!target || source === 'connection') return;
    let alive = true;
    const off = on('ai:status', (s) => {
      if (alive && s.providerId === target.id) setOther(s);
    });
    void call('ai:status', target.id).then(
      (known) => {
        if (!alive) return;
        if (known) setOther(known);
        else if (source === 'probe') void call('ai:check', target.id).then((s) => alive && setOther(s), () => undefined);
      },
      () => undefined,
    );
    return () => {
      alive = false;
      off();
    };
  }, [targetKey, source]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!target) return null;
  return source === 'connection' ? connection.status : other;
}

export const cleanError = (e: unknown) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e));

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
