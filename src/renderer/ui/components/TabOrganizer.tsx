/**
 * AI Tab Organizer (Aether 2.3). Proposes groups for the tabs of the workspace on screen, by
 * topic (with the AI connection) or by site (without). The proposal is shown first; groups are
 * made only when the user presses Apply. Titles and sites leave this computer only after the
 * user agrees, when the connection is not on this computer.
 */
import { FolderTree, Globe, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { networkOfUrl } from '@shared/network';
import { groupBySite, organizerMessages, parseOrganizerAnswer, type OrganizerTab, type ProposedGroup } from '@shared/tab-organizer';
import { hostOf } from '@shared/url';
import { call, on } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { useOverlay, useSnapshot } from '../hooks';
import { useUi } from '../store';

const errorText = (e: unknown) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e));

export function TabOrganizer() {
  const open = useUi((s) => s.organizerOpen);
  useOverlay(open);
  if (!open) return null;
  return <OrganizerDialog onClose={() => useUi.getState().set({ organizerOpen: false })} />;
}

function OrganizerDialog({ onClose }: { onClose: () => void }) {
  const { t, tp } = useT();
  const snapshot = useSnapshot();
  const settings = useCore((s) => s.settings);
  const [plan, setPlan] = useState<ProposedGroup[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const request = useRef<string | null>(null);
  const tabs: OrganizerTab[] = snapshot ? snapshot.tabs.filter((x) => x.workspaceId === snapshot.activeWorkspaceId && !x.groupId && /^https?:/.test(x.url)).map((x) => ({ id: x.id, title: x.title, url: x.url })) : [];
  const provider = settings ? (settings.ai.providers.find((p) => p.id === settings.ai.activeProviderId) ?? settings.ai.providers[0] ?? null) : null;
  const remote = provider ? networkOfUrl(provider.baseUrl) !== 'this-device' : false;

  useEffect(
    () => () => {
      if (request.current) void call('ai:cancel', request.current);
    },
    [],
  );

  const askModel = async () => {
    if (!provider) return;
    setError(null);
    setConsent(false);
    setBusy(true);
    const requestId = `organize-${Date.now().toString(36)}`;
    request.current = requestId;
    let text = '';
    const finished = new Promise<string>((resolve, reject) => {
      const off = on('ai:stream', (e) => {
        if (e.requestId !== requestId) return;
        if (e.type === 'delta') text += e.text;
        else if (e.type === 'done') {
          off();
          resolve(text);
        } else if (e.type === 'error') {
          off();
          reject(new Error(e.message));
        }
      });
    });
    try {
      await call('ai:chat', { requestId, providerId: provider.id, messages: organizerMessages(tabs), params: { temperature: 0.1 } });
      const answer = await finished;
      const parsed = parseOrganizerAnswer(answer, tabs);
      if (!parsed) setError(t('The model did not give groups that can be used. Try again, or group by site.'));
      setPlan(parsed);
    } catch (e) {
      setError(errorText(e));
    } finally {
      request.current = null;
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      for (const g of plan) await call('group:create', g.tabIds, g.name, g.color);
      onClose();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const titleOf = (id: string) => tabs.find((x) => x.id === id);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/30 no-drag" onClick={onClose} data-testid="tab-organizer">
      <div className="glass-solid rim ae-card w-[560px] max-w-[92vw] max-h-[75vh] overflow-y-auto p-4 flex flex-col gap-3" role="dialog" aria-label={t('Organize tabs')} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <FolderTree size={16} className="text-[var(--ae-accent)]" />
          <h2 className="text-sm font-semibold flex-1">{t('Organize tabs')}</h2>
          <button className="ae-icon-btn" aria-label={t('Close')} onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <p className="text-xs text-muted">{tp(tabs.length, 'Proposes groups for the {n} ungrouped tab in this workspace. Nothing changes until you press Apply.', 'Proposes groups for the {n} ungrouped tabs in this workspace. Nothing changes until you press Apply.')}</p>
        <div className="flex gap-2 flex-wrap">
          <button className="ae-btn primary" disabled={busy || !provider || tabs.length < 2} onClick={() => (remote ? setConsent(true) : void askModel())} data-testid="organizer-ai">
            <Sparkles /> {busy && !plan ? t('Asking the model…') : t('By topic, with AI')}
          </button>
          <button className="ae-btn subtle" disabled={busy || tabs.length < 2} onClick={() => setPlan(groupBySite(tabs))} data-testid="organizer-site">
            <Globe /> {t('By site')}
          </button>
        </div>
        {!provider ? <p className="text-xs text-muted">{t('Add an AI connection in Settings first.')}</p> : null}
        {consent && provider ? (
          <div className="text-xs p-2 rounded bg-black/20 flex flex-col gap-2" role="alertdialog">
            <span>{t('This sends the titles and sites of {n} tabs to {provider} at {host}, which is not this computer. Send them?', { n: tabs.length, provider: provider.name, host: hostOf(provider.baseUrl) })}</span>
            <div className="flex gap-2 justify-end">
              <button className="ae-btn subtle" onClick={() => setConsent(false)}>
                {t('Cancel')}
              </button>
              <button className="ae-btn primary" onClick={() => void askModel()}>
                {t('Send')}
              </button>
            </div>
          </div>
        ) : null}
        {error ? <div className="text-xs text-[var(--ae-danger)]" role="alert">{error}</div> : null}
        {plan ? (
          plan.length === 0 ? (
            <p className="text-xs text-muted">{t('No group has two tabs or more.')}</p>
          ) : (
            <div className="flex flex-col gap-2" data-testid="organizer-plan">
              {plan.map((g, i) => (
                <div key={i} className="rounded-[var(--ae-radius-sm)] border border-ae-border p-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} />
                    <input
                      className="ae-input !h-7 !text-xs flex-1"
                      value={g.name}
                      maxLength={32}
                      aria-label={t('Group name')}
                      onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    />
                    <button className="ae-icon-btn" aria-label={t('Leave out this group')} onClick={() => setPlan(plan.filter((_, j) => j !== i))}>
                      <X size={12} />
                    </button>
                  </div>
                  <ul className="text-[11.5px] text-muted pl-4 list-disc">
                    {g.tabIds.map((id) => (
                      <li key={id} className="truncate">
                        {titleOf(id)?.title || hostOf(titleOf(id)?.url ?? '')}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="flex justify-end gap-2">
                <button className="ae-btn subtle" onClick={onClose}>
                  {t('Cancel')}
                </button>
                <button className="ae-btn primary" disabled={busy || plan.some((g) => !g.name.trim())} onClick={() => void apply()} data-testid="organizer-apply">
                  {tp(plan.length, 'Apply {n} group', 'Apply {n} groups')}
                </button>
              </div>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
