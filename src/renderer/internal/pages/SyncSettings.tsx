/**
 * Settings → Sync: a shared folder and a passphrase, no account. See src/shared/sync.ts.
 */
import { useEffect, useState } from 'react';
import type { SyncResult, SyncStatus } from '@shared/sync';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { Field, Section, Toggle } from '@common/ui';
import { formatDate, formatTime } from '@shared/i18n/format';
import { errorText } from '../Shell';

type RemoteTabs = { device: string; tabs: { title: string; url: string; workspace: string }[] }[];

export function SyncSettings() {
  const { t, tp, locale } = useT();
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [remote, setRemote] = useState<RemoteTabs>([]);
  const [folder, setFolder] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);

  const reload = async () => {
    setStatus(await call('sync:status'));
    setRemote(await call('sync:remoteTabs'));
  };
  useEffect(() => {
    void reload();
  }, []);

  const act = async (task: () => Promise<SyncResult | void>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await task();
      if (r) setResult(r);
      await reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const when = (at: number) => `${formatDate(new Date(at), locale)} ${formatTime(new Date(at), locale)}`;
  if (!status) return null;

  const summary = result
    ? [
        tp(result.devices, '{n} other computer', '{n} other computers'),
        result.settingsSections ? tp(result.settingsSections, '{n} settings section taken', '{n} settings sections taken') : '',
        result.workspacesAdded ? tp(result.workspacesAdded, '{n} workspace added', '{n} workspaces added') : '',
        result.bookmarksAdded ? tp(result.bookmarksAdded, '{n} bookmark added', '{n} bookmarks added') : '',
        result.themes ? tp(result.themes, '{n} theme added or updated', '{n} themes added or updated') : '',
        result.aiModes ? tp(result.aiModes, '{n} AI mode added or updated', '{n} AI modes added or updated') : '',
        result.chatsImported ? tp(result.chatsImported, '{n} AI chat added', '{n} AI chats added') : '',
        result.unreadable ? tp(result.unreadable, '{n} file could not be read', '{n} files could not be read') : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <>
      <Section
        title={t('Sync between computers')}
        description={t(
          'Aether keeps bookmarks, workspaces, settings, themes, AI modes and the list of open tabs the same on your computers through a folder they share, such as a OneDrive, iCloud Drive, Google Drive, Dropbox or Syncthing folder. There is no account. Files are encrypted with your passphrase before they reach the folder. AI keys, passwords, cookies and history are never synced.',
        )}
      >
        {!status.encryptionAvailable ? <p className="text-sm text-[var(--ae-danger)]">{t('This computer cannot keep the sync key safely, so sync cannot be turned on.')}</p> : null}
        {status.configured ? (
          <>
            <Field label={t('Folder')}>
              <span className="text-sm break-all">{status.folder}</span>
            </Field>
            <Field label={t('This computer')}>
              <span className="text-sm">{status.deviceName}</span>
            </Field>
            <Field label={t('Last sync')} hint={status.lastError ? t(status.lastError) : undefined}>
              <span className="text-sm">{status.lastSyncAt ? when(status.lastSyncAt) : t('Not yet')}</span>
            </Field>
            <Field
              label={t('Also sync AI chats')}
              hint={t('Off by default. Chats go to your other computers that also have this on, without the page or file text attached to messages. Deleting a chat on one computer does not delete it on the others.')}
            >
              <Toggle checked={status.includeChats} onChange={(v) => void act(() => call('sync:setIncludeChats', v))} label={t('Also sync AI chats')} />
            </Field>
            <div className="flex flex-wrap gap-2 pt-2">
              <button className="ae-btn primary" disabled={busy} onClick={() => void act(() => call('sync:now'))}>
                {busy ? t('Syncing…') : t('Sync now')}
              </button>
              <button
                className="ae-btn subtle"
                disabled={busy}
                onClick={() => {
                  if (confirm(t('Stop syncing on this computer? Its file is removed from the folder; your data here and on the other computers stays.'))) void act(() => call('sync:disconnect'));
                }}
              >
                {t('Stop syncing here')}
              </button>
            </div>
            {summary ? <p className="text-sm text-muted pt-1" data-testid="sync-result">{summary}</p> : null}
          </>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => call('sync:setup', passphrase, deviceName)).then(() => setPassphrase(''));
            }}
          >
            <Field label={t('Folder')} hint={t('The same folder on every computer. Aether puts aether-sync.json and a devices folder in it.')}>
              <div className="flex items-center gap-2 min-w-0">
                <button type="button" className="ae-btn" onClick={() => void call('sync:chooseFolder').then(setFolder, (e: unknown) => setError(errorText(e)))}>
                  {t('Choose folder…')}
                </button>
                <span className="text-sm text-muted break-all">{folder ?? t('No folder chosen')}</span>
              </div>
            </Field>
            <Field label={t('Passphrase')} hint={t('At least 10 characters. Use the same one on every computer. It is not stored; if you forget it, set up sync again in a new folder.')}>
              <input className="ae-input !w-72" type="password" autoComplete="new-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} aria-label={t('Passphrase')} />
            </Field>
            <Field label={t('Name of this computer')}>
              <input className="ae-input !w-72" value={deviceName} maxLength={60} onChange={(e) => setDeviceName(e.target.value)} placeholder={t('For example, Home PC')} aria-label={t('Name of this computer')} />
            </Field>
            <div>
              <button className="ae-btn primary" type="submit" disabled={busy || !folder || passphrase.length < 10 || !status.encryptionAvailable}>
                {busy ? t('Setting up…') : t('Turn on sync')}
              </button>
            </div>
            <p className="text-xs text-muted">
              {t('If the folder already holds Aether sync files, this computer joins them and takes their settings. Deleting something is not synced: it stays on the other computers.')}
            </p>
          </form>
        )}
        {error ? <p className="text-sm text-[var(--ae-danger)] pt-1">{error}</p> : null}
      </Section>

      {status.configured && status.devices.length ? (
        <Section title={t('Other computers')}>
          {status.devices.map((d) => (
            <Field key={d.id} label={d.name}>
              <span className="text-sm text-muted">{t('Last written {time}', { time: when(d.writtenAt) })}</span>
            </Field>
          ))}
        </Section>
      ) : null}

      {remote.some((r) => r.tabs.length) ? (
        <Section title={t('Tabs on other computers')} description={t('Open tabs as of each computer’s last sync. They open here only when you choose one.')}>
          {remote.map((r) =>
            r.tabs.length ? (
              <div key={r.device} className="py-2">
                <div className="text-xs text-muted uppercase tracking-wide mb-1">{r.device}</div>
                {r.tabs.slice(0, 50).map((tab, i) => (
                  <button key={`${tab.url}-${i}`} className="ae-btn subtle !h-8 w-full !justify-start min-w-0" onClick={() => void call('tab:create', { url: tab.url, activate: true })} title={tab.url}>
                    <span className="truncate">{tab.title || tab.url}</span>
                    <span className="text-muted text-xs ml-auto pl-2 shrink-0">{tab.workspace}</span>
                  </button>
                ))}
              </div>
            ) : null,
          )}
        </Section>
      ) : null}

      <Section title={t('Your home computer’s AI on a laptop')}>
        <p className="text-sm text-muted">
          {t(
            'A laptop can use the AI server of your home computer (LM Studio, Magnitude, Ollama) over a private network you trust, such as your home Wi-Fi or a VPN like Tailscale: add a connection in AI assistant settings with the home computer’s private address. Never open these servers to the public internet. Connections and keys are not synced; add them on each computer.',
          )}
        </p>
      </Section>
    </>
  );
}
